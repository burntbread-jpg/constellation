/** Compare each independently opened tab: no earlier VISUAL exposure can
 * explain differences in STORY/MOOD/IDEA/DEEP/DISCOVERY in this check. */
import fs from 'node:fs';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const before=(await import(pathToFileURL(resolve(process.argv[2])))).default,after=(await import(pathToFileURL(resolve(process.argv[3]||'dist/server/index.js')))).default;
globalThis.fetch=async()=>Response.json({},{status:503});
const refs=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json'))),modes=['deep','story','mood','idea','visual','discovery'];let otherCount=0,changed=[],visualAdded=0,lost=[];
const guardFile='quality/reports/v130-i-holdout-factual-quarantine.json',guard=fs.existsSync(guardFile)?JSON.parse(fs.readFileSync(guardFile)):[];
for(const [i,w] of refs.entries())for(const m of modes){
 const req=()=>new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'x-taste-check':'1','content-type':'application/json','cf-connecting-ip':'ic-'+i},body:JSON.stringify({work:{...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},modePreview:'v130',mode:m==='discovery'?'deep':m,scope:m==='discovery'?'discovery':'featured'})});
 const [old,next]=await Promise.all([before,after].map(async e=>{const r=await e.fetch(req(),{});if(!r.ok)throw Error(r.status);return (await r.json()).items;}));
 if(m!=='visual'){otherCount++;if(JSON.stringify(old)!==JSON.stringify(next))changed.push({edition:tuple(w),mode:m});}
 else{
  const previous=next.slice(0,old.length);
  if(JSON.stringify(old)!==JSON.stringify(previous)){
   const baseKeys=new Set(old.map(tuple)),nowKeys=new Set(next.map(tuple)),removed=[...baseKeys].filter(k=>!nowKeys.has(k));
   const allowed=removed.length>0&&removed.every(k=>guard.some(g=>{const a=[g.source[2],g.source[1],g.source[0]].join('|'),b=[g.target[2],g.target[1],g.target[0]].join('|');return a===tuple(w)&&b===k||b===tuple(w)&&a===k}));
   lost.push({edition:tuple(w),old:old.map(x=>x.title),next:next.map(x=>x.title),removed,allowedQuarantine:allowed});
  }
  visualAdded+=next.length-old.length;
 }
}
console.log(JSON.stringify({schema:'visual-I-isolation/1',seeds:refs.length,otherInitialTabs:otherCount,otherChanges:changed,visualInitialTabs:refs.length,visualAdded,visualDisplacedOrChanged:lost,unexpectedVisualChanges:lost.filter(x=>!x.allowedQuarantine)},null,2));
if(changed.length||lost.some(x=>!x.allowedQuarantine))process.exitCode=1;
