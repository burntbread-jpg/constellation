import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import worker from '../../dist/server/index.js';

const catalog=JSON.parse(readFileSync(new URL('../../dist/client/search-catalog.json',import.meta.url)));
// The browser, tab buttons, first-deck shortcut, cache and ranker are real.
// Only unavailable external services (identity, provider metadata, analytics) are replaced.
test('guest six-tab journey selects novel works and preserves the visible deck on a revisit',async({page})=>{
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
  await page.goto('/?check=1');
  await page.getByRole('combobox',{name:'작품 검색'}).fill('인터스텔라');
  await page.getByRole('option').filter({hasText:'인터스텔라'}).filter({hasText:'2014'}).first().click();
  await expect(page.locator('#workTitle')).toHaveText('인터스텔라');
  const seen=new Set(),first={},cards=page.locator('#recommendations .rec-open h4');
  for(const tab of ['DEEP CUT','STORY','MOOD','IDEA','VISUAL','DISCOVERY']){
    await page.locator('#modeTabs [data-mode="'+(tab==='DEEP CUT'?'deep':tab.toLowerCase())+'"]').click();
    await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
    await expect(cards).toHaveCount(3);
    const deck=await cards.allTextContents();
    if(tab==='DISCOVERY')expect(deck.some(t=>!seen.has(t))).toBe(true);
    deck.forEach(t=>seen.add(t));first[tab]=deck;
  }
  expect(seen.size).toBeGreaterThanOrEqual(16);
  const previous=events.length;
  await page.getByRole('tab',{name:'STORY',exact:true}).click();
  await expect(cards).toHaveText(first.STORY);
  expect(events.length).toBe(previous);
  expect(events.at(-1).previousReasons.length).toBeGreaterThanOrEqual(12);
  expect(errors).toEqual([]);
});
