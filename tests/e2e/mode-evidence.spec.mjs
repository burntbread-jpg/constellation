import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import worker from '../../dist/server/index.js';

const catalog=JSON.parse(readFileSync(new URL('../../dist/client/search-catalog.json',import.meta.url)));
// The browser, tab buttons, first-deck shortcut, cache and ranker are real.
// Only unavailable external services (identity, provider metadata, analytics) are replaced.
test('VISUAL shows concrete form for Whiplash and never passes a subject label off as camera evidence',async({page})=>{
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
  const search=page.getByRole('combobox',{name:'작품 검색'});
  await search.fill('위플래쉬');
  await page.getByRole('option').filter({hasText:'위플래쉬'}).filter({hasText:'2014'}).first().click();
  const tab=t=>page.locator('#modeTabs [data-mode="'+t+'"]');
  const cards=page.locator('#recommendations .rec-open h4'),panel=page.locator('#recommendations');
  for(const t of ['story','mood','idea','visual']){
    await tab(t).click();await expect(panel).toHaveAttribute('aria-busy','false');
    if(t==='visual')await expect(cards).toHaveCount(3);
  }
  expect((await cards.allTextContents()).sort()).toEqual(['레드라인','블랙 스완','버드맨'].sort());
  for(const clue of ['카메라','박자','복도'])await expect(panel).toContainText(clue);
  await search.fill('사랑의 기술');
  await page.getByRole('option').filter({hasText:'사랑의 기술'}).filter({hasText:'1956'}).first().click();
  await tab('visual').click();await expect(panel).toHaveAttribute('aria-busy','false');
  await expect(cards).toHaveCount(0);await expect(panel).toContainText('근거가 아직 부족');
  await search.fill('애프터썬');
  await page.getByRole('option').filter({hasText:'애프터썬'}).filter({hasText:'2022'}).first().click();
  await tab('story').click();await expect(panel).toHaveAttribute('aria-busy','false');
  const sources=panel.locator('[data-facet-sources]').first();
  await sources.locator('summary').click();await expect(sources.getByRole('link')).toHaveCount(2);
  await expect(sources.getByRole('link').first()).toContainText('애프터썬');
  expect(errors).toEqual([]);
});
