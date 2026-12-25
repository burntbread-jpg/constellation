import {expect,test} from '@playwright/test';
import fs from 'node:fs';import worker from '../../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
const storage='taste-constellation.guest-trial.v1',session='taste-constellation.supabase-session.v1';
const get=(title,year)=>{const r=refs.find(w=>w.title===title&&(!year||w.year===year)&&!w.searchOnly);if(!r)throw Error(title);return {...r,id:r.id||r.providerId||'catalog:'+(r.canonicalKey||r.mediaType.toLowerCase()+':'+r.title.replace(/[^\p{L}\p{N}]/gu,'').toLowerCase()+':'+r.year)}};
const works=['동경 이야기','괴물','작은 아씨들','도쿄 갓파더즈','강철의 연금술사','인터스텔라'].map(t=>get(t));
const fakeOwner={id:'fixture-account',email:'fixture-reader@example.test'};
async function setup(page,{account=false}={}){
 let requests=[],writes=[],stored=[{...works[0],rating:2,myComment:'기존 감상 보존',archiveState:'completed'}],counter=0;
 await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,auth=req.headers().authorization==='Bearer fake-guest-trial';
  if(p==='/api/auth-session')return route.fulfill(auth?{json:{user:fakeOwner}}:{status:401,json:{}});
  if(p==='/api/archive'){
    if(req.method()==='POST'){const d=req.postDataJSON();writes.push(d);
      if(!auth)return route.fulfill({status:401,json:{}});
      expect(d.confirmation).toBe('IMPORT_LIKED_5');expect(d.trialImport).toBe(true);
      const items=d.trialWorks.map(w=>{const existing=stored.some(x=>x.title===w.title&&x.year===w.year&&x.mediaType===w.mediaType);if(!existing)stored.push({...w,rating:5,archiveState:'completed'});return {id:w.id,sourceId:w.id,status:existing?'existing':'added'}});
      return route.fulfill({json:{items,added:items.filter(x=>x.status==='added').length,existing:items.filter(x=>x.status==='existing').length,retry:0}});
    }
    return route.fulfill(auth?{json:{items:stored}}:{status:401,json:{}});
  }
  if(p==='/api/search')return route.fulfill({json:{items:works.filter(x=>x.title===url.searchParams.get('q'))}});
  if(p==='/api/recommendations'){
    const d=req.postDataJSON();requests.push({auth,body:d});
    const response=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'guest-browser-'+counter++,'x-taste-check':'1'},body:JSON.stringify(auth?{...d,trialWorks:undefined}:d)}),{});
    return route.fulfill({status:response.status,json:await response.json()});
  }
  if(p==='/api/taste-profile')return route.fulfill({json:{tags:[],statement:'기존 계정 데이터'}});
  if(p==='/api/constellation')return route.fulfill({json:{nodes:stored,edges:[]}});
  return route.fulfill({json:{items:[]}});
 });
 if(account)await page.addInitScript(({session,storage,works})=>{localStorage.setItem(session,JSON.stringify({access_token:'fake-guest-trial',expires_at:4e9,family:'fake'}));localStorage.setItem(storage,JSON.stringify(works));},{session,storage,works:works.slice(0,3)});
 return {requests,writes,stored};
}
async function openWork(page,w){await page.getByRole('combobox',{name:'작품 검색'}).fill(w.title);await page.getByRole('option').filter({hasText:w.title}).filter({hasText:String(w.year)}).first().click();await expect(page.locator('#workTitle')).toHaveText(w.title);await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false')}
async function add(page,w){await openWork(page,w);await expect(page.locator('#saveBtn')).toContainText('임시 성좌에 담기');await page.locator('#saveBtn').click();await expect(page.locator('#saveBtn')).toContainText('임시 성좌에서 빼기');}
test('guest actual search, keyboard add, 1/3/5 trial signals, persistence, exact edition list and clear',async({page})=>{
 const {requests,writes}=await setup(page);await page.goto('/?check=1');await expect(page.locator('#trialOpenArchive')).toBeVisible();
 await openWork(page,works[5]);const before=requests.filter(x=>x.body.work.title===works[5].title).at(-1);expect(before.body.trialWorks).toBeUndefined();
 for(let n=0;n<5;n++){await add(page,works[n]);await expect(page.locator('#archiveCount')).toHaveText(String(n+1));if([0,2,4].includes(n)){await openWork(page,works[5]);await expect.poll(()=>requests.filter(x=>x.body.work.title===works[5].title).at(-1).body.trialWorks?.length).toBe(n+1);}}
 await page.locator('#trialOpenArchive').focus();await page.locator('#trialOpenArchive').press('Enter');await expect(page.locator('#trialArchive')).toBeVisible();await expect(page.locator('#trialWorks li.trial-work')).toHaveCount(5);await expect(page.locator('#trialSignals')).toContainText('5개 작품의 취향 단서');
 await page.reload();await expect(page.locator('#archiveCount')).toHaveText('5');await page.locator('[data-view="archive"]').click();await expect(page.locator('#trialWorks li.trial-work')).toHaveCount(5);
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).every(w=>!('analysis' in w)&&!('myComment' in w)&&!('rating' in w)),storage)).toBeTruthy();
 await page.locator('#trialWorks [data-trial-remove]').first().click();await expect(page.locator('#archiveCount')).toHaveText('4');await expect(page.locator('#trialWorks li.trial-work')).toHaveCount(4);
 page.once('dialog',d=>d.accept());await page.locator('#trialClear').click();await expect(page.locator('#archiveCount')).toHaveText('0');await expect(page.locator('#trialWorks li.trial-work')).toHaveCount(0);expect(writes).toHaveLength(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('authenticated browser trial stays separate and only explicitly selected entries are imported; prior note and browser list survive',async({page})=>{
 const {requests,writes,stored}=await setup(page,{account:true});await page.goto('/?check=1');await expect(page.locator('#authLabel')).toHaveText(fakeOwner.email);await page.locator('[data-view="archive"]').click();
 await expect(page.locator('#archiveContent')).toBeVisible();await expect(page.locator('#trialTransfer')).toBeVisible();await expect(page.locator('#trialArchive')).toBeHidden();expect(writes).toHaveLength(0);expect(requests.filter(r=>r.auth).every(r=>!('trialWorks' in r.body))).toBeTruthy();
 await page.locator('#trialTransferDetails summary').click();await expect(page.locator('#trialTransferItems input')).toHaveCount(3);await expect(page.locator('#trialTransferItems input').first()).toBeDisabled();await expect(page.locator('#trialImportBtn')).toBeDisabled();
 await page.locator('#trialTransferItems input:not(:disabled)').first().check();await expect(page.locator('#trialImportBtn')).toBeEnabled();
 page.once('dialog',d=>d.dismiss());await page.locator('#trialImportBtn').click();expect(writes).toHaveLength(0);
 page.once('dialog',d=>d.accept());await page.locator('#trialImportBtn').click();await expect(page.locator('#trialTransferStatus')).toContainText('추가 1개');await expect(page.locator('#archiveCount')).toHaveText('2');
 expect(writes).toHaveLength(1);expect(writes[0].trialWorks).toHaveLength(1);expect(stored[0].rating).toBe(2);expect(stored[0].myComment).toBe('기존 감상 보존');
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).length,storage)).toBe(3);
});
test('blocked browser storage is stated honestly and guest edits stay in memory',async({page})=>{
 await setup(page);await page.addInitScript(key=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)throw new Error('storage blocked');return original.call(this,k,v)}},storage);
 await page.goto('/?check=1');await expect(page.locator('#trialOpenArchive')).toBeVisible();await add(page,works[0]);await expect(page.locator('#trialSaveHint')).toContainText('저장이 차단');await page.locator('#trialOpenArchive').click();await expect(page.locator('#trialStorageStatus')).toContainText('새로고침 후 사라질 수');
});

test('browser-local updates sync across tabs, but a fresh browser context has no guest taste',async({page,context,browser})=>{
 const a=await setup(page),other=await context.newPage();await setup(other);
 const fresh=await browser.newContext({baseURL:'http://127.0.0.1:43171',serviceWorkers:'block'});const isolated=await fresh.newPage();await setup(isolated);
 try{
  await Promise.all([page.goto('/?check=1'),other.goto('/?check=1'),isolated.goto('/?check=1')]);
  await expect(page.locator('#trialOpenArchive')).toBeVisible();await expect(other.locator('#trialOpenArchive')).toBeVisible();await expect(isolated.locator('#trialOpenArchive')).toBeVisible();
  await add(page,works[0]);await expect(other.locator('#archiveCount')).toHaveText('1');await expect(isolated.locator('#archiveCount')).toHaveText('0');
  await other.locator('[data-view="archive"]').click();await expect(other.locator('#trialWorks')).toContainText(works[0].title);
  await other.locator('[data-trial-remove]').click();await expect(page.locator('#archiveCount')).toHaveText('0');expect(a.writes).toHaveLength(0);
 }finally{await other.close();await fresh.close()}
});
test('20-item trial limit is visible and cannot silently add a 21st edition',async({page})=>{
 const {writes}=await setup(page);
 const preset=[...new Map(refs.filter(w=>w.title!==works[5].title&&!w.searchOnly&&w.creator&&w.year&&w.mediaType&&w.id&&w.posterUrl).map(w=>[w.title+'|'+w.mediaType+'|'+w.year,w])).values()].slice(0,20);
 expect(preset).toHaveLength(20);
 await page.addInitScript(({key,preset})=>localStorage.setItem(key,JSON.stringify(preset)),{key:storage,preset});
 await page.goto('/?check=1');await expect(page.locator('#archiveCount')).toHaveText('20');
 await openWork(page,works[5]);await page.locator('#saveBtn').click();await expect(page.locator('#toast')).toContainText('20개까지');
 await expect(page.locator('#archiveCount')).toHaveText('20');expect(writes).toHaveLength(0);
});
test.describe('offline guest trial',()=>{
 test.use({serviceWorkers:'allow'});
 test('locally cached trial can add a liked work offline and retain it after offline reload',async({page,context})=>{
  await setup(page);await page.goto('/');await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>null));
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBeTruthy();
  await expect(page.locator('#trialOpenArchive')).toBeVisible();
  await context.setOffline(true);
  await page.locator('#saveBtn').click();await expect(page.locator('#archiveCount')).toHaveText('1');
  await page.reload();await expect(page.locator('#archiveCount')).toHaveText('1');await page.locator('[data-view="archive"]').click();
  await expect(page.locator('#trialWorks')).toContainText('신세기 에반게리온');
 });
});
