// Never overwrite held-out measurements: frozen ratings and the corrected
// candidate's actual path metrics are separate sections of this receipt.
import fs from 'node:fs';import {createHash} from 'node:crypto';import {tuple,catalogCases} from './edition-evidence-ledger.mjs';import {visualPairLedger} from './visual-pair-ledger.mjs';
const r='quality/reports/',read=f=>JSON.parse(fs.readFileSync(f)),g=f=>read(r+f),co=read('quality/visual-batches/cohort-40.json');
const rows={};
for(const p of ['target-1','target-2','holdout']){const panel=g('v130-i-blind-'+p+'.json'),a=g('v130-i-blind-'+p+'-ratings.json'),ratings=a.results||a.ratings||a;const c={pass:0,partial:0,fail:0,displayedFail:0,blank:0,shown:0,fixed:panel.length};
 if(ratings.length!==panel.length||new Set(ratings.map(x=>x.id)).size!==panel.length)throw Error('Lost rows: '+p);
 for(const row of panel){const x=ratings.find(x=>x.id===row.id);if(!x||!['pass','partial','fail'].includes(x.grade)||(!row.target&&x.grade!=='fail'))throw Error('Invalid grade '+row.id);
 c[x.grade]++;c.blank+=Number(!row.target);c.shown+=Number(!!row.target);c.displayedFail+=Number(!!row.target&&x.grade==='fail');}
 rows[p]=c;
}
const total={};for(const key of Object.keys(rows['target-1'])){total[key]=Object.values(rows).reduce((n,c)=>n+c[key],0);}
const matrix=g('v130-i-delivery-matrix.json'),old=g('v130-i-baseline-matrix.json');
if(old.length!==matrix.length||old.some((w,i)=>tuple(w)!==tuple(matrix[i])||w.id!==matrix[i].id))throw Error('Full replay not comparable');
const next=g('v130-i-delivery-journeys.json'),prior=g('v130-h-selective-journeys.json'),cohort=co.map(w=>{const now=matrix.find(x=>tuple(x)===w.edition);return{edition:w.edition,cards:now.tabCounts.visual}});
const vis=g('v130-i-delivery-visual-evidence.json'),bi=vis.filter(w=>w.hasBilateralForm).length,noCitations=vis.filter(w=>!w.citations?.length).length;
const changes=g('v130-i-delivery-isolation.json'),guard=g('v130-i-holdout-factual-quarantine.json');
const isolated=changes.visualDisplacedOrChanged.map(q=>({...q,expected:q.allowedQuarantine===true}));
const ledger=await visualPairLedger(await catalogCases(read('dist/client/work-reference.json')),read('src/server/catalog-exclusions.json').map(x=>x.id));
const oldNo=new Set(vis.filter(x=>!x.hasBilateralForm).map(x=>[x.source,x.target].sort().join('~~'))),unserved=matrix.filter(w=>!w.tabCounts.visual).sort((a,b)=>a.canonicalUnique-b.canonicalUnique||tuple(a).localeCompare(tuple(b))).map(w=>({edition:tuple(w),id:w.id,unique:w.canonicalUnique}));
const counts=Object.fromEntries(Object.keys(next.perMode).map(m=>[m,{before:prior.perMode[m].eligibleCards,after:next.perMode[m].eligibleCards,zeroBefore:prior.perMode[m].zero,zeroAfter:next.perMode[m].zero,fullBefore:prior.perMode[m].three,fullAfter:next.perMode[m].three}]));
const out={frozenPanels:rows,frozenAll:total,finalCandidate:{workerSha256:createHash('sha256').update(fs.readFileSync('dist/server/index.js')).digest('hex'),catalog:matrix.length,cohortServed:cohort.filter(x=>x.cards).length,cohortCards:cohort.reduce((n,x)=>n+x.cards,0),cohortRows:cohort,visualNewStarts:matrix.filter((w,i)=>w.tabCounts.visual&&!old[i].tabCounts.visual).map(tuple),visualLostStarts:old.filter((w,i)=>w.tabCounts.visual&&!matrix[i].tabCounts.visual).map(tuple),modeCounts:counts,canonicalUnique:next.averageUnique,baselineUnique:prior.averageUnique,canonicalTotal:next.canonicalDistinct,additionalUniqueNeeded:16*next.sources-next.canonicalDistinct,discoveryNoNew:next.discoveryNoNew,repeat:next.repeat,repeatIdentical:next.lastReasonIdentical,otherIsolatedChange:changes.otherChanges,visualIsolatedDeltas:isolated,slots:next.slots,visualProofSupply:{displayed:vis.length,bilateralFormCitations:bi,noCitations,missingBilateralForm:vis.length-bi,uniqueMissingBilateralPairs:oldNo.size},runtimeStrictPairCount:ledger.pairs.length,ledgerHolds:ledger.holds.length}};
fs.writeFileSync(r+'v130-i-delivery-summary.json',JSON.stringify(out,null,2)+'\n');
fs.writeFileSync(r+'v130-i-next-source-work.json',JSON.stringify({note:'Unserved exact starting cases plus displayed VISUAL pairs lacking explicit bilateral form citations; not a semantic grade. Review the 40 most urgent exact cases before each round.',unserved,missingBilateralPairs:[...oldNo].sort()},null,2)+'\n');
console.log(JSON.stringify({frozen:out.frozenAll,cohort:out.finalCandidate.cohortServed,visual:out.finalCandidate.modeCounts.visual,unique:out.finalCandidate.canonicalUnique,reviewDebt:out.finalCandidate.visualProofSupply,unexplained:isolated.filter(x=>!x.expected).length}));
