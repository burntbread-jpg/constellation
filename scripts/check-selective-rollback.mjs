// Initial tabs on identical input; association with earlier DEEP exposure is tested separately by the 556 sequential journeys.
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const before=(await import(pathToFileURL(path.resolve(process.argv[2])))).default,after=(await import(pathToFileURL(path.resolve(process.argv[3]||'dist/server/index.js')))).default;
const refs=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json')));globalThis.fetch=async()=>Response.json({},{status:503});
const modes=['story','mood','idea','visual','discovery'];let changed=0,identityOnly=0,rankingChanged=0,unexplained=0;const changes=[];
for(const [i,w] of refs.entries())for(const m of modes){
 const req=()=>new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'x-taste-check':'1','content-type':'application/json','cf-connecting-ip':'s'+i},body:JSON.stringify({work:{...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},modePreview:'v130',mode:m==='discovery'?'deep':m,scope:m==='discovery'?'discovery':'featured'})});
 const results=await Promise.all([before,after].map(async engine=>{const r=await engine.fetch(req(),{});if(!r.ok)throw Error(r.status);return (await r.json()).items;}));
 if(JSON.stringify(results[0])!==JSON.stringify(results[1])){
 const patched=results[0].map(t=>t.mediaType==='MANGA'&&t.year===1994&&t.title==='몬스터'&&[t.id,t.providerId].includes('anilist:139395')?{...t,id:'anilist:30001',providerId:'anilist:30001'}:t);
 if(JSON.stringify(patched)===JSON.stringify(results[1]))identityOnly++;else{
 changed++;const key=t=>[t.mediaType,t.year,t.title].join('|'),old=results[0].map(key),next=results[1].map(key);
 const listChanged=JSON.stringify(old)!==JSON.stringify(next);rankingChanged+=Number(listChanged);
 const touched=new Set(['BOOK|1874|The Two Shipmates','TV|2001|HERO (드라마)','MANGA|2001|강철의 연금술사','MANGA|2026|블루 자이언트 모멘텀','FILM|2017|코코','TV|2017|작은 아씨들','FILM|2022|에브리씽 에브리웨어 올 앳 원스','FILM|2013|어바웃 타임','FILM|2014|위플래쉬','FILM|2014|버드맨','FILM|2010|블랙 스완','ANIME|2009|레드라인']);
 const explained=[tuple(w),...old,...next].some(k=>touched.has(k));if(!explained)unexplained++;
 changes.push({edition:tuple(w),mode:m,listChanged,directlyTouchesCorrection:explained,old,next});}
 }
}
console.log(JSON.stringify({schema:'v130-h-scoped-regression/1',seeds:refs.length,initialTabs:modes.length*refs.length,identityOnly,otherChanged:changed,rankOrCompositionChanged:rankingChanged,unexplained,changes},null,2));if(unexplained)process.exitCode=1;
