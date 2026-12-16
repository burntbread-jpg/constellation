import {expect, test} from '@playwright/test';

// This is the Korean edition (Sigongsa, ISBN 9788952777645) of Clarke's 1953 novel.
// https://play.google.com/store/books/details?id=uQKKDwAAQBAJ&hl=ko
// Decoded Google Books JPEG: 128×190 (14,645 B) → 800×1191 (127,957 B).
const original='https://books.google.com/books/content?id=uQKKDwAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api';
const high=original.replace('zoom=1','zoom=4');

for (const failure of [null,'network','placeholder']) {
  const failed=Boolean(failure);
  test('Childhood’s End: '+(failed?'recover original on '+failure:'show same-edition full cover only on selection'),async({page})=>{
    const requested=[];
    await page.route('**/api/**',route=>route.fulfill({json:{items:[]}}));
    await page.route(/^https:\/\//,route=>{
      const url=route.request().url();
      requested.push(url);
      if(failure==='network'&&url===high)return route.abort();
      if(failure==='placeholder'&&url===high)return route.fulfill({
        contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
      });
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1191"/>'});
    });
    await page.goto('/');
    const search=page.locator('#searchInput');
    await search.fill('유년기의 끝');
    const row=page.locator('#searchResults button').filter({hasText:'유년기의 끝'}).first();
    await expect(row).toBeVisible();
    expect(requested).not.toContain(high);
    await row.click();
    await expect.poll(()=>requested.includes(high)).toBe(true);
    const src=failed?original:high;
    await expect(page.locator('#detailPoster')).toHaveAttribute('src',src);
    await expect(page.locator('#detailPoster')).toBeVisible();
    await expect.poll(()=>page.locator('#workPoster').evaluate(el=>el.style.backgroundImage)).toContain(src);
  });
}

test('1984 uses the verified original novel cover even if the larger image fails',async({page})=>{
  const low='https://covers.openlibrary.org/b/id/15255303-M.jpg';
  const high=low.replace('-M.jpg','.jpg');
  const artwork=[];
  await page.route('**/api/**',route=>route.fulfill({json:{items:[]}}));
  await page.route(/^https:\/\//,route=>{
    artwork.push(route.request().url());
    if(route.request().url()===high)return route.abort();
    return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="511"/>'});
  });
  await page.goto('/');
  await page.locator('#searchInput').fill('1984');
  const row=page.locator('#searchResults button').filter({hasText:'조지 오웰'}).first();
  await expect(row).toBeVisible();
  expect(artwork).not.toContain(high);
  await row.click();
  await expect(page.locator('#workTitle')).toHaveText('1984');
  await expect(page.locator('#workYear')).toHaveText('1949');
  await expect.poll(()=>artwork.includes(high)).toBe(true);
  await expect(page.locator('#detailPoster')).toHaveAttribute('src',low);
  expect(artwork.some(url=>/10502178|077_1984/.test(url))).toBe(false);
});
