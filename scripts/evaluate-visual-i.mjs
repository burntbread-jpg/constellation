/** Baseline/final pair; ties, blanks and exact-catalog identity are preserved
 * for all fixed 40×3 places. No reaction from the independent reviewer is
 * used to generate the panel. Also capture independent of this development
 * cohort a deterministic, medium-stratified 40×1 seed panel. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const args=process.argv.slice(2),opt=(k,d)=>args.find(x=>x.startsWith('--'+k+'='))?.slice(k.length+3)||d;
const workerPath=resolve(opt('worker','dist/server/index.js')), arm=opt('arm','candidate');
const worker=(await import(pathToFileURL(workerPath))).default;
const refs=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json')));
const modes=['deep','story','mood','idea','visual','discovery'],cohort=JSON.parse(fs.readFileSync('quality/visual-batches/cohort-40.json'));
const key=w=>[w.mediaType,String(w.year),w.title].join('|'),sha=s=>createHash('sha256').update(s).digest('hex');
const focus=new Set(cohort.map(x=>x.edition));const fixed=cohort.map((x,i)=>({key:x.edition,slot:[0,1,2],group:'target',i}));
// The original independent choice was hashed before integration. Keep this
// artifact with the patch so runners do not need the unrelated H worktree.
const planPath='quality/reports/v130-i-fixed-plan.json',planText=fs.readFileSync(planPath,'utf8'),plan=JSON.parse(planText);
if(plan.filter(x=>x.group==='target').length!==40||JSON.stringify(plan.filter(x=>x.group==='target'))!==JSON.stringify(fixed)||plan.filter(x=>x.group==='heldout').length!==39||plan.some(x=>!refs.some(w=>key(w)===x.key)))throw Error('Fixed plan mismatch');
globalThis.fetch=async()=>Response.json({},{status:503});
const panels={target:[],heldout:[]},seenRows=[];
for(const p of plan){const w=refs.find(w=>key(w)===p.key),shown=[],previousReasons=[];let visual=[],trace=[];
 for(const m of modes){const res=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'i'+p.group+p.i},body:JSON.stringify({work:{...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},modePreview:'v130',scope:m==='discovery'?'discovery':'featured',mode:m==='discovery'?'deep':m,shown:shown.slice(-18),previousReasons})}),{});if(!res.ok)throw Error(p.key+' '+res.status);
 const {items}=await res.json();trace.push({mode:m,items:items.map(x=>[x.mediaType,x.year,x.title,x.reason])});if(m==='visual')visual=items;
 for(const x of items){shown.push(x.title);previousReasons.push([x.title,x.reason]);}
 }
 const seed=[w.title,w.year,w.mediaType];for(const slot of p.slot){const x=visual[slot];
 panels[p.group].push({id:sha(p.key+'/'+slot).slice(0,12),mode:'visual',slot:slot+1,source:seed,target:x?[x.title,x.year,x.mediaType]:null,reason:x?.reason||null,urls:[...new Set(x?.modeEvidence?.citations?.map(c=>c.source)||[])]});}
 seenRows.push({edition:p.key,group:p.group,visualCount:visual.length,trace});
}
for(const [g,rows] of Object.entries(panels)){fs.writeFileSync('quality/reports/v130-i-'+arm+'-'+g+'.json',JSON.stringify(rows,null,2)+'\n');}
fs.writeFileSync('quality/reports/v130-i-'+arm+'-receipts.json',JSON.stringify({workerSha256:sha(fs.readFileSync(workerPath)),planSha256:sha(planText),rows:seenRows},null,2)+'\n');
console.log(Object.fromEntries(Object.entries(panels).map(([k,v])=>[k,{fixed:v.length,shown:v.filter(x=>x.target).length}])));
