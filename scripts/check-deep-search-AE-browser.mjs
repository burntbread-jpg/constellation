import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createServer} from 'node:http';
import {chromium,expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const root=path.resolve(process.argv[2]||'dist');
const output=path.resolve('quality/deep-search-AE/browser-report.json');
const workerPath=path.join(root,'server/index.js');
const worker=(await import(pathToFileURL(workerPath))).default;
const port=43427;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{try{const u=new URL(req.url,'http://localhost'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));if(!f.startsWith(root+path.sep))throw Error('invalid path');const bytes=fs.readFileSync(f);res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes)}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(port,'127.0.0.1',r));
const oldFetch=globalThis.fetch;globalThis.fetch=async()=>Response.json({error:'isolated upstream unavailable'},{status:503});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const report={searchEditions:[],method:'Technical development examples only, not blind holdout. Actual built worker and real Chromium, upstream blocked; no production user account or writes.',workerSha256:crypto.createHash('sha256').update(fs.readFileSync(workerPath)).digest('hex'),examples:[],regressions:[],errors:[]};
let seq=0;
// Pick a confirmed new development example per mode using the actual search ->
// discovery -> chosen lens entry point. These are technical UI checks only.
const testCases=[],cases=await catalogCases(JSON.parse(fs.readFileSync(path.join(root,'client/work-reference.json'))));
const all=JSON.parse(fs.readFileSync(workerPath,'utf8').split('\n').find(l=>l.startsWith('const FIRST_CHECKED_AC=')).slice('const FIRST_CHECKED_AC='.length,-1)).filter(e=>e.receipt.startsWith('AE-independent:'));
const probe=async(url,body)=>{const r=await worker.fetch(new Request('https://fixture.test'+url,{headers:{'content-type':'application/json','cf-connecting-ip':'AE-probe-'+seq++,'x-taste-check':'1'},...(body?{method:'POST',body:JSON.stringify(body)}:{})}),{});if(!r.ok)throw Error(r.status);return await r.json()};
for(const m of ['deep']){
 for(const e of all.filter(x=>x.mode===m)){
  const ref=cases.find(w=>tuple(w)===e.source);if(!ref||ref.searchOnly)continue;
  const q=await probe('/api/search?q='+encodeURIComponent(ref.title)),matches=q.items.filter(w=>tuple(w)===e.source&&w.creator===e.sourceCreator);if(matches.length!==1)continue;
  const work=matches[0],discovery=await probe('/api/recommendations',{work,mode:'deep',scope:'discovery'}),shown=discovery.items.map(x=>x.title),previousReasons=discovery.items.map(x=>[x.title,x.reasonToken||x.reason]);
  const actual=await probe('/api/recommendations',{work,mode:m,scope:'featured',shown,previousReasons}),x=actual.items[0];
  if(x?.reasonEvidence?.id!==e.id)continue;
  testCases.push({cohort:m,title:ref.title,year:ref.year,media:ref.mediaType,mode:m,target:x.title,targetYear:x.year,targetMedia:x.mediaType,proof:e.id});break;
 }
}
if(testCases.length!==1)throw Error('No checked deep UI example');
const save=()=>fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
const settled=async page=>{await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false',{timeout:20000});await expect(page.locator('#recommendations .rec-open').first()).toBeVisible()};
const deck=page=>page.locator('#recommendations .rec-open').evaluateAll(es=>es.map(e=>[e.dataset.recommendation,e.querySelector('.reason').textContent]));
async function openPage(width,height,preview=false){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:width<800,hasTouch:width<800,serviceWorkers:'block'});
 const page=await context.newPage(),calls=[],errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(String(e)));await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method(),body=req.postData();
  const r=await worker.fetch(new Request('https://fixture.test'+u.pathname+u.search,{method,headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'AE-browser-'+seq++},...(body?{body}:{})}),{});
  let data={};try{data=await r.json()}catch{}
  if(u.pathname==='/api/artwork'||u.pathname==='/api/search'||u.pathname==='/api/recommendations'||u.pathname==='/api/constellation/associations'||u.pathname==='/api/archive')calls.push({path:u.pathname,url:u.href,method,body:body?JSON.parse(body):null,status:r.status,data});
  try{await route.fulfill({status:r.status,json:data})}catch{}
 });
 await page.goto('http://127.0.0.1:'+port+'/?check=1'+(preview?'&modePreview=130':''));await settled(page);return {context,page,calls,errors};
}
async function search(page,title,year,media){
 await page.getByRole('combobox',{name:'작품 검색'}).fill(title);
 const option=page.getByRole('option').filter({hasText:title}).filter({hasText:String(year)}).filter({hasText:media}).first();
 await option.click();await expect(page.locator('#workTitle')).toHaveText(title);await settled(page);
}
async function lens(page,mode){await page.locator('#modeTabs [data-mode="'+mode+'"]').click();await expect(page.locator('#modeTabs [data-mode="'+mode+'"]')).toHaveAttribute('aria-selected','true');await settled(page)}
try{
 for(const tc of testCases){
  const {context,page,calls,errors}=await openPage(1440,1000);
  try{
   await search(page,tc.title,tc.year,tc.media);await lens(page,tc.mode);
   const hit=()=>calls.filter(x=>x.path==='/api/recommendations'&&x.body.work.title===tc.title&&x.body.work.year===tc.year&&x.body.work.mediaType===tc.media&&x.body.mode===tc.mode&&x.body.scope==='featured').at(-1);
   await expect.poll(()=>hit()?.status,{timeout:15000}).toBe(200);const r=hit(),first=r.data.items[0],card=page.locator('#recommendations .rec-card').first();
   await expect(card.locator('h4')).toHaveText(tc.target);await expect(card.locator('.match-score')).toHaveText('양쪽 근거 확인');await expect(card.locator('.reason')).toHaveText(first.reason);
   expect(first.title).toBe(tc.target);expect(first.year).toBe(tc.targetYear);expect(first.mediaType).toBe(tc.targetMedia);expect(first.reasonEvidence.id).toBe(tc.proof);expect(first.reasonEvidence.status).toBe('source-checked');expect(first.reasonEvidence.mode).toBe(tc.mode);
   expect(new Set(first.reasonEvidence.citations.map(c=>c.edition))).toEqual(new Set([tc.media+'|'+tc.year+'|'+tc.title,tc.targetMedia+'|'+tc.targetYear+'|'+tc.target]));
   await card.locator('.reason-sources > summary').click();const links=await card.locator('.reason-sources a').evaluateAll(es=>es.map(e=>e.getAttribute('href')));for(const c of first.reasonEvidence.citations)expect(links).toContain(c.source);
   const original=await deck(page);await page.locator('#recommendations .rec-open').first().click();await expect(page.locator('#workTitle')).toHaveText(tc.target);await settled(page);const child=new URL(page.url()).searchParams;expect(child.get('year')).toBe(String(tc.targetYear));
   await page.goBack();await expect(page.locator('#workTitle')).toHaveText(tc.title);await settled(page);await expect.poll(()=>deck(page)).toEqual(original);await page.reload();await settled(page);await expect.poll(()=>deck(page)).toEqual(original);
   expect(errors).toEqual([]);report.examples.push({case:tc,status:'pass',seedId:r.body.work.id,actual:first.title,targetId:first.id,proof:first.reasonEvidence,reason: first.reason,links,backAndReloadExact:true,errors});save()
  }catch(e){report.examples.push({case:tc,status:'fail',message:String(e),url:page.url(),calls:calls.filter(c=>c.path==='/api/recommendations').slice(-4).map(c=>({body:c.body,status:c.status,items:c.data.items?.map(w=>({id:w.id,title:w.title,year:w.year,reasonEvidence:w.reasonEvidence}))})),errors});save()}finally{await context.close()}
 }
 // The original 18-search ledger's admitted editions: actual qualified
 // search, visible edition labels, exact ID share/reload, no guessed artwork.
 const admitted=JSON.parse(fs.readFileSync(path.join(root,'client/search-editions-AE.json')));
 const {context:searchCtx,page:searchPage,calls:searchCalls,errors:searchErrors}=await openPage(390,844);
 const shares=[];
 try{for(const e of admitted){
   const w=e.record;
   try{
    await searchPage.getByRole('combobox',{name:'작품 검색'}).fill(e.query);
    const option=searchPage.locator('#searchResults [data-result]').filter({hasText:w.editionLabel});
    await expect(option).toHaveCount(1);expect(await option.getAttribute('data-result')).toBe(w.id);
    await option.click();await expect(searchPage.locator('#workTitle')).toHaveText(w.title);await expect(searchPage.locator('#workCreator')).toContainText(w.editionLabel);await settled(searchPage);
    const p=new URL(searchPage.url()).searchParams;expect(p.get('work')).toBe(w.id);expect(p.get('edition')).toBe(w.editionLabel);expect(p.get('media')).toBe(w.mediaType);
    if(w.year)expect(p.get('year')).toBe(String(w.year));else await expect(searchPage.locator('#workYear')).toHaveText('연도 미상');
    expect(await searchPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    const share=searchPage.url();await searchPage.reload();await settled(searchPage);await expect(searchPage.locator('#workCreator')).toContainText(w.editionLabel);expect(searchPage.url()).toBe(share);
    const metadata=searchPage.locator('#metadataProvenance').locator('a[href="'+w.evidenceUrl+'"]');await expect(metadata).toHaveCount(1);
    if(!w.posterUrl){const guesses=searchCalls.filter(c=>c.path==='/api/artwork'&&new URL(c.url).searchParams.get('title')===w.title);expect(guesses).toHaveLength(0)}
    shares.push({e,share});report.searchEditions.push({index:e.index,id:w.id,query:e.query,editionLabel:w.editionLabel,exact:true,hasVerifiedCover:!!w.posterUrl,reload:true,share,source:w.evidenceUrl,status:'pass'});save()
   }catch(err){report.searchEditions.push({index:e.index,id:w.id,status:'fail',message:String(err),url:searchPage.url()});save()}
 }}finally{await searchCtx.close()}
 const {context:shareCtx,page:sharePage,calls:shareCalls,errors:shareErrors}=await openPage(1440,1000);
 try{for(const {e,share} of shares){try{await sharePage.goto(share);await settled(sharePage);await expect(sharePage.locator('#workTitle')).toHaveText(e.record.title);await expect(sharePage.locator('#workCreator')).toContainText(e.record.editionLabel);expect(new URL(sharePage.url()).searchParams.get('work')).toBe(e.record.id);report.searchEditions.find(x=>x.index===e.index).freshShare=true;}catch(err){Object.assign(report.searchEditions.find(x=>x.index===e.index),{status:'fail',shareError:String(err)});}save()}}
 finally{await shareCtx.close()}
 expect(searchErrors).toEqual([]);expect(shareErrors).toEqual([]);
 // Previous mobile first-screen, guest archive save/reload/remove, and history/preview.
 for(const preview of [false,true]){
  const {context,page,calls,errors}=await openPage(390,844,preview);
  try{
   const reason=page.locator('#recommendations .rec-card .reason').first(),rect=await reason.boundingBox();expect(rect.y).toBeLessThan(808);expect(await page.evaluate(()=>scrollY)).toBe(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   await expect(page.locator('#mobileWorkOverview #workQuote')).toBeHidden();await page.locator('#workDetails summary').press('Enter');await expect(page.locator('#mobileWorkOverview #workQuote')).toBeVisible();await page.locator('#workDetails summary').press('Enter');
   // Normal search, save, archive and exact back/forwards with mode context.
   await search(page,'스토커',1979,'FILM');await lens(page,'story');const before=await deck(page);await lens(page,'mood');const after=await deck(page);const moodUrl=page.url();await page.goBack();await settled(page);await expect.poll(()=>deck(page)).toEqual(before);await page.goForward();await settled(page);await expect.poll(()=>deck(page)).toEqual(after);await page.reload();await settled(page);await expect.poll(()=>deck(page)).toEqual(after);expect(page.url()).toBe(moodUrl);
   await page.locator('#saveBtn').click();await expect(page.locator('#archiveCount')).toHaveText('1');await page.locator('#trialOpenArchive').click();await expect(page.locator('#trialArchive')).toBeVisible();await expect(page.locator('#meaningBody')).toContainText('두 번째 작품');await expect(page.locator('#trialWorks')).toContainText('스토커');expect(new URL(page.url()).searchParams.get('view')).toBe('archive');await page.reload();await expect(page.locator('#trialWorks')).toContainText('스토커');await expect(page.locator('#archiveCount')).toHaveText('1');
   await page.locator('[data-trial-remove]').click();await expect(page.locator('#archiveCount')).toHaveText('0');await expect(page.locator('#meaningBody')).toContainText('첫 별');if(preview){expect(new URL(page.url()).searchParams.get('modePreview')).toBe('130');expect(calls.filter(c=>c.path==='/api/recommendations').every(c=>c.body.modePreview==='v130')).toBeTruthy()}else expect(new URL(page.url()).searchParams.has('modePreview')).toBeFalsy();
   expect(calls.filter(c=>c.path==='/api/archive'&&c.method!=='GET')).toHaveLength(0);expect(calls.filter(c=>c.path==='/api/constellation/associations')).toHaveLength(0);expect(errors).toEqual([]);
   report.regressions.push({preview,status:'pass',viewport:[390,844],firstReasonTop:Math.round(rect.y),firstReasonBottom:Math.round(rect.y+rect.height),mobileOverviewDisclosure:true,navigationExact:true,guestSaveReloadRemove:true,archiveRoute:true,noCloudWrites:true,errors});save()
  }catch(e){report.regressions.push({preview,status:'fail',message:String(e),url:page.url(),errors});save()}finally{await context.close()}
 }
 console.log(JSON.stringify({examples:report.examples.map(x=>[x.case.cohort,x.status,x.message]),regressions:report.regressions},null,2));
 if([...report.examples,...report.regressions,...report.searchEditions].some(x=>x.status!=='pass'))process.exitCode=1;
}finally{globalThis.fetch=oldFetch;await browser.close();await new Promise(r=>server.close(r));save()}
