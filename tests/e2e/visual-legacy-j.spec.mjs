import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import worker from '../../dist/server/index.js';
const refs=JSON.parse(readFileSync(new URL('../../dist/client/work-reference.json',import.meta.url)));
const catalog=refs.filter(w=>!w.directOnly&&w.catalogStatus!=='quarantined').map(w=>({...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey}));
const ledger=JSON.parse(readFileSync(new URL('../../quality/visual-legacy-audit/final-replay.json',import.meta.url)));
async function setup(page,searchText,year){
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),payload=req.postDataJSON();
  if(url.pathname==='/api/recommendations'){
    const response=await worker.fetch(new Request('https://fixture.test'+url.pathname,{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1'},body:JSON.stringify(payload)}),{});
    const result=await response.json();
    return route.fulfill({status:response.status,json:result});
  }
  if(url.pathname==='/api/search')return route.fulfill({json:{items:catalog.filter(w=>w.title===url.searchParams.get('q'))}});
  return route.fulfill({json:{items:[]}});
 });
 await page.goto('/?check=1&modePreview=130');
 await page.getByRole('combobox',{name:'작품 검색'}).fill(searchText);
 await page.getByRole('option').filter({hasText:searchText}).filter({hasText:year}).first().click();
 const panel=page.locator('#recommendations');await expect(panel).toHaveAttribute('aria-busy','false');
 for(const t of ['deep','story','mood','idea','visual']){
  await page.locator('#modeTabs [data-mode="'+t+'"]').click();await expect(panel).toHaveAttribute('aria-busy','false');
 }
 return {panel,errors};
}
test('VISUAL exact legacy-attested receipt shows independent source links after ordinary tab navigation',async({page})=>{
 const {panel,errors}=await setup(page,'이터널 선샤인','2004');
 const row=ledger.visual.find(c=>c.row===95);expect(row.legacyAudit).toBeTruthy();
 const card=panel.locator('article[data-card-id]').filter({hasText:'장송의 프리렌'});
 await expect(card).toHaveCount(1);await expect(card).toContainText('기억 속 사건');
 const links=card.locator('[data-facet-sources]');await links.locator('summary').click();
 await expect(links.getByRole('link')).toHaveCount(row.citations.length);
 for(const c of row.citations)await expect(links.locator('a').filter({hasText:c.label})).toHaveAttribute('href',c.source);
 expect(errors).toEqual([]);
});
test('VISUAL temporal fact correction shows accurate match cut and not repeated era switching',async({page})=>{
 const {panel,errors}=await setup(page,'2001 스페이스 오디세이','1968');
 const card=panel.locator('article[data-card-id]').filter({hasText:'디스 이즈 어스'});
 // The frozen K queue explicitly authorizes replacing the older comparison.
 // If independently replaced, its real card must show bilateral evidence
 // and the known inaccurate description must not reappear.
 if(await card.count()===0){
   const replacement=panel.locator('article[data-card-id]').filter({hasText:'블레이드 러너'});
   await expect(replacement).toHaveCount(1);
   await expect(replacement).toContainText('시각 기법 대조');
   await replacement.locator('[data-facet-sources] summary').click();
   await expect(replacement.locator('[data-facet-sources]').getByRole('link')).toHaveCount(2);
   await expect(panel).not.toContainText('수천 년');
   expect(errors).toEqual([]);return;
 }
 await expect(card).toHaveCount(1);
 await expect(card).toContainText('수백만 년');
 await expect(card).toContainText('한 번의 시간 도약');
 await expect(card).not.toContainText('수천 년');
 const correction=card.locator('[data-fact-correction-sources]');await correction.locator('summary').click();
 await expect(correction.getByRole('link')).toHaveCount(2);
 await expect(correction.getByRole('link').first()).toHaveAttribute('href','https://www.bfi.org.uk/film/cefccdb2-b558-5623-9c17-72b4be7bd4c1/2001-a-space-odyssey');
 expect(errors).toEqual([]);
});
