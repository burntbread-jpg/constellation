/** Record every fixed exposure once, preserve independent grades separately
 * from actual API delivery and distinguish runtime exclusions. */
import fs from 'node:fs';import {createHash} from 'node:crypto';
import {visualReplacementLedgerK} from './visual-replacement-ledger-k.mjs';
const d='quality/visual-replacement-k/',read=n=>JSON.parse(fs.readFileSync(d+n)),sha=n=>createHash('sha256').update(fs.readFileSync(d+n)).digest('hex');
const q=read('queue.json').flatMap(x=>x.rows),replay=read('final-replay.json'),admission=read('admission.json'),refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),blocked=JSON.parse(fs.readFileSync('src/server/catalog-exclusions.json')).map(x=>x.id),ledger=await visualReplacementLedgerK(refs,blocked);
if(admission.pending.length||q.length!==162||replay.slots.length!==162)throw Error('Incomplete K fixed denominator');
const decisions=new Map(ledger.decisions.map(x=>[x.row,x])),receipts=ledger.admitted;
const rows=q.map(original=>{
 const row=original.row,actual=replay.slots.find(x=>x.row===row),review=decisions.get(row)||{legacy:[],candidates:[]},proposal=receipts.find(x=>x.id===actual.proposalId);
 return {row,source:original.source,sourceId:original.sourceId,oldTarget:original.oldTarget,oldTargetId:original.oldTargetId,oldReason:original.oldReason,state:actual.state,actualTarget:actual.target,actualTargetId:actual.newTargetId,oldIndependent:review.legacy,candidateIndependent:review.candidates,acceptedProposal:proposal?{id:proposal.id,bridge:proposal.bridge,visualA:proposal.visualA,visualB:proposal.visualB,identityRepaired:proposal.identityRepaired}:null,reason:actual.heldReason||null};
});
const counts={};for(const x of rows)counts[x.state]=(counts[x.state]||0)+1;
const originalPanels=admission.panels.filter(x=>/^panel-[A-E]\.json$/.test(x.panel)),repairs=admission.panels.filter(x=>!originalPanels.includes(x)),grades=(ps,kind)=>{const counts={};for(const x of ps){const mappings=read(x.map),raw=read(x.ratings),rr=Array.isArray(raw)?raw:raw.results||raw.ratings;for(const r of rr){const m=mappings.find(z=>z.id===r.id);if(m.kind!==kind)continue;const k=r.grade||r.verdict;counts[k]=(counts[k]||0)+1;}}return counts;};
const original=JSON.parse(fs.readFileSync('quality/visual-legacy-audit/final-replay.json')),sum=(a,key)=>a.reduce((s,x)=>s+Number(!!x[key]),0);
const priorJ=original.visual.filter(x=>x.legacyAudit),stillJ=priorJ.filter(x=>replay.visual.some(y=>x.seedIndex===y.seedIndex&&x.sourceId===y.sourceId&&x.target===y.target&&x.targetId===y.targetId&&x.reason===y.reason&&x.legacyAudit===y.legacyAudit));
if(stillJ.length!==priorJ.length)throw Error('Previously verified J pair changed');
const untouchedModes=replay.otherTabsDelta.reduce((a,x)=>(a[x.tab]=(a[x.tab]||0)+1,a),{});
if(Object.keys(untouchedModes).some(x=>x!=='discovery'))throw Error('Non-visual mode changed outside dependent Discovery');
if(counts['unexpected-missing'])throw Error('K lost frozen rows without explicit decision');
const media=x=>x.split('|')[0],actualPairs=rows.filter(x=>x.state==='replaced'),cross=actualPairs.filter(x=>media(x.source)!==media(x.actualTarget));
const summary={schema:'constellation-K-delivery/1',denominator:{editions:160,exposures:162},review:{originalCandidate:grades(originalPanels,'candidate'),originalLegacy:grades(originalPanels,'legacy'),repairCandidate:grades(repairs,'candidate'),identityVerified:read('identity-ratings-D.json').filter(x=>['strict','pass'].includes(x.grade||x.verdict)).length},coverage:counts,approvedCandidates:ledger.admitted.length,crossMediumReplacements:cross.length,priorJUnchanged:stillJ.length,baseline:{visual:original.visual.length,visualBilateral:original.visual.filter(x=>x.hasBilateralForm).length,zeroVisual:original.seedStates.filter(x=>x.lens.visual.count===0).length,averageUnique:original.averageUnique,discoveryNoNew:original.discoveryNoNew},after:{visual:replay.visual.length,visualBilateral:replay.visualBilateral,zeroVisual:replay.zeroVisual,averageUnique:replay.averageUnique,discoveryNoNew:replay.discoveryNoNew,repeatSameReason:replay.repeatSameReason,otherTabsDelta:untouchedModes},gates:{diversity:replay.averageUnique>=16,discovery:replay.discoveryNoNewRate<=.05,verifiedFixedRowAccounting:rows.length===162},hashes:{queue:sha('queue.json'),worker:replay.workerSha256,admission:sha('admission.json'),replay:sha('final-replay.json')}};
fs.writeFileSync(d+'final-slot-ledger.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(d+'final-summary.json',JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary,null,2));
