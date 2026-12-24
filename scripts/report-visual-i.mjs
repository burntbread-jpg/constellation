import fs from 'node:fs';import {createHash} from 'node:crypto';import {visualPairLedger} from './visual-pair-ledger.mjs';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const read=f=>JSON.parse(fs.readFileSync(f)),r='quality/reports/',dir='quality/visual-batches/',cohort=read(dir+'cohort-40.json'),scope=new Set(cohort.map(x=>x.edition));
const old=read(r+'v130-h-selective-journeys.json'),next=read(r+'v130-i-final-journeys.json');
const bm=read(r+'v130-i-baseline-matrix.json'),cm=read(r+'v130-i-final-matrix.json'),map=new Map(cm.map(w=>[tuple(w),w]));
const oldMap=new Map(bm.map(w=>[tuple(w),w]));
const rows=cohort.map(({edition})=>{
 const base=oldMap.get(edition),now=map.get(edition);if(!base||!now)throw Error('Missing fixed cohort '+edition);
 return {edition,visualBefore:base.tabCounts.visual,visualAfter:now.tabCounts.visual,uniqueBefore:base.canonicalUnique,uniqueAfter:now.canonicalUnique};
});
const counts={};for(const [k,stat] of Object.entries(old.perMode))counts[k]={base:{cards:stat.eligibleCards,zero:stat.zero,full:stat.three},after:{cards:next.perMode[k].eligibleCards,zero:next.perMode[k].zero,full:next.perMode[k].three}};
if(bm.length!==cm.length||bm.some((w,i)=>tuple(w)!==tuple(cm[i])||w.id!==cm[i].id))throw Error('Full catalog replay changed edition identity/order');
const lost=bm.filter((w,i)=>w.tabCounts.visual>0&&cm[i].tabCounts.visual===0).map(tuple);
const cases=await catalogCases(read('dist/client/work-reference.json'));const blocked=read('src/server/catalog-exclusions.json').map(x=>x.id),ledger=await visualPairLedger(cases,blocked);
const plans=read(r+'v130-i-fixed-plan.json'),panels={};
for(const group of ['target','heldout']){
 const a=read(r+'v130-i-baseline-'+group+'.json'),b=read(r+'v130-i-candidate-'+group+'.json');if(a.length!==b.length||a.some((x,i)=>x.id!==b[i].id))throw Error('panel changed '+group);panels[group]={fixed:a.length,beforeShown:a.filter(x=>x.target).length,afterShown:b.filter(x=>x.target).length,identicalRows:a.filter((x,i)=>JSON.stringify(x)===JSON.stringify(b[i])).length};
}
const ratings={};
for(const f of fs.readdirSync(r).filter(x=>/^v130-i-.*ratings\.json$/.test(x))){
 const raw=read(r+f),a=Array.isArray(raw)?raw:raw.results||raw.ratings||[],c={pass:0,partial:0,fail:0};for(const x of a)c[x.grade]=(c[x.grade]||0)+1;ratings[f]=c;
}
const out={schema:'visual-I-final-evidence/1',base:'f78755c64f8499641791b6139bfd8039f39af004',semantics:'preview only; no login, external APIs or physical phone tested',cohort:{fixed:40,beforeServed:rows.filter(w=>w.visualBefore).length,afterServed:rows.filter(w=>w.visualAfter).length,fixedSlots:120,beforeSlots:rows.reduce((n,w)=>n+w.visualBefore,0),afterSlots:rows.reduce((n,w)=>n+w.visualAfter,0),remaining:rows.filter(w=>!w.visualAfter).map(w=>w.edition),rows},catalog:{seeds:556,eligibleCardsBefore:old.slots,eligibleCardsAfter:next.slots,uniqueBefore:old.averageUnique,uniqueAfter:next.averageUnique,discoveryNoNewBefore:old.discoveryNoNew,discoveryNoNewAfter:next.discoveryNoNew,duplicateBefore:old.repeat,duplicateAfter:next.repeat,identicalReasonBefore:old.lastReasonIdentical,identicalReasonAfter:next.lastReasonIdentical,perMode:counts,visualLost:lost,newVisualStarts:bm.filter((w,i)=>!w.tabCounts.visual&&cm[i].tabCounts.visual).map(tuple)},ledger:{input:ledger.pairs.length+ledger.holds.length,admitted:ledger.pairs.length,holds:ledger.holds},fixedPanels:panels,ratings,workerSha256:createHash('sha256').update(fs.readFileSync('dist/server/index.js')).digest('hex')};
fs.writeFileSync(r+'v130-i-final-comparison.json',JSON.stringify(out,null,2)+'\n');
console.log(out.cohort.afterServed,JSON.stringify({remaining:out.cohort.remaining,counts:out.catalog.perMode.visual,admitted:out.ledger.admitted}));
