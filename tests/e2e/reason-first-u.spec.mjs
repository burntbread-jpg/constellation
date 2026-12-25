import {test,expect} from '@playwright/test';import AxeBuilder from '@axe-core/playwright';import fs from 'node:fs';import worker from '../../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
const lf={id:'tmdb:movie:448491',title:'리틀 포레스트',originalTitle:'리틀 포레스트',year:2018,mediaType:'FILM',creator:'임순례',description:'도시에서 지친 혜원이 고향으로 돌아와 친구들을 만나 농사를 짓고 제철 재료로 요리를 한다.',tags:['드라마'],posterUrl:'https://image.tmdb.org/t/p/w500/placeholder.jpg'};
const wall={...refs.find(x=>x.title==='월-E'&&x.year===2008),id:'catalog:film:월e:2008'};
const whip={...refs.find(x=>x.title==='위플래쉬'&&x.year===2014),id:'tmdb:movie:244786'};
async function routeActual(page){
 let calls=[],i=0;const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/recommendations'){
   const body=req.postDataJSON(),response=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'reason-u-case-'+i++},body:JSON.stringify(body)}),{}),data=await response.json();calls.push({body,data});return route.fulfill({status:response.status,json:data});
  }
  if(url.pathname==='/api/search')return route.fulfill({json:{items:[lf,wall,whip,...refs.filter(w=>w.title===url.searchParams.get('q')).map(w=>({...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey}))].filter(w=>w.title===url.searchParams.get('q'))}});
  return route.fulfill({json:{items:[]}});
 });
 return {calls,errors};
}
async function search(page,w){await page.getByRole('combobox',{name:'작품 검색'}).fill(w.title);await page.getByRole('option').filter({hasText:w.title}).filter({hasText:String(w.year)}).first().click();await expect(page.locator('#workTitle')).toHaveText(w.title);}
async function mode(page,value){await page.locator('#modeTabs [data-mode="'+value+'"]').click();await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');}
async function mainReasonMatches(page,calls,source,modeValue){
 const data=calls.filter(x=>x.body.work.title===source.title&&x.body.mode===modeValue).at(-1)?.data;
 expect(data).toBeTruthy();
 for(const item of data.items){
  const card=page.locator('article[data-card-id]').filter({has:page.locator('.rec-open h4',{hasText:item.title})});
  await expect(card).toHaveCount(1);
  const proof=item.modeEvidence,actualReason=proof&&['edition-form-replacement-k','edition-form-replacement-l','edition-pair-contrast'].includes(proof.method)&&proof.bridge||item.reason;
  await expect(card.locator('.rec-open .reason')).toHaveText(actualReason);
  await expect(card.locator('.rec-open .reason')).toHaveCount(1);
  await expect(card.locator('.rec-open')).not.toContainText(/내부 연결 점수|작품 정보 완성도|BRIDGE SCORE/);
  const detail=card.locator('details.rec-details').first();
  await expect(detail.locator('.rec-detail-body')).toBeHidden();
 }
 return data;
}
test('reason-first actual default: verified and unverified cards stay truthful; one tap reveals exact links and internal score',async({page})=>{
 const {calls,errors}=await routeActual(page);await page.goto('/?check=1');await search(page,lf);await mode(page,'story');
 const d=await mainReasonMatches(page,calls,lf,'story');const checked=d.items.find(x=>x.reasonEvidence?.status==='source-checked'),pending=d.items.find(x=>x.reasonEvidence?.status==='needs-review');
 expect(checked).toBeTruthy();expect(pending).toBeTruthy();
 const card=page.locator('article[data-card-id]').filter({hasText:checked.title});
 await expect(card.locator('.match-score')).toHaveText('양쪽 근거 확인');await expect(card.locator('.reason')).toBeVisible();
 const other=page.locator('article[data-card-id]').filter({hasText:pending.title});await expect(other.locator('.match-score')).toContainText('탐색 후보');await expect(other.locator('.reason')).toContainText('확인하지 못했어요');
 const details=card.locator('[data-reason-sources]');await expect(details.locator('a').first()).toBeHidden();
 await details.locator('summary').focus();await details.locator('summary').press('Enter');await expect(details.locator('.rec-detail-body')).toBeVisible();
 expect(await details.locator('a').evaluateAll(els=>els.map(a=>a.getAttribute('href')))).toEqual([...new Set(checked.reasonEvidence.citations.map(c=>c.source))]);await expect(details).toContainText('작품 평점 아님');await expect(page.locator('#workTitle')).toHaveText(lf.title);
 await mode(page,'mood');await mainReasonMatches(page,calls,lf,'mood');
 expect(new URL(page.url()).searchParams.has('modePreview')).toBe(false);expect(errors).toEqual([]);
});
test('work details collapse technical numbers by default; keyboard disclosure keeps metadata correction, sources and save controls usable',async({page})=>{
 const {calls,errors}=await routeActual(page);await page.goto('/?check=1');await search(page,wall);await mode(page,'visual');
 const d=await mainReasonMatches(page,calls,wall,'visual');expect(d.items.some(w=>w.title==='코코')).toBeTruthy();expect(d.items.some(w=>w.title==='그래비티')).toBeTruthy();
 await expect(page.locator('#saveBtn')).toBeVisible();
 for(const q of ['#bridgeScore','#bridgeAxes','#metadataProvenance','#tasteTags','#reportMetadataBtn'])await expect(page.locator(q)).toBeHidden();
 await page.locator('#workDetails summary').focus();await page.locator('#workDetails summary').press('Enter');
 for(const q of ['#bridgeScore','#bridgeAxes','#metadataProvenance','#tasteTags','#reportMetadataBtn'])await expect(page.locator(q)).toBeVisible();
 const openAxe=await new AxeBuilder({page}).include('#workSection').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
 expect(openAxe.violations.filter(v=>['serious','critical'].includes(v.impact))).toEqual([]);
 await page.locator('#reportMetadataBtn').click();await expect(page.locator('#metadataReportDialog')).toBeVisible();
 await page.locator('#metadataReportDialog .dialog-close').click();await expect(page.locator('#metadataReportDialog')).toBeHidden();
 await page.locator('#workDetails summary').click();await expect(page.locator('#bridgeScore')).toBeHidden();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const results=await new AxeBuilder({page}).include('#workSection').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
 expect(results.violations.filter(v=>['serious','critical'].includes(v.impact))).toEqual([]);
 expect(errors).toEqual([]);
});
test('preview keeps exact comparative evidence and exposes source links without claiming source-checked default status',async({page})=>{
 const {calls,errors}=await routeActual(page);await page.goto('/?check=1&modePreview=130');await search(page,whip);await mode(page,'visual');
 const data=await mainReasonMatches(page,calls,whip,'visual');expect(data.items).toHaveLength(3);
 const x=data.items.find(item=>item.modeEvidence?.citations?.length);expect(x).toBeTruthy();
 const card=page.locator('article[data-card-id]').filter({hasText:x.title}),detail=card.locator('[data-facet-sources]');
 await expect(card.locator('.match-score')).not.toHaveText('양쪽 근거 확인');
 await detail.locator('summary').click();const urls=await detail.locator('a').evaluateAll(a=>a.map(x=>x.getAttribute('href')));
 expect(urls).toEqual([...new Set(x.modeEvidence.citations.map(c=>c.source))]);
 await expect(card.locator('.rec-feedback')).toHaveCount(0);
 await card.locator('.rec-open').click();await expect(page.locator('#workTitle')).toHaveText(x.title);
 expect(new URL(page.url()).searchParams.get('modePreview')).toBe('130');expect(errors).toEqual([]);
});
