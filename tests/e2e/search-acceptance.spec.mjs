import {expect, test} from '@playwright/test';

test('a summary-only TV provider cannot overwrite the reviewed Squid Game detail', async ({page})=>{
  await page.clock.install();
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='127.0.0.1')return route.abort();
    if(url.pathname==='/api/search')return route.fulfill({json:{
      sources:{TMDB:'ok'},items:[{id:'tmdb:tv:93405',title:'오징어 게임',mediaType:'TV',year:2021,
        creator:'TV 시리즈',description:'공급자 줄거리',source:'TMDB'}]
    }});
    if(url.pathname.startsWith('/api/'))return route.fulfill({status:503,json:{}});
    return route.continue();
  });
  await page.goto('/?check=1');
  await page.getByRole('combobox',{name:'작품 검색'}).fill('오징어 게임');
  await expect(page.locator('#sourceStatus')).toContainText('검색 완료');
  const rows=page.locator('#searchResults [data-result]');
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute('data-result','tmdb:tv:93405');
  await rows.click();
  const check=async()=>{
    await expect(page.locator('#workTitle')).toHaveText('오징어 게임');
    await expect(page.locator('#workYear')).toHaveText('2021');
    await expect(page.locator('#workCreator')).toHaveText('황동혁');
    if(await page.locator('#mobileWorkOverview #workQuote').count()&&!await page.locator('#workDetails').evaluate(el=>el.open))await page.locator('#workDetails summary').click();
    await expect(page.locator('#workQuote')).toBeVisible();
    await expect(page.locator('#workQuote')).toContainText('놀이터');
  };
  await check();
  await page.clock.fastForward(6000);
  await check();
});
