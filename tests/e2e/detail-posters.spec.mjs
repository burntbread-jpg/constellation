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
