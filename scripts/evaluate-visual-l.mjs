/** Reproduce the six-tab journeys through actual local API, same 556 seeds as K.
 * Each old L slot is accounted once, including abstained and unresolved slots.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const d='quality/visual-replacement-l/',base=JSON.parse(fs.readFileSync('quality/visual-replacement-k/final-replay.json')),queue=JSON.parse(fs.readFileSync(d+'queue.json')).flatMap(x=>x.rows);
const worker=(await import(pathToFileURL(resolve(process.argv[2]||'dist/server/index.js')))).default;
const output=process.argv[3];if(!output)throw Error('Require output path');
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs);
const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/work-reference.js','utf8')+'\nexport {cardTitleKey}').toString('base64')),canonical=cardTitleKey(refs.filter(w=>!w.searchOnly));
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
globalThis.fetch=async()=>Response.json({},{status:503});
const modes=['deep','story','mood','idea','visual','discovery'];
const out={schema:'constellation-visual-L-replay/1',workerSha256:createHash('sha256').update(fs.readFileSync(resolve(process.argv[2]||'dist/server/index.js'))).digest('hex'),seeds:cases.length,decks:0,tabs:{},visual:[],slots:[],seedStates:[],otherTabsDelta:[],uniqueTotal:0,discoveryNoNew:0,repeatSameReason:0};
if(cases.length!==556||queue.length!==68)throw Error('Frozen replay denominator changed');
for(const [i,w] of cases.entries()){
 const work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},shown=[],previousReasons=[],seen=new Set(),seenReason=new Map(),lens={};
 for(const tab of modes){
  const discovery=tab==='discovery',r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'fixture-'+i,'x-taste-check':'1'},body:JSON.stringify({modePreview:'v130',work,shown:shown.slice(-18),previousReasons,mode:discovery?'deep':tab,scope:discovery?'discovery':'featured'})}),{});
  if(!r.ok)throw Error(tuple(w)+'/'+tab+' '+r.status);const data=await r.json(),items=data.items;out.decks++;let fresh=0;
  for(const [rank,x] of items.entries()){
   const k=canonical(x.title);if(!seen.has(k))fresh++;seen.add(k);shown.push(x.title);previousReasons.push([x.title,x.reason]);
   if(seenReason.get(k)===x.reason)out.repeatSameReason++;seenReason.set(k,x.reason);
   if(tab==='visual'){
    const citations=x.modeEvidence?.citations||[],target=tuple(x);
    out.visual.push({seedIndex:i,rank:rank+1,source:tuple(w),sourceId:work.id,target,targetId:x.id,reason:x.reason,replacementK:x.modeEvidence?.replacementK||null,replacementL:x.modeEvidence?.replacementL||null,legacyAuditK:x.modeEvidence?.legacyAuditK||null,legacyAuditL:x.modeEvidence?.legacyAuditL||null,legacyAudit:x.modeEvidence?.legacyAudit||null,legacyFactCorrections:x.modeEvidence?.legacyFactCorrections||[],citations,bilateral:[tuple(w),target].every(y=>citations.some(c=>c.edition===y&&c.facet==='form'&&/^https:\/\//.test(c.source||''))),nonAuditDigest:digest({...x,modeEvidence:x.modeEvidence?Object.fromEntries(Object.entries(x.modeEvidence).filter(([k])=>!['citations','legacyAudit','legacyAuditK','legacyAuditL'].includes(k))):null})});
   }
  }
  if(tab==='visual'){
   const held=data.diagnostics?.visualHeldL||[];
   for(const old of queue.filter(x=>x.source===tuple(w)&&x.sourceId===work.id)){
    const replacement=items.find(x=>x.modeEvidence?.replacementL?.row===old.row),retained=items.find(x=>tuple(x)===old.oldTarget&&x.id===old.oldTargetId&&x.reason===old.oldReason),hold=held.find(x=>x.row===old.row);
    const state=replacement?'replaced':hold?'held':retained?.modeEvidence?.legacyAuditL?'legacy-reverified':retained?'legacy-unresolved':'unexpected-missing';
    out.slots.push({row:old.row,legacyKRow:old.legacyKRow,priority:old.priority,seedIndex:i,source:old.source,sourceId:old.sourceId,oldTarget:old.oldTarget,oldTargetId:old.oldTargetId,state,target:replacement?tuple(replacement):retained?tuple(retained):null,newTargetId:replacement?.id||retained?.id||null,proposalId:replacement?.modeEvidence?.replacementL?.id||null,reviewId:retained?.modeEvidence?.legacyAuditL?.id||null,heldReason:hold?.reason||null});
   }
  }else{
   const prev=base.seedStates[i].lens[tab];
   if(prev?.digest!==digest(items))out.otherTabsDelta.push({seedIndex:i,source:tuple(w),tab,before:prev?.digest,after:digest(items)});
  }
  if(discovery&&!fresh)out.discoveryNoNew++;
  lens[tab]={count:items.length,ids:items.map(x=>[x.id,tuple(x)]),digest:digest(items)};
  out.tabs[tab]=(out.tabs[tab]||0)+items.length;
 }
 out.uniqueTotal+=seen.size;out.seedStates.push({edition:tuple(w),id:work.id,unique:seen.size,lens});
}
if(out.slots.length!==68||new Set(out.slots.map(x=>x.row)).size!==68)throw Error('Unaccounted L exposure');
out.slots.sort((a,b)=>a.row-b.row);out.averageUnique=out.uniqueTotal/out.seeds;out.discoveryNoNewRate=out.discoveryNoNew/out.seeds;
out.counts={};for(const x of out.slots)out.counts[x.state]=(out.counts[x.state]||0)+1;
out.priorProtected={KReplacements:0,KReverified:0,JVerified:0};
for(const old of base.visual.filter(x=>x.replacementK||x.legacyAuditK||x.legacyAudit)){
 const next=out.visual.find(x=>x.seedIndex===old.seedIndex&&x.sourceId===old.sourceId&&x.target===old.target&&x.targetId===old.targetId&&x.reason===old.reason);
 if(!next||digest(next.replacementK)!==digest(old.replacementK)||digest(next.legacyAuditK)!==digest(old.legacyAuditK)||next.legacyAudit!==old.legacyAudit)throw Error('L changed protected K/J card '+old.source+' → '+old.target);
 out.priorProtected[old.replacementK?'KReplacements':old.legacyAuditK?'KReverified':'JVerified']++;
}
out.original18={};for(const x of out.slots.filter(x=>x.legacyKRow!==null))out.original18[x.state]=(out.original18[x.state]||0)+1;
if(out.slots.filter(x=>x.legacyKRow!==null).length!==18||out.counts['unexpected-missing'])throw Error('L fixed scope lost');
out.visualBilateral=out.visual.filter(x=>x.bilateral).length;out.zeroVisual=out.seedStates.filter(x=>x.lens.visual.count===0).length;
fs.writeFileSync(output,JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({workerSha256:out.workerSha256,seeds:out.seeds,decks:out.decks,counts:out.counts,original18:out.original18,priorProtected:out.priorProtected,visual:out.visual.length,visualBilateral:out.visualBilateral,zeroVisual:out.zeroVisual,averageUnique:out.averageUnique,discoveryNoNew:out.discoveryNoNew,repeatSameReason:out.repeatSameReason,otherTabsDelta:out.otherTabsDelta.reduce((a,x)=>(a[x.tab]=(a[x.tab]||0)+1,a),{})},null,2));
