import {test,expect} from '@playwright/test';import worker from '../../dist/server/index.js';
async function setup(page,admin=false){
 let counter=0;globalThis.fetch=async()=>Response.json({},{status:503});await page.route(/^https:\/\//,r=>r.abort());
 if(admin)await page.addInitScript(()=>localStorage.setItem('taste-constellation.supabase-session.v1',JSON.stringify({access_token:'fixture-reviewer',expires_at:4e9,family:'fixture'})));
 await page.route('**/api/**',async route=>{const req=route.request(),u=new URL(req.url()),method=req.method(),body=['GET','HEAD'].includes(method)?null:req.postData();
 if(admin&&u.pathname==='/api/auth-session')return route.fulfill({json:{user:{id:'fixture-admin',email:'fixture-reviewer@example.test'},canReview:true}});
 if(admin&&!['/api/search','/api/recommendations'].includes(u.pathname))return route.fulfill({json:{items:[],nodes:[],edges:[],tags:[]}});
 const r=await worker.fetch(new Request('https://fixture.test'+u.pathname+u.search,{method,headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'mobile-first-Y-'+counter++},...(body?{body}:{})}),{});let data;try{data=await r.json()}catch{data={}}return route.fulfill({status:r.status,json:data});});
}
test('mobile first reason is visible before scrolling, source overview remains reachable, and desktop restoration uses the original nodes',async({page})=>{
 await setup(page);await page.route('https://**/*',r=>r.request().resourceType()==='image'?r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="94"/>'}):r.fallback());await page.setViewportSize({width:390,height:844});await page.goto('/?check=1');await expect(page.locator('#archiveNavLabel')).toHaveText('임시 성좌');const card=page.locator('#recommendations .rec-card').first();await expect(card.locator('h4')).toHaveText('강철의 연금술사');await expect(card.locator('.match-score')).toHaveText('양쪽 근거 확인');
 const rect=await card.locator('.reason').boundingBox();expect(rect.y).toBeLessThan(808);expect(await page.evaluate(()=>scrollY)).toBe(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await expect(page.locator('#mobileWorkOverview #nebulaStage')).toBeHidden();await expect(page.locator('#mobileWorkOverview #workQuote')).toBeHidden();await page.locator('#workDetails summary').focus();await page.locator('#workDetails summary').press('Enter');await expect(page.locator('#mobileWorkOverview #nebulaStage')).toBeVisible();await expect(page.locator('#mobileWorkOverview #workQuote')).toBeVisible();await expect(page.locator('#mobileWorkOverview [data-orbit-pick]:visible')).toHaveCount(2);await page.locator('#workDetails summary').press('Enter');
 await page.setViewportSize({width:1440,height:1000});await expect(page.locator('.nebula-hero #nebulaStage')).toBeVisible();await expect(page.locator('.work-copy #workQuote')).toBeVisible();await expect(page.locator('#workQuote')).toHaveCount(1);
 await page.setViewportSize({width:390,height:844});await expect(page.locator('#mobileWorkOverview #nebulaStage')).toBeHidden();await expect(page.locator('#workPoster')).toHaveCount(1);await expect(page.locator('#trialOpenArchive')).toBeVisible();await expect(page.locator('#saveBtn')).toBeVisible();
});
test('admin-only stylesheet loads on actual review dialog opening, with original styles present',async({page})=>{
 await setup(page,true);await page.goto('/?check=1');await expect(page.locator('#metadataReviewBtn')).toBeVisible();await expect(page.locator('#metadataOperationsStyles')).toHaveCount(0);
 const resource=page.waitForResponse(r=>r.url().includes('/metadata-operations.css?v=3')&&r.ok());await page.locator('#metadataReviewBtn').click();await resource;await expect(page.locator('#metadataReviewDialog')).toBeVisible();
 expect(await page.locator('.metadata-quality-bulk').evaluate(el=>getComputedStyle(el).display)).toBe('flex');
 expect(await page.locator('#duplicateCandidateList').evaluate(el=>getComputedStyle(el).display)).toBe('grid');expect(await page.locator('#duplicateMergeList').evaluate(el=>getComputedStyle(el).maxHeight)).not.toBe('none');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('admin stylesheet network failure still opens the existing dialog; guest cannot reach admin entry',async({page})=>{
 await setup(page,true);await page.route('**/metadata-operations.css?v=3',r=>r.abort());await page.goto('/?check=1');await expect(page.locator('#metadataReviewBtn')).toBeVisible();await page.locator('#metadataReviewBtn').click();await expect(page.locator('#metadataReviewDialog')).toBeVisible();await expect(page.locator('#metadataOperationsStyles')).toHaveCount(0);await page.locator('#metadataReviewDialog .dialog-close').click();await expect(page.locator('#metadataReviewDialog')).toBeHidden();
 // Separate clean context proves the guest does not get the manager entry.
 const c=await page.context().browser().newContext({viewport:{width:390,height:844},baseURL:new URL(page.url()).origin,serviceWorkers:'block'});try{const guest=await c.newPage();await setup(guest,false);await guest.goto('/?check=1');await expect(guest.locator('#authLabel')).toHaveText('로그인');await expect(guest.locator('#metadataReviewBtn')).toBeHidden();await expect(guest.locator('#metadataOperationsStyles')).toHaveCount(0);}finally{await c.close()}
});
