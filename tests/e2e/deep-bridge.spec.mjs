import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import worker from '../../dist/server/index.js';

const refs=JSON.parse(readFileSync(new URL('../../dist/client/work-reference.json',import.meta.url)));
const catalog=refs.filter(w=>!w.directOnly&&w.catalogStatus!=='quarantined').map(w=>({...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey}));
// The browser, tab buttons, first-deck shortcut, cache and ranker are real.
// Only unavailable external services (identity, provider metadata, analytics) are replaced.
test('DEEP leads with a sourced comparison, opens both edition details, abstains without an actual bridge',async({page})=>{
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
  const pick=async(title,year)=>{await search.fill(title);await page.getByRole('option').filter({hasText:title}).filter({hasText:String(year)}).first().click();
   await page.locator('#modeTabs [data-mode="deep"]').click();await expect(panel).toHaveAttribute('aria-busy','false');};
  await pick('메멘토',2000);
  const c=panel.locator('article[data-card-id]').first();await expect(c.locator('.match-score')).toHaveText('판본 대조');await expect(c.locator('.reason')).not.toBeEmpty();
  await expect(c.locator('.bridge-note')).toHaveCount(0);const d=c.locator('[data-facet-sources]');await d.locator('summary').click();
  await expect(d.locator('.rec-fact')).toHaveCount(2);await expect(d.locator('.rec-fact').first()).toContainText('메멘토');expect(await d.getByRole('link').count()).toBeGreaterThanOrEqual(2);
  const urls=await d.getByRole('link').evaluateAll(xs=>xs.map(a=>a.href));expect(urls.every(u=>u.startsWith('https://'))).toBe(true);
  await page.locator('#modeTabs [data-mode="story"]').click();await expect(panel).toHaveAttribute('aria-busy','false');
  await page.locator('#modeTabs [data-mode="deep"]').click();await expect(c.locator('.match-score')).toHaveText('판본 대조');
  await pick('블레이드 러너',1982);await expect(panel).toContainText('플루토');
  const mangaUrl=await page.evaluate(()=>metadataCandidateUrl({source:'AniList',externalId:'65243',mediaType:'MANGA'}));expect(mangaUrl).toBe('https://anilist.co/manga/65243');
  await pick('초록을 지닌 채 우리는',2025);await expect(panel).toContainText('Her');
  await pick('내 인생의 화양연화',2025);await expect(panel.locator('article[data-card-id]')).toHaveCount(0);await expect(panel).toContainText('근거');
  expect(errors).toEqual([]);
});
