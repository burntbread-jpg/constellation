import {test,expect} from '@playwright/test';import worker from '../../dist/server/index.js';import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
const samples=JSON.parse(fs.readFileSync('quality/home-first-V/candidate-sequential.json')).filter(x=>x.mode==='visual');
for(const sample of samples)test('home entry '+sample.seed+' puts a checked concrete VISUAL comparison first and can open it',async({page},info)=>{
 let n=0;const calls=[],errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url());if(url.pathname==='/api/recommendations'){
  const b=req.postDataJSON(),r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'home-v-ui-'+info.project.name+'-'+sample.seed+'-'+n++},body:JSON.stringify(b)}),{});const data=await r.json();calls.push({b,data});return route.fulfill({status:r.status,json:data});
 }return route.fulfill({json:{items:[]}})});
 await page.goto('/?check=1');await page.locator('[data-work="'+sample.seed+'"]').first().click();await expect(page.locator('#workTitle')).toHaveText(sample.request.work.title);await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
 await page.locator('#modeTabs [data-mode="visual"]').click();await expect(page.locator('#recommendations')).toHaveAttribute('aria-busy','false');
 const first=page.locator('#recommendations .rec-card').first();await expect(first.locator('h4')).toHaveText(sample.titles[0]);const response=calls.filter(x=>x.b.work.id===sample.seed&&x.b.mode==='visual').at(-1)?.data;expect(response.items[0].reasonEvidence.status).toBe('source-checked');expect(response.items[0].mediaType).not.toBe('BOOK');await expect(first.locator('.reason')).toHaveText(response.items[0].reason);await expect(first.locator('.match-score')).toHaveText('양쪽 근거 확인');
 const detail=first.locator('[data-reason-sources]');await expect(detail.locator('.rec-detail-body')).toBeHidden();await detail.locator('summary').focus();await detail.locator('summary').press('Enter');await expect(detail.locator('.rec-detail-body')).toBeVisible();expect(await detail.locator('a').evaluateAll(els=>els.map(a=>a.getAttribute('href')))).toEqual([...new Set(response.items[0].reasonEvidence.citations.map(c=>c.source))]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();const axe=await new AxeBuilder({page}).include('#workSection').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();expect(axe.violations.filter(v=>['serious','critical'].includes(v.impact))).toEqual([]);
 await first.locator('.rec-open').click();await expect(page.locator('#workTitle')).toHaveText(response.items[0].title);expect(new URL(page.url()).searchParams.has('modePreview')).toBe(false);expect(errors).toEqual([]);
});
