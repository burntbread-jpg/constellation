/** Actual locally rendered worker API journey, using the search result's exact
 * identity rather than a guessed catalog key. Freeze both versions atomically
 * before independent review, with version labels only in separate mapping. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const dir='quality/first-card-quality-AC/',sha=v=>createHash('sha256').update(v).digest('hex'),read=f=>JSON.parse(fs.readFileSync(f)),write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n'),plan=read(dir+'holdout-plan.json');
const args=process.argv.slice(2),[baselinePath,candidatePath='dist/server/index.js']=args;
if(fs.existsSync(dir+'holdout-freeze.json'))throw Error('Holdout already frozen; new panel required for any iteration');
if(sha(fs.readFileSync(baselinePath))!==plan.baselineServerSha||plan.plan.length!==60)throw Error('Baseline or plan drift');
const baseline=(await import(pathToFileURL(resolve(baselinePath)))).default,candidate=(await import(pathToFileURL(resolve(candidatePath)))).default;
const modes=['discovery','story','mood','idea','visual','deep'],refs=read('dist/client/work-reference.json'),cases=await catalogCases(refs);
if(cases.length!==556)throw Error('catalog size drift');
globalThis.fetch=async()=>Response.json({error:'offline provider fixture'},{status:503});let requestNo=0;
const call=async(worker,path,body)=>{const r=await worker.fetch(new Request('https://fixture.test'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','cf-connecting-ip':'AC-real-first-'+requestNo++,'x-taste-check':'1'},...(body?{body:JSON.stringify(body)}:{})}),{});if(!r.ok)throw Error('HTTP '+r.status+' '+path);return r.json();};
async function readFirst(worker,p){
 const ref=cases[p.seedIndex];if(tuple(ref)!==p.source)throw Error('Fixed edition drift '+p.id);
 const query=await call(worker,'/api/search?q='+encodeURIComponent(ref.title));
 const matches=(query.items||[]).filter(w=>tuple(w)===p.source&&w.creator===ref.creator),match=matches[0];
 const base={source:p.source,sourceId:match?.id||null,sourceCreator:ref.creator,mode:p.mode,slot:1};
 if(matches.length!==1||!match?.id||match.id==='catalog:undefined')return {...base,target:null,targetId:null,targetCreator:null,reason:null,citations:[],entry:'exact search result unavailable or ambiguous'};
 const shown=[],previousReasons=[];
 for(const mode of modes){
  const d=await call(worker,'/api/recommendations',{work:match,shown:shown.slice(-18),previousReasons,mode:mode==='discovery'?'deep':mode,scope:mode==='discovery'?'discovery':'featured'});
  for(const x of d.items||[]){shown.push(x.title);previousReasons.push([x.title,x.reasonToken||x.reason])}
  if(mode!==p.mode)continue;const x=d.items?.[0];
  return x?{...base,target:tuple(x),targetId:x.id,targetCreator:x.creator,reason:x.reason,citations:x.reasonEvidence?.citations||x.modeEvidence?.citations||[],entry:'actual exact local search'}:{...base,target:null,targetId:null,targetCreator:null,reason:null,citations:[],entry:'actual exact search; empty first slot'};
 }
 throw Error('mode not reached');
}
const panels=[[],[],[],[]],mapping=[],seen=new Set();
for(const [i,p] of plan.plan.entries()){
 const a=await readFirst(baseline,p),b=await readFirst(candidate,p);
 if(a.sourceId!==b.sourceId)throw Error('Search identity changed in first-card-only experiment');
 const group=i%4,ids={};
 for(const [variant,data] of [['baseline',a],['candidate',b]]){
  const id=sha(plan.seed+'|'+p.id+'|'+JSON.stringify(data)).slice(0,20);
  if(!seen.has(id)){panels[group].push({id,...data});seen.add(id)}ids[variant]=id;
 }
 mapping.push({planId:p.id,seedIndex:p.seedIndex,source:p.source,mode:p.mode,group:group+1,...ids,same:ids.baseline===ids.candidate});
}
for(let i=0;i<4;i++){const f='holdout-panel-'+(i+1)+'.json';panels[i].sort((a,b)=>sha(plan.seed+'|anonymous|'+a.id).localeCompare(sha(plan.seed+'|anonymous|'+b.id)));write(dir+f,panels[i]);}
write(dir+'holdout-mapping.json',mapping);
const files=['holdout-plan.json','holdout-mapping.json',...panels.map((_,i)=>'holdout-panel-'+(i+1)+'.json')],lock={schema:'AC-mixed-paired-blind/1',baselineSha:plan.baselineServerSha,candidateSha:sha(fs.readFileSync(candidatePath)),cases:60,bothDenominators:60,distinctDisplayedCards:seen.size,panelCounts:panels.map(p=>p.length),files:Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(dir+f))]))};
write(dir+'holdout-freeze.json',lock);
console.log(JSON.stringify({cases:lock.cases,panelCounts:lock.panelCounts,distinctDisplayedCards:lock.distinctDisplayedCards,serverSha:lock.candidateSha,panelHashes:Object.fromEntries(Object.entries(lock.files).filter(([f])=>f.startsWith('holdout-panel')))},null,2));
