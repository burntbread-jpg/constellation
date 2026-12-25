import fs from 'node:fs';import path from 'node:path';import {createServer} from 'node:http';import {chromium} from '@playwright/test';import worker from '../dist/server/index.js';
const phase=process.argv[2];if(!['before','after'].includes(phase))throw Error('Pass before/after');
const out=path.resolve('../reason-first-U-shots');fs.mkdirSync(out,{recursive:true});
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
const lf={id:'tmdb:movie:448491',title:'리틀 포레스트',originalTitle:'리틀 포레스트',year:2018,mediaType:'FILM',creator:'임순례',description:'도시에서 지친 혜원이 고향으로 돌아와 친구들을 만나 농사를 짓고 제철 재료로 요리를 한다.',tags:['드라마'],posterUrl:'https://image.tmdb.org/t/p/w500/placeholder.jpg'};
const wall={...refs.find(x=>x.title==='월-E'&&x.year===2008),id:'catalog:film:월e:2008'};
const whiplash={...refs.find(x=>x.title==='위플래쉬'&&x.year===2014),id:'tmdb:movie:244786'};
const examples=[{name:'little-forest-story',work:lf,mode:'story'},{name:'little-forest-mood',work:lf,mode:'mood'},{name:'wall-e-visual',work:wall,mode:'visual'},{name:'whiplash-preview-visual',work:whiplash,mode:'visual',preview:true}];
const root=path.resolve('dist'),port=43271;
const server=createServer((req,res)=>{try{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));if(!file.startsWith(root+path.sep))throw Error('bad path');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:43271/')).ok)break}catch{}await delay(100)}
 browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const receipts=[];
 for(const {viewport,label} of [{label:'desktop',viewport:{width:1440,height:1000}},{label:'mobile',viewport:{width:390,height:844}}]){
  for(const example of examples){
   const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block',isMobile:label==='mobile',hasTouch:label==='mobile'});
   const page=await context.newPage();let deck,body,observedBody,call=0;
   await page.route(/^https:\/\//,r=>r.abort());
   await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/api/recommendations'){
     const observed=req.postDataJSON(); // Controlled comparison: same starting exploration history on both builds.
     const b={...observed,recent:[],shown:[],exposed:[],previousReasons:[]},r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':phase+'-'+label+'-'+example.name+'-'+call++},body:JSON.stringify(b)}),{});
     const json=await r.json();if(b.work.title===example.work.title&&b.mode===example.mode){deck=json;body=b;observedBody=observed;}
     return route.fulfill({status:r.status,json});
    }
    if(url.pathname==='/api/search')return route.fulfill({json:{items:[lf,wall,whiplash].filter(w=>w.title===url.searchParams.get('q')),sources:{}}});
    return route.fulfill({json:{items:[]}});
   });
   const url=new URLSearchParams({check:'1',work:example.work.id,title:example.work.title,media:example.work.mediaType,year:String(example.work.year),mode:example.mode});if(example.preview)url.set('modePreview','130');
   await page.goto('http://127.0.0.1:43271/?'+url);
   await page.waitForFunction(({title,mode})=>document.querySelector('#workTitle').textContent===title&&document.querySelector('#modeTabs [aria-selected=true]').dataset.mode===mode&&document.querySelector('#recommendations').getAttribute('aria-busy')==='false'&&!!document.querySelector('#recommendations .rec-card'),{title:example.work.title,mode:example.mode});
   await page.waitForTimeout(400);
   if(!deck)throw Error('No exact deck: '+example.name);
   const scroll=async locator=>{await locator.evaluate(el=>window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-document.querySelector('.topbar').getBoundingClientRect().height-8,behavior:'instant'}));await page.waitForTimeout(140)};
   const firstChecked=deck.items.findIndex(w=>w.reasonEvidence?.status==='source-checked'||w.modeEvidence?.citations?.length),card=page.locator('#recommendations .rec-card').nth(Math.max(0,firstChecked));
   const layout=await page.evaluate(({index,phase})=>{
     const c=[...document.querySelectorAll('#recommendations .rec-card')][index],section=document.querySelector('#workSection'),el=phase==='before'?(c.querySelector('.bridge-note')||c.querySelector('.reason')):c.querySelector('.reason');
     return {primaryReasonY:Math.round(el.getBoundingClientRect().top-section.getBoundingClientRect().top),cardTopY:Math.round(c.getBoundingClientRect().top-section.getBoundingClientRect().top),documentOverflow:document.documentElement.scrollWidth>innerWidth,viewport:[innerWidth,innerHeight]};
   },{index:Math.max(0,firstChecked),phase});
   await scroll(page.locator('#workSection'));
   await page.screenshot({path:path.join(out,phase+'-'+label+'-'+example.name+'.png'),animations:'disabled'});
   // Real viewport scrolls, never stitched tall screenshots or hidden sticky headers.
   await scroll(label==='mobile'?card:page.locator('#recommendations'));
   await page.screenshot({path:path.join(out,phase+'-'+label+'-'+example.name+'-cards.png'),animations:'disabled'});
   if(example.name==='little-forest-story'||example.name==='whiplash-preview-visual'){
    const d=card.locator('[data-reason-sources], [data-facet-sources]').first();
    if(await d.count()){await d.locator('summary').click();await scroll(d.locator('summary'));await page.screenshot({path:path.join(out,phase+'-'+label+'-'+example.name+'-proof.png'),animations:'disabled'});}
   }
   receipts.push({device:label,example:example.name,source:[example.work.id,example.work.title,example.work.year],mode:example.mode,preview:!!example.preview,body,observedBody,deck,layout,rendered:await page.locator('#recommendations .rec-card').allTextContents(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});
   await context.close();
  }
 }
 fs.writeFileSync(path.join(out,phase+'-receipts.json'),JSON.stringify(receipts,null,2));
 console.log(phase,receipts.map(r=>[r.device,r.example,r.deck.items.map(w=>w.title),r.overflow]));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
