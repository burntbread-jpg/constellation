import {test,expect} from '@playwright/test';import fs from 'node:fs';import worker from '../../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),tuple=w=>[w.mediaType,w.year,w.title].join('|'),q=JSON.parse(fs.readFileSync('quality/visual-replacement-l/queue.json')).flatMap(x=>x.rows);
const path='quality/visual-replacement-l/final-replay.json',actual=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):null;
async function setup(page,edition){
 const work=refs.find(w=>tuple(w)===edition);expect(work).toBeTruthy();
 await page.route(/^https:\/\//,r=>r.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),payload=req.postDataJSON();
  if(url.pathname==='/api/recommendations'){
   const r=await worker.fetch(new Request('https://fixture.test'+url.pathname,{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'fixture-l-ui'},body:JSON.stringify(payload)}),{});return route.fulfill({status:r.status,json:await r.json()});
  }
  if(url.pathname==='/api/search')return route.fulfill({json:{items:refs.filter(w=>w.title===url.searchParams.get('q')&&w.creator).map(w=>({...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey}))}});
  return route.fulfill({json:{items:[]}});
 });
 await page.goto('/?check=1&modePreview=130');
 await page.getByRole('combobox',{name:'작품 검색'}).fill(work.title);
 const option=page.getByRole('option').filter({hasText:work.title}).filter({hasText:String(work.year)}).filter({hasText:work.mediaType});
 await option.first().click();
 const panel=page.locator('#recommendations');
 for(const t of ['deep','story','mood','idea','visual']){await page.locator('#modeTabs [data-mode="'+t+'"]').click();await expect(panel).toHaveAttribute('aria-busy','false');}
 return panel;
}
test('L checked visual replacement actually reaches the ordinary preview search, tabs, evidence foldout and refresh',async({page})=>{
 test.skip(!actual,'Final L manifest is not yet available');
 const chosen=actual.slots.find(x=>x.row===169&&x.state==='replaced')||actual.slots.find(x=>x.state==='replaced'&&x.source.startsWith('FILM|')&&x.sourceId!=='catalog:undefined');
 expect(chosen).toBeTruthy();const panel=await setup(page,chosen.source),title=chosen.target.split('|').slice(2).join('|');
 const card=panel.locator('article[data-card-id]').filter({hasText:title});await expect(card).toHaveCount(1);
 await expect(card).toContainText('시각 기법 대조');await card.locator('[data-facet-sources] summary').click();
 await expect(card.locator('[data-facet-sources]').getByRole('link')).toHaveCount(2);
 await expect(card.locator('[data-facet-sources]')).toContainText(chosen.source.split('|').slice(2).join('|'));
 expect(new URL(page.url()).searchParams.get('modePreview')).toBe('130');
 await page.reload();await expect(page.locator('#workTitle')).toHaveText(chosen.source.split('|').slice(2).join('|'));await expect(panel).toHaveAttribute('aria-busy','false');await expect(page.getByRole('tab',{name:'VISUAL'})).toHaveAttribute('aria-selected','true');
 expect(new URL(page.url()).searchParams.get('modePreview')).toBe('130');
});
test('L independently established nonvisual prose comparison no longer appears in the preview and has no automatic filler',async({page})=>{
 test.skip(!actual,'Final L manifest is not yet available');
 const chosen=actual.slots.find(x=>x.state==='held'&&x.source==='BOOK|1953|유년기의 끝')||actual.slots.find(x=>x.state==='held'&&x.source.startsWith('BOOK|')&&x.sourceId!=='catalog:undefined');
 expect(chosen).toBeTruthy();const panel=await setup(page,chosen.source),target=chosen.oldTarget.split('|').slice(2).join('|');
 await expect(panel.locator('article[data-card-id]').filter({hasText:target})).toHaveCount(0);
 const total=actual.seedStates[chosen.seedIndex].lens.visual.count;await expect(panel.locator('article[data-card-id]')).toHaveCount(total);
});
