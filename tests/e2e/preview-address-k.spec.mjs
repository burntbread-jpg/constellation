import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

const catalog=JSON.parse(readFileSync(new URL('../../dist/client/search-catalog.json',import.meta.url)));
const ref=(title,year,id)=>({...catalog.find(w=>w.title===title&&w.year===year),id});
const whip=ref('위플래쉬',2014,'tmdb:movie:244786');
const sunshine=ref('이터널 선샤인',2004,'tmdb:movie:38');
const bk=ref('블랙 스완',2010,'tmdb:movie:44214');
const bird=ref('버드맨',2014,'tmdb:movie:194662');
async function routes(page,requests){
 await page.route(/^https:\/\//,route=>route.abort());
 await page.route('**/api/**',route=>{
  const req=route.request(),url=new URL(req.url()),body=req.postDataJSON();
  if(url.pathname==='/api/search')return route.fulfill({json:{items:[whip,sunshine].filter(x=>x.title===url.searchParams.get('q'))}});
  if(url.pathname!=='/api/recommendations')return route.fulfill({json:{items:[]}});
  requests.push(body);
  return route.fulfill({json:{items:body.work.title===whip.title?[sunshine,bk,bird]:[whip,bk,bird]}});
 });
}
const address=(page)=>new URL(page.url()).searchParams;
async function selected(page,work){
 await expect(page.locator('#workTitle')).toHaveText(work.title);
 await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
}
async function search(page,work){
 await page.getByRole('combobox',{name:'작품 검색'}).fill(work.title);
 await page.getByRole('option').filter({hasText:work.title}).filter({hasText:String(work.year)}).first().click();
 await selected(page,work);
}
test('explicit 130 preview persists in search, six tab URLs, work navigation, back/forward, refresh, shared fresh URL',async({page,context})=>{
 const calls=[];
 await routes(page,calls);
 await page.goto('/?check=1&modePreview=130');
 await search(page,whip);
 expect(address(page).get('modePreview')).toBe('130');
 for(const token of ['story','mood','idea','deep','discovery','visual']){
  await page.locator('#modeTabs [data-mode="'+token+'"]').click();
  await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
  expect(address(page).get('modePreview')).toBe('130');
  expect(address(page).get('mode')||'deep').toBe(token);
 }
 await page.locator('.rec-open').filter({hasText:sunshine.title}).click();
 await selected(page,sunshine);
 expect(address(page).get('modePreview')).toBe('130');
 await page.goBack();
 await selected(page,whip);
 expect(address(page).get('modePreview')).toBe('130');
 await expect(page.getByRole('tab',{name:'VISUAL'})).toHaveAttribute('aria-selected','true');
 await page.goForward();
 await selected(page,sunshine);
 expect(address(page).get('modePreview')).toBe('130');
 await page.getByRole('tab',{name:'IDEA'}).click();
 await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
 const share=page.url();
 await page.reload();
 await selected(page,sunshine);
 expect(address(page).get('modePreview')).toBe('130');
 await expect(page.getByRole('tab',{name:'IDEA'})).toHaveAttribute('aria-selected','true');
 const fresh=await context.newPage();
 const sharedCalls=[];await routes(fresh,sharedCalls);
 await fresh.goto(share);await selected(fresh,sunshine);
 expect(address(fresh).get('modePreview')).toBe('130');
 await expect(fresh.getByRole('tab',{name:'IDEA'})).toHaveAttribute('aria-selected','true');
 expect(calls.length).toBeGreaterThanOrEqual(7);
 expect(calls.every(c=>c.modePreview==='v130')).toBe(true);
 expect(sharedCalls.some(c=>c.mode==='idea'&&c.modePreview==='v130')).toBe(true);
});
test('stable access never inherits preview from a previously opened tab, even if same browser storage',async({page,context})=>{
 const calls=[];await routes(page,calls);
 await page.goto('/?check=1&modePreview=130');await search(page,whip);
 const stable=await context.newPage(),stableCalls=[];await routes(stable,stableCalls);
 await stable.goto('/?check=1');await search(stable,whip);
 await stable.getByRole('tab',{name:'VISUAL'}).click();
 await expect(stable.locator('#recommendations')).toHaveAttribute('aria-busy','false');
 expect(address(stable).has('modePreview')).toBe(false);
 expect(stableCalls.length).toBeGreaterThan(0);
 expect(stableCalls.every(x=>x.modePreview===undefined)).toBe(true);
 await stable.reload();await selected(stable,whip);
 expect(address(stable).has('modePreview')).toBe(false);
 expect(stableCalls.every(x=>x.modePreview===undefined)).toBe(true);
});
