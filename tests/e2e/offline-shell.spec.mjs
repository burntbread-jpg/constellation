import {expect, test} from '@playwright/test';

test.use({serviceWorkers:'allow'});

async function loadShell(page) {
  await page.goto('/');
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>null));
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
}

test('offline navigation retains the privacy document instead of sending readers home', async ({page,context,browserName})=>{
  test.skip(browserName==='webkit','Playwright does not provide service-worker coverage on WebKit');
  await loadShell(page);
  await context.setOffline(true);
  // The privacy page must use the same versioned styles as the cached app shell.
  const paths=await page.locator('link[rel="stylesheet"]').evaluateAll(links=>
    links.map(link=>new URL(link.href)).filter(url=>['/styles.css','/archive.css'].includes(url.pathname))
      .map(url=>url.pathname+url.search));
  expect(paths).toHaveLength(2);
  const styles=Promise.all(paths.map(path=>page.waitForResponse(r=>new URL(r.url()).pathname+new URL(r.url()).search===path && r.fromServiceWorker())));
  await page.goto('/privacy.html');
  expect((await styles).every(response=>response.ok())).toBe(true);
  await expect(page).toHaveTitle('개인정보 안내 — 취향 성좌');
  await expect(page.getByRole('heading',{name:'내 권리'})).toBeVisible();
  await page.getByRole('link',{name:/취향 성좌로 돌아가기/}).click();
  await expect(page).toHaveTitle(/취향 성좌.*장르 밖으로/);
  expect((await page.goto('/not-a-real-page')).status()).toBe(503);
});

test('install clears only older Constellation shell caches and keeps unrelated caches', async ({page,browserName})=>{
  test.skip(browserName==='webkit','Playwright does not provide service-worker coverage on WebKit');
  await page.goto('/privacy.html');
  await page.evaluate(async()=>{
    await caches.open('unrelated-same-origin-cache');
    await caches.open('taste-constellation-shell-v1');
  });
  await loadShell(page);
  const names=await page.evaluate(()=>caches.keys());
  expect(names).toContain('unrelated-same-origin-cache');
  expect(names).not.toContain('taste-constellation-shell-v1');
});
