import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const origin = 'https://constellation-swart.vercel.app';
const output = process.env.POSTER_AUDIT_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'poster-audit-'));
await fs.mkdir(output, {recursive:true});
const core = JSON.parse(await fs.readFile('quality/catalog-review-100.json','utf8'));
const extras = JSON.parse(await fs.readFile('src/server/work-evidence.json','utf8')).filter(w =>
  w.searchable && !core.some(c => c.title === w.title && c.mediaType === w.mediaType && c.year === w.year));
const works = [...core,...extras];
const labels = {BOOK:'책',ANIME:'애니',FILM:'영화',MANGA:'만화'};
const browser = await chromium.launch({channel:process.env.POSTER_BROWSER_CHANNEL || undefined});
const rows = [];
const selected = works.map((work,index) => ({work,index})).filter(({index}) =>
  !process.env.POSTER_INDICES || process.env.POSTER_INDICES.split(',').includes(String(index)));
async function auditPage() {
  const page = await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  try {
    await page.goto(origin,{waitUntil:'domcontentloaded'});
    while (selected.length) {
      const {work,index} = selected.shift();
      const row = {index,title:work.title,mediaType:work.mediaType,year:work.year};
      try {
        const query = work.title + ' (' + labels[work.mediaType] + ')';
        await page.locator('#searchInput').fill(query);
        const option = page.getByRole('option').filter({hasText:work.title}).filter({hasText:work.mediaType + ' · ' + work.year});
        await option.first().click();
        await page.waitForFunction(w => document.querySelector('#workTitle').textContent === w.title &&
          document.querySelector('#workYear').textContent == w.year &&
          document.querySelector('#workType').textContent === w.mediaType, work);
        await page.evaluate(async () => { await artworkCache.get(current); });
        const poster = page.locator('#workPoster');
        await poster.scrollIntoViewIfNeeded();
        const image = await page.evaluate(async () => {
          const hero = document.querySelector('#workPoster');
          const detail = document.querySelector('#detailPoster');
          const background = getComputedStyle(hero).backgroundImage;
          const url = background.match(/url\("([^"]+)"\)/)?.[1];
          if (!url) throw Error('Missing poster background');
          const probe = new Image();
          probe.src = url;
          await Promise.all([probe.decode(),detail.decode()]);
          return {url,width:probe.naturalWidth,height:probe.naturalHeight,
            visible:hero.checkVisibility() && hero.getBoundingClientRect().width > 0 && detail.currentSrc === probe.src};
        });
        Object.assign(row,image);
        if (!image.visible || image.width < 45 || image.height < 60) throw Error('Poster hidden or too small');
        await poster.screenshot({path:path.join(output,index+'.png'),timeout:8000});
        row.ok = true;
      } catch (e) {
        row.error = e.message.split('\n')[0];
        row.url ||= await page.locator('#detailPoster').getAttribute('src',{timeout:1000}).catch(()=>null);
      }
      rows.push(row);
      console.log(index, row.ok ? 'OK' : row.error, work.title);
    }
  } finally { await page.close(); }
}
try { await Promise.all([auditPage(),auditPage(),auditPage()]); }
finally { await browser.close(); await fs.writeFile(path.join(output,'results.json'),JSON.stringify(rows.sort((a,b)=>a.index-b.index),null,2)); }
console.log('Output',output,'Passed',rows.filter(x=>x.ok).length,'/',rows.length);
if (rows.some(row=>!row.ok) || !rows.length) process.exitCode=1;
