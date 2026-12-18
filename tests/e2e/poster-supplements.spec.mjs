import {expect,test} from '@playwright/test';

const cases=[
  {title:'1984',base:'https://covers.openlibrary.org/b/id/10502178-L.jpg',target:'https://image.yes24.com/goods/372300/XL'},
  {title:'유리가면',base:'https://image.tmdb.org/t/p/original/rTel6bl56y8aJ48Hg7V4nihn2fA.jpg',target:'https://image.tmdb.org/t/p/original/rTel6bl56y8aJ48Hg7V4nihn2fA.jpg',work:{id:'tmdb:tv:84196',title:'유리가면',year:1997,mediaType:'TV',creator:'今井和久·西前俊典'}},
  {title:'피아니스트',target:'https://jimff.org/db/9904_db/FILM_PHOTO//mm_348319e202464c.jpg',work:{id:'tmdb:movie:814681',title:'피아니스트',year:2021,mediaType:'FILM',creator:'조은선'}}
];
for(const {title,base,target,work} of cases) test('verified poster displays for '+title,async({page})=>{
  await page.route('**/api/**',route=>route.fulfill({json:{items:route.request().url().includes('/api/search')&&work?[work]:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="780" height="1200"/>'}));
  await page.goto('/');
  await page.locator('#searchInput').fill(title);
  const rows=page.locator('#searchResults button').filter({hasText:title});
  const row=work?rows.filter({hasText:String(work.year)}).first():rows.first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator('#detailPoster')).toHaveAttribute('src',target);
  await expect(page.locator('#detailPoster')).toBeVisible();
  await expect.poll(()=>page.locator('#workPoster').evaluate(el=>el.style.backgroundImage)).toContain(target);
});
