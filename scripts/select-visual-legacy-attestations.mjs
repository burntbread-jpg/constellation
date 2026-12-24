/** Only consensus strict original reasons with stable identities reach the
 * citation-only hook. No new ranking facts, no blanket fallback/quarantine.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';
const D='quality/visual-legacy-audit/',r=f=>JSON.parse(fs.readFileSync(D+f)),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ledger=r('merged-audit.json'),frozen=r('frozen-manifest.json'),base=r('baseline-replay.json');
const panels=['1','new-strict','calibration'].map(c=>({panel:'recheck-panel-'+c+'.json',ratings:'recheck-ratings-'+c+'.json'})).filter(x=>fs.existsSync(D+x.panel)&&fs.existsSync(D+x.ratings));
const all=new Map(),reviewFiles=[];
for(const {panel,ratings} of panels){
 const p=r(panel),raw=r(ratings),rr=Array.isArray(raw)?raw:raw.results||raw.ratings||[];
 const ids=new Set(p.map(x=>x.id));if(rr.length!==p.length||new Set(rr.map(x=>x.id)).size!==p.length||rr.some(x=>!ids.has(x.id)))throw Error('Independent scope mismatch '+ratings);
 reviewFiles.push({panel,ratings,panelDigest:hash(p),ratingDigest:hash(rr)});
 for(const a of rr){if(all.has(a.id))throw Error('Panel overlap '+a.id);all.set(a.id,a);}
}
const rows=[],holds=[];
for(const x of ledger){
 const i=x.audit,j=all.get(x.id);
 if(!i||!j||i.grade!=='strict'||j.grade!=='strict')continue;
 if(!x.providerA.some(a=>a.providerId)||!x.providerB.some(b=>b.providerId)){holds.push({id:x.id,why:'missing stable provider identity'});continue;}
 if(!j.approvedSourcesA?.length||!j.approvedSourcesB?.length){holds.push({id:x.id,why:'independent approved bilateral source list absent'});continue;}
 for(const e of x.exposures){
  const b=base.visual[e.row-1];if(!b||b.source!==e.source||b.target!==e.target||b.reason!==e.reason)throw Error('Baseline differs');
  if(['catalog:undefined','undefined'].some(s=>b.sourceId===s||b.targetId===s)||!b.sourceId||!b.targetId){holds.push({id:x.id,row:e.row,why:'invalid exact runtime identity'});continue;}
  if(i.exposureVerdicts.find(z=>z.row===e.row)?.grade!=='strict'||j.exposureVerdicts?.find(z=>z.row===e.row)?.grade!=='strict'){holds.push({id:x.id,row:e.row,why:'original exposure not independently strict'});continue;}
  rows.push({id:x.id,row:e.row,auditDigest:hash(i),reviewDigest:hash(j)});
 }
}
rows.sort((a,b)=>a.row-b.row);
const result={schema:'constellation-visual-j-attestation/1',baseline:frozen.baseline,workerSha256:base.workerSha256,reviewFiles,rows,holds};
if(process.argv.includes('--write'))fs.writeFileSync(D+'attestation-admission.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({rechecked:all.size,admittedPairs:new Set(rows.map(x=>x.id)).size,admittedExposures:rows.length,holds},null,2));
