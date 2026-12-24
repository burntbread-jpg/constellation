import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import worker from '../../dist/server/index.js';

const refs=JSON.parse(readFileSync(new URL('../../dist/client/work-reference.json',import.meta.url)));
const catalog=refs.filter(w=>!w.directOnly&&w.catalogStatus!=='quarantined').map(w=>({...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey}));
// The browser, tab buttons, first-deck shortcut, cache and ranker are real.
// Only unavailable external services (identity, provider metadata, analytics) are replaced.
test('VISUAL additions reach an exact search-only edition without filling unrelated modes',async({page})=>{
  const errors=[],events=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route(/^https:\/\//,r=>r.abort());
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url()),payload=req.postDataJSON();
    if(url.pathname==='/api/recommendations'){
      events.push(payload);
      const response=await worker.fetch(new Request('https://fixture.test'+url.pathname,{
        method:'POST',headers:{'content-type':'application/json','x-taste-check':'1'},body:JSON.stringify(payload)}),{});
      return route.fulfill({status:response.status,json:await response.json()});
    }
    if(url.pathname==='/api/search')
      return route.fulfill({json:{items:catalog.filter(w=>w.title===url.searchParams.get('q'))}});
    return route.fulfill({json:{items:[]}});
  });
  await page.goto('/?check=1&modePreview=130');
 const search=page.getByRole('combobox',{name:'작품 검색'}),panel=page.locator('#recommendations');
 await search.fill('에이리언: 어스');await page.getByRole('option').filter({hasText:'에이리언: 어스'}).filter({hasText:'2025'}).first().click();
 await page.locator('#modeTabs [data-mode="visual"]').click();await expect(panel).toHaveAttribute('aria-busy','false');
 const card=panel.locator('article[data-card-id]').filter({hasText:'블레이드 러너 2049'});await expect(card).toHaveCount(1);await expect(card).toContainText('LED');
 const citations=card.locator('[data-facet-sources]');await citations.locator('summary').click();
 await expect(citations.getByRole('link')).toHaveCount(2);
 for(const t of ['story','mood','idea','deep']){await page.locator('#modeTabs [data-mode="'+t+'"]').click();await expect(panel).toHaveAttribute('aria-busy','false');}
 await page.locator('#modeTabs [data-mode="visual"]').click();await expect(panel).toHaveAttribute('aria-busy','false');
 await expect(panel).toContainText('블레이드 러너 2049');
 expect(errors).toEqual([]);
});
