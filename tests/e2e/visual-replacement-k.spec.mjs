import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import worker from '../../dist/server/index.js';
const refs=JSON.parse(readFileSync(new URL('../../dist/client/work-reference.json',import.meta.url)));
const catalog=refs.filter(w=>!w.directOnly&&w.catalogStatus!=='quarantined').map(w=>({...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey}));
test('a new verified replacement is visibly evidence-linked and its preview address survives refresh',async({page},info)=>{
 const errors=[],calls=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),payload=req.postDataJSON();
  if(url.pathname==='/api/recommendations'){
    calls.push(payload);
    const response=await worker.fetch(new Request('https://fixture.test'+url.pathname,{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'isolated-k-'+info.project.name+'-'+info.testId},body:JSON.stringify(payload)}),{});
    return route.fulfill({status:response.status,json:await response.json()});
  }
  if(url.pathname==='/api/search')return route.fulfill({json:{items:catalog.filter(w=>w.title===url.searchParams.get('q'))}});
  return route.fulfill({json:{items:[]}});
 });
 await page.goto('/?check=1&modePreview=130');
 const search=page.getByRole('combobox',{name:'작품 검색'}),panel=page.locator('#recommendations');
 await search.fill('이터널 선샤인');await page.getByRole('option').filter({hasText:'이터널 선샤인'}).filter({hasText:'2004'}).first().click();
 for(const t of ['deep','story','mood','idea','visual']){
  await page.locator('#modeTabs [data-mode="'+t+'"]').click();await expect(panel).toHaveAttribute('aria-busy','false');
 }
 const card=panel.locator('article[data-card-id]').filter({hasText:'인셉션'});
 await expect(card).toHaveCount(1);await expect(card).toContainText('시각 기법 대조');
 await card.locator('[data-facet-sources] summary').click();
 await expect(card.locator('[data-facet-sources]').getByRole('link')).toHaveCount(2);
 await expect(card.locator('[data-facet-sources]')).toContainText('식탁');
 await expect(card.locator('[data-facet-sources]')).toContainText('호텔 복도');
 expect(new URL(page.url()).searchParams.get('modePreview')).toBe('130');
 const share=page.url();
 await page.reload();await expect(page.locator('#workTitle')).toHaveText('이터널 선샤인');await expect(panel).toHaveAttribute('aria-busy','false');
 expect(new URL(page.url()).searchParams.get('modePreview')).toBe('130');
 await expect(page.getByRole('tab',{name:'VISUAL'})).toHaveAttribute('aria-selected','true');
 expect(calls.every(x=>x.modePreview==='v130')).toBe(true);
 expect(errors).toEqual([]);
});
test('rejected non-visual prose comparison is held honestly and a shorter deck explains the gap',async({page},info)=>{
 await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),payload=req.postDataJSON();
  if(url.pathname==='/api/recommendations'){
   const response=await worker.fetch(new Request('https://fixture.test'+url.pathname,{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'isolated-k-'+info.project.name+'-'+info.testId},body:JSON.stringify(payload)}),{});return route.fulfill({status:response.status,json:await response.json()});
  }
  if(url.pathname==='/api/search')return route.fulfill({json:{items:catalog.filter(w=>w.title===url.searchParams.get('q'))}});
  return route.fulfill({json:{items:[]}});
 });
 await page.goto('/?check=1&modePreview=130');
 await page.getByRole('combobox',{name:'작품 검색'}).fill('인간 실격');await page.getByRole('option').filter({hasText:'인간 실격'}).filter({hasText:'1948'}).first().click();
 const panel=page.locator('#recommendations');
 for(const t of ['deep','story','mood','idea','visual']){await page.locator('#modeTabs [data-mode="'+t+'"]').click();await expect(panel).toHaveAttribute('aria-busy','false');}
 await expect(panel.locator('article[data-card-id]')).toHaveCount(2);
 await expect(panel.locator('article[data-card-id]').filter({hasText:'퍼소나'})).toHaveCount(0);
 await expect(panel.locator('[data-held-k]')).toContainText('다른 연결 방식도 살펴보세요');
});
