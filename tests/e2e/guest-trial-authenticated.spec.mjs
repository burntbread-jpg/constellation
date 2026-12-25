import {test,expect} from '@playwright/test';
import fs from 'node:fs';import worker from '../../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
const source=get('인터스텔라',2014),family=['동경 이야기','괴물','작은 아씨들','도쿄 갓파더즈','강철의 연금술사'].map(t=>get(t)),sf=['공각기동대','매트릭스','블레이드 러너','가타카','신세기 에반게리온'].map(t=>get(t));
function get(title,year){const r=refs.find(w=>w.title===title&&(!year||w.year===year)&&!w.searchOnly);if(!r)throw Error(title);const key=[r.title,r.originalTitle].filter(Boolean).map(x=>x.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0];return {...r,id:(r.providerOnly?r.providerId:r.id)||['catalog',r.mediaType.toLowerCase(),key,['BOOK','MANGA'].includes(r.mediaType)?'series':r.year].join(':')}};
const sessionKey='taste-constellation.supabase-session.v1';
const accounts=[{id:'01010101-0101-4101-8101-010101010101',email:'family-fixture@example.test',token:'fixture-family-token',profile:family},{id:'02020202-0202-4202-8202-020202020202',email:'sf-fixture@example.test',token:'fixture-sf-token',profile:sf}];
test('isolated authenticated accounts use actual save and recommendation handlers: 0/1/3/5, contrasting profiles, explicit guest import',async({browser},info)=>{
 test.setTimeout(180000);
 const oldFetch=globalThis.fetch,db={archives:new Map(),works:new Map(),connections:[],saveCalls:[],calls:[]};
 const env={SUPABASE_URL:'https://synthetic-test.invalid',SUPABASE_PUBLISHABLE_KEY:'fake-public',SUPABASE_SERVICE_ROLE_KEY:'fake-service'};
 const read=(url,name)=>url.searchParams.get(name)?.replace(/^eq\./,'');
 const noBody=()=>new Response(null,{status:204});
 const respond=value=>Response.json(value);
 globalThis.fetch=async(input,init={})=>{
   const url=new URL(String(input));if(url.hostname!=='synthetic-test.invalid')return Response.json({},{status:503});
   const method=init.method||'GET',body=init.body===undefined?undefined:JSON.parse(init.body),path=url.pathname.split('/rest/v1/')[1],uid=read(url,'user_id');
   if(url.pathname==='/auth/v1/user'){const a=accounts.find(a=>init.headers.authorization==='Bearer '+a.token);return a?respond({id:a.id,email:a.email}):Response.json({},{status:401})}
   db.calls.push({path,method,uid});
   if(path==='rpc/consume_api_rate_limit')return respond([{allowed:true,request_count:1,remaining:29}]);
   if(path==='profiles'||path==='rpc/backfill_taste_graph'||path==='rpc/taste_similarity_edges'||path==='recommendation_feedback')return respond([]);
   if(path==='archive_items'&&method==='GET'){return respond([...db.archives.values()].filter(x=>x.user_id===uid&&(!read(url,'work_id')||x.work_id===read(url,'work_id'))))}
   if(path==='rpc/save_archive_analysis'){
     const item={...body.p_item,archive_state:'completed',created_at:'2026-12-24T00:00:00Z',updated_at:'2026-12-24T00:00:00Z'};
     if(!accounts.some(a=>a.id===item.user_id))throw Error('unexpected user');
     db.saveCalls.push({uid:item.user_id,id:item.work_id,rating:item.rating});
     db.works.set(body.p_work.id,body.p_work);db.archives.set(item.user_id+'|'+item.work_id,item);return noBody();
   }
   if(path==='works'&&method==='POST'){if(!db.works.has(body.id))db.works.set(body.id,body);return noBody()}
   if(path==='works'&&method==='GET'){const found=db.works.get(read(url,'id'));return respond(found?[found]:[])}
   if(path==='archive_items'&&method==='POST'){
     const key=body.user_id+'|'+body.work_id;if(db.archives.has(key))return respond([]);
     db.archives.set(key,{...body,created_at:'2026-12-24T00:00:00Z',updated_at:'2026-12-24T00:00:00Z'});
     return respond([{work_id:body.work_id}]);
   }
   if(path==='taste_tags'&&method==='POST')return noBody();
   if(path==='connections'&&method==='GET')return respond(db.connections.filter(x=>x.user_id===uid&&(!read(url,'from_work_id')||x.from_work_id===read(url,'from_work_id'))&&(!read(url,'connection_type')||x.connection_type===read(url,'connection_type'))));
   if(path==='rpc/save_connections'){
     for(const row of body.p_connections||[]){const item={...row,user_id:body.p_user_id};db.connections=db.connections.filter(x=>x.user_id!==item.user_id||x.from_work_id!==item.from_work_id||x.to_work_id!==item.to_work_id||x.connection_type!==item.connection_type);db.connections.push(item)}
     return noBody();
   }
   if(path?.startsWith('rpc/'))return respond([]);
   return respond([]);
 };
 const contexts=[],report=[];
 try{
  for(const account of accounts){
   const context=await browser.newContext({baseURL:'http://127.0.0.1:43171',serviceWorkers:'block'});contexts.push(context);
   const page=await context.newPage(),receipts=[];let nonce=0;
   await page.addInitScript(({key,account})=>localStorage.setItem(key,JSON.stringify({access_token:account.token,expires_at:4e9,family:account.token})),{key:sessionKey,account});
   await page.route(/^https:\/\//,r=>r.abort());
   await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(path==='/api/search')return route.fulfill({json:{items:[source,...family,...sf].filter(x=>x.title===url.searchParams.get('q')),sources:{}}});
    if(!['/api/auth-session','/api/archive','/api/recommendations','/api/taste-profile','/api/constellation','/api/connections','/api/taste-similarities'].includes(path))return route.fulfill({json:{items:[]}});
    const requestHeaders={'content-type':'application/json','cf-connecting-ip':'fixture-account-'+info.project.name+'-'+nonce++,'x-taste-check':'1'};
    if(req.headers().authorization)requestHeaders.authorization=req.headers().authorization;
    const response=await worker.fetch(new Request('https://fixture.test'+path+url.search,{method:req.method(),headers:requestHeaders,...(req.method()==='POST'?{body:req.postData()}: {})}),env);
    const data=await response.json();
    if(path==='/api/recommendations'&&req.headers().authorization&&response.ok)receipts.push({work:req.postDataJSON().work.title,mode:req.postDataJSON().mode,data});
    return route.fulfill({status:response.status,json:data});
   });
   const openSeed=async n=>{
    const query=new URLSearchParams({work:source.id,title:source.title,media:source.mediaType,year:String(source.year),mode:'deep',check:'1'});
    receipts.length=0;
    await page.goto('/?'+query);
    await expect(page.locator('#authLabel')).toHaveText(account.email);
    await expect(page.locator('#archiveCount')).toHaveText(String(n));
    await expect(page.locator('#workTitle')).toHaveText(source.title);
    await expect.poll(()=>receipts.filter(x=>x.work===source.title&&x.mode==='deep').at(-1)?.data.diagnostics.archiveSignals,{timeout:15000}).toBe(n);
    await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
    const d=receipts.filter(x=>x.work===source.title&&x.mode==='deep').at(-1).data;
    expect(d.items).toHaveLength(3);
    expect(await page.locator('.rec-card h4').allTextContents()).toEqual(d.items.map(w=>w.title));
    expect(d.items.every(x=>!account.profile.slice(0,n).some(w=>x.title===w.title))).toBeTruthy();
    return {n,items:d.items.map(({id,title,personalization,archiveMatch,similarity})=>({id,title,personalization,archiveMatch,similarity})),signals:d.diagnostics.archiveSignals};
   };
   const accountReport={account:account.email,steps:[await openSeed(0)]};
   for(let i=0;i<5;i++){
    const w=account.profile[i];
    await page.getByRole('combobox',{name:'작품 검색'}).fill(w.title);
    await page.getByRole('option').filter({hasText:w.title}).filter({hasText:String(w.year)}).first().click();
    await expect(page.locator('#workTitle')).toHaveText(w.title);
    await page.locator('#saveBtn').click();
    await expect(page.locator('#saveDialog')).toBeVisible();
    await page.getByRole('radio',{name:'5점'}).check();
    await page.locator('#analyzeSaveBtn').click();
    await expect(page.locator('#archiveCount')).toHaveText(String(i+1));
    await expect(page.locator('#saveDialog')).toBeHidden();
    if([0,2,4].includes(i))accountReport.steps.push(await openSeed(i+1));
   }
   expect(db.saveCalls.filter(x=>x.uid===account.id)).toHaveLength(5);
   expect([...db.archives.values()].filter(x=>x.user_id===account.id&&x.rating===5)).toHaveLength(5);
   expect(accountReport.steps.every((s,i)=>i===0||s.items.some(x=>x.personalization>0))).toBeTruthy();
   report.push(accountReport);
   if(account===accounts[0]){
     // Stage a browser-owned list separately. Login never imports it automatically.
     await page.evaluate(({key,items})=>localStorage.setItem(key,JSON.stringify(items)),{key:'taste-constellation.guest-trial.v1',items:[family[0],sf[0]]});
     await page.reload();await expect(page.locator('#archiveCount')).toHaveText('5');
     await page.locator('[data-view="archive"]').click();
     await page.locator('#trialTransferDetails summary').click();
     await expect(page.locator('#trialTransferItems input').first()).toBeDisabled();
     await page.locator('#trialTransferItems input:not(:disabled)').first().check();
     page.once('dialog',d=>d.accept());await page.locator('#trialImportBtn').click();
     await expect(page.locator('#trialTransferStatus')).toContainText('추가 1개');
     await expect(page.locator('#archiveCount')).toHaveText('6');
     expect([...db.archives.values()].filter(x=>x.user_id===account.id)).toHaveLength(6);
     expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('taste-constellation.guest-trial.v1')).length)).toBe(2);
   }
  }
  fs.writeFileSync((process.env.TRIAL_TEST_RECEIPT_DIR || 'quality/guest-trial-T')+'/synthetic-account-'+info.project.name+'.json',JSON.stringify({method:'Two isolated synthetic Supabase Auth accounts in real browser. Actual handlers and normal archive RPC request body, no production data or external account.',profiles:report,normalSaves:db.saveCalls.length,finalAccountCounts:accounts.map(a=>[a.email,[...db.archives.values()].filter(x=>x.user_id===a.id).length])},null,2));
  expect(report[0].steps[0].items.map(x=>x.title)).toEqual(report[1].steps[0].items.map(x=>x.title));
  expect(report[0].steps.at(-1).items.map(x=>x.title)).not.toEqual(report[1].steps.at(-1).items.map(x=>x.title));
 }finally{await Promise.all(contexts.map(c=>c.close()));globalThis.fetch=oldFetch}
});
