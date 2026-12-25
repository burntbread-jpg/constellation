import fs from 'node:fs';import path from 'node:path';import {chromium} from '@playwright/test';import {spawn} from 'node:child_process';
const phase=process.argv[2];if(!['baseline','candidate'].includes(phase))throw Error('phase');
const server=spawn(process.execPath,['scripts/serve-home-first-review.mjs','dist'],{stdio:['ignore','pipe','pipe']});
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const origin='http://127.0.0.1:43386';let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break}catch{}await wait(100);if(i===49)throw Error('gateway unavailable')}
 browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const rows=[];
 for(const seed of ['evangelion','parasite','her']){
  const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});const page=await context.newPage(),responses=[];
  await page.route(/^https:\/\//,r=>r.abort());page.on('response',async r=>{if(new URL(r.url()).pathname!=='/api/recommendations')return;try{responses.push({body:r.request().postDataJSON(),status:r.status(),json:await r.json()})}catch{}});
  await page.goto(origin);await page.locator('[data-work="'+seed+'"]').first().click();await page.locator('#recommendations[aria-busy=false]').waitFor();
  for(const mode of ['discovery','story','mood','idea','visual','deep']){
   const old=responses.length;await page.locator('#modeTabs [data-mode="'+mode+'"]').click();await page.locator('#recommendations[aria-busy=false]').waitFor();
   for(let j=0;j<50;j++){const x=responses.at(-1);if(x&&responses.length>old&&x.body.work.id===seed&&x.body.scope===(mode==='discovery'?'discovery':'featured')&&x.body.mode===(mode==='discovery'?'deep':mode))break;await wait(100)}
   const x=responses.filter(x=>x.body.work.id===seed&&x.body.scope===(mode==='discovery'?'discovery':'featured')&&x.body.mode===(mode==='discovery'?'deep':mode)).at(-1);if(!x||x.status!==200)throw Error(seed+' '+mode+' status '+x?.status);
   const shown=await page.locator('#recommendations .rec-card h4').allTextContents(),expected=x.json.items.map(w=>w.title);
   if(JSON.stringify(shown)!==JSON.stringify(expected))throw Error('DOM/API mismatch '+seed+mode+' '+JSON.stringify({shown,expected}));
   rows.push({seed,mode,request:x.body,response:x.json,titles:shown,first:{reason:await page.locator('#recommendations .rec-card .reason').first().textContent(),status:await page.locator('#recommendations .rec-card .match-score').first().textContent()}});
  }
  await context.close();
 }
 fs.writeFileSync('quality/home-first-V/'+phase+'-sequential.json',JSON.stringify(rows,null,2)+'\n');console.log(rows.map(r=>[r.seed,r.mode,r.titles,r.first.status]));
}finally{await browser?.close();server.kill();}
