import {test,expect} from '@playwright/test';import worker from '../../dist/server/index.js';
let ip=0;
async function setup(page){
 globalThis.fetch=async()=>Response.json({error:'isolated upstream unavailable'},{status:503});
 const calls=[],errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{const req=route.request(),u=new URL(req.url()),method=req.method(),body=['GET','HEAD'].includes(method)?null:req.postData();const r=await worker.fetch(new Request('https://fixture.test'+u.pathname+u.search,{method,headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'nav-Z-'+ip++},...(body?{body}:{})}),{});let data;try{data=await r.json()}catch{data={}};if(u.pathname==='/api/recommendations')calls.push({body:JSON.parse(body),items:data.items||[]});return route.fulfill({status:r.status,json:data});});return {calls,errors};
}
const address=p=>new URL(p.url()).searchParams;
async function settled(page){await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');await expect(page.locator('#recommendations .rec-open').first()).toBeVisible();}
const deck=page=>page.locator('#recommendations .rec-open').evaluateAll(es=>es.map(e=>[e.dataset.recommendation,e.querySelector('.reason').textContent]));
async function exact(page,expected){await settled(page);await expect.poll(()=>deck(page)).toEqual(expected)}
async function lens(page,mode){await page.locator('#modeTabs [data-mode="'+mode+'"]').click();await expect(page.locator('#modeTabs [data-mode="'+mode+'"]')).toHaveAttribute('aria-selected','true');await settled(page);}
async function search(page,title,year){await page.getByRole('combobox',{name:'작품 검색'}).fill(title);await page.getByRole('option').filter({hasText:title}).filter({hasText:String(year)}).first().click();await expect(page.locator('#workTitle')).toHaveText(title);await settled(page);}
test('stable navigation: six mode entries, same-tab/revisit order, back/forward/reload exact, guest archive route and privacy',async({page,browser,context})=>{
 const {calls,errors}=await setup(page);await page.goto('/?check=1');await settled(page);await search(page,'퍼소나',1966);
 const deep=await deck(page);await lens(page,'story');const story=await deck(page);const storyUrl=page.url();await lens(page,'mood');const mood=await deck(page);
 await page.goBack();await expect(page.locator('#modeTabs [data-mode="story"]')).toHaveAttribute('aria-selected','true');await exact(page,story);
 await page.goForward();await expect(page.locator('#modeTabs [data-mode="mood"]')).toHaveAttribute('aria-selected','true');await exact(page,mood);
 await lens(page,'story');await exact(page,story);const len=await page.evaluate(()=>history.length);await lens(page,'story');expect(await page.evaluate(()=>history.length)).toBe(len);
 await page.locator('#recommendations .rec-open').first().click();await expect(page.locator('#workTitle')).not.toHaveText('퍼소나');await settled(page);const child=await deck(page);const childUrl=page.url();
 await page.goBack();await expect(page.locator('#workTitle')).toHaveText('퍼소나');await exact(page,story);await page.reload();await exact(page,story);await page.goForward();await expect.poll(()=>page.url()).toBe(childUrl);await exact(page,child);await page.reload();await exact(page,child);
 await page.goBack();await exact(page,story);await page.locator('#saveBtn').click();await expect(page.locator('#archiveCount')).toHaveText('1');await settled(page);
 const hide=page.locator('#recommendations [data-feedback="-1"]').first(),hidden=await hide.getAttribute('data-to');await hide.click();await settled(page);await expect(page.locator('#recommendations [data-recommendation="'+hidden+'"]')).toHaveCount(0);
 const afterHide=await deck(page);await page.locator('#trialOpenArchive').click();expect(address(page).get('view')).toBe('archive');await expect(page.locator('#trialArchive')).toBeVisible();await page.reload();await expect(page.locator('#trialArchive')).toBeVisible();await expect(page.locator('#trialWorks .trial-work')).toHaveCount(1);expect(address(page).get('view')).toBe('archive');
 await page.goBack();await expect(page.locator('#discoverView')).toBeVisible();await exact(page,afterHide);await page.goForward();await expect(page.locator('#trialArchive')).toBeVisible();await page.locator('#trialDiscover').click();await exact(page,afterHide);await expect(page.locator('#recommendations [data-recommendation="'+hidden+'"]')).toHaveCount(0);
 const state=await page.evaluate(()=>history.state);expect(state.v).toBe(1);expect(state.context.trail.length).toBeLessThanOrEqual(90);expect(state.context.trail.every(e=>e.reason===''||/^rk1:/.test(e.reason))).toBeTruthy();expect(JSON.stringify(state)).not.toMatch(/access_token|refresh_token|myComment|archiveMatch|aiComment|personalization/);expect(page.url()).not.toMatch(/trialHidden|context|rk1|notes|token/);
 const fresh=await browser.newContext({baseURL:new URL(page.url()).origin,serviceWorkers:'block'});try{const q=await fresh.newPage(),freshLog=await setup(q);await q.goto(storyUrl);await settled(q);await expect(q.locator('#archiveCount')).toHaveText('0');expect(freshLog.calls.every(c=>!c.body.trialWorks?.length&&!c.body.trialHidden?.length)).toBeTruthy();expect(freshLog.calls[0].body.previousReasons).toEqual([]);expect(freshLog.errors).toEqual([])}finally{await fresh.close()}
 expect(calls.length).toBeGreaterThan(5);expect(deep).not.toEqual(story);expect(errors).toEqual([]);
});
test('preview actual worker: public lenses have distinct history and exact replay with prior exposure on reload',async({page})=>{
 const {calls,errors}=await setup(page);await page.goto('/?check=1&modePreview=130');await settled(page);await search(page,'기생충',2019);
 await lens(page,'story');const story=await deck(page);await lens(page,'idea');const idea=await deck(page);await lens(page,'visual');const visual=await deck(page);const visualUrl=page.url();
 await page.goBack();await expect(page.locator('#modeTabs [data-mode="idea"]')).toHaveAttribute('aria-selected','true');await exact(page,idea);
 await page.goBack();await expect(page.locator('#modeTabs [data-mode="story"]')).toHaveAttribute('aria-selected','true');await exact(page,story);
 await page.goForward();await exact(page,idea);await page.goForward();await exact(page,visual);await page.reload();await exact(page,visual);expect(page.url()).toBe(visualUrl);expect(address(page).get('modePreview')).toBe('130');
 await page.locator('#recommendations .rec-open').first().click();await expect(page.locator('#workTitle')).not.toHaveText('기생충');await settled(page);const child=await deck(page);await page.goBack();await exact(page,visual);await page.goForward();await exact(page,child);await page.reload();await exact(page,child);
 expect(calls.every(c=>c.body.modePreview==='v130')).toBeTruthy();expect(errors).toEqual([]);
});
