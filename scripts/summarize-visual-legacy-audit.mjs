/** Merge six disjoint audits; all 502 fixed pairs remain in the denominator.
 * Never infer semantic grades from tags, URLs merely present, or absent rows.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';
const dir='quality/visual-legacy-audit/',read=f=>JSON.parse(fs.readFileSync(f)),hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex'),grades=['strict','partial','contradiction','unverified'],zeros=()=>Object.fromEntries([...grades,'pending'].map(x=>[x,0]));
const frozen=read(dir+'frozen-manifest.json'),ledger=[],seen=new Set(),exposureIds=new Set(),inputHashes={},incomplete=[],reviewed=[],cohortStats={},issues=[];
for(const [file,expected] of Object.entries(frozen.originalFiles)){if(hash('quality/reports/'+file)!==expected)throw Error('Original frozen source changed: '+file);}
for(const [c,m] of Object.entries(frozen.cohorts)){
 const input=dir+m.file;if(hash(input)!==m.sha256)throw Error('Frozen cohort changed: '+c);
 const fixed=read(input);if(fixed.length!==m.pairs)throw Error('Pair count '+c);
 const f=dir+'audit-'+c+'.json',raw=fs.existsSync(f)?read(f):[],audits=Array.isArray(raw)?raw:raw.results||[];
 if(fs.existsSync(f))inputHashes[c]=hash(f);
 const map=new Map(audits.map(a=>[a.id,a]));if(map.size!==audits.length)throw Error('Duplicate audit ID '+c);
 const gs=zeros(),es=zeros();
 for(const row of fixed){
  if(seen.has(row.id))throw Error('Duplicate frozen ID');seen.add(row.id);
  for(const x of row.exposures){if(exposureIds.has(x.row))throw Error('Duplicate frozen exposure '+x.row);exposureIds.add(x.row);}
  const a=map.get(row.id);map.delete(row.id);
  if(!a){gs.pending++;es.pending+=row.exposures.length;incomplete.push(row.id);ledger.push({...row,cohort:c,audit:null,grade:'pending'});continue;}
  if(a.a!==row.a||a.b!==row.b||!grades.includes(a.grade)||!a.reason?.trim())throw Error('Malformed audit '+row.id);
  for(const side of ['aEvidence','bEvidence'])if(!Array.isArray(a[side])||a[side].some(e=>!/^https:\/\//.test(e.url||'')||!e.verifiedClaim?.trim()||!e.label?.trim()||!e.anchor?.trim()))throw Error('Malformed checked source '+row.id+' '+side);
  const exp=new Map((a.exposureVerdicts||[]).map(v=>[v.row,v]));if(exp.size!==row.exposures.length||row.exposures.some(e=>!exp.has(e.row)))throw Error('Exposure coverage mismatch '+row.id);
  for(const x of exp.values()){if(!grades.includes(x.grade)||!x.reason?.trim())throw Error('Malformed exposure '+row.id);es[x.grade]++;}
  if(a.grade==='strict'&&(!a.aEvidence.length||!a.bEvidence.length||[...exp.values()].some(x=>x.grade!=='strict')))issues.push({id:row.id,issue:'strict judgment lacks bilateral sources or at least one strict exposure',claimedGrade:a.grade});
  gs[a.grade]++;reviewed.push({...row,cohort:c,audit:a,grade:a.grade});ledger.push({...row,cohort:c,audit:a,grade:a.grade});
 }
 if(map.size)throw Error('Audited non-cohort ID '+c);
 cohortStats[c]={pairs:fixed.length,reviewed:audits.length,grades:gs,exposures:es};
}
const gs=zeros(),es=zeros(),byMedium={},rank1=zeros(),pairCross=zeros(),pairSame=zeros(),identityGaps=[];
for(const x of ledger){
 gs[x.grade]++;const ma=x.a.split('|')[0],mb=x.b.split('|')[0],key=ma+'×'+mb;
 if(!byMedium[key])byMedium[key]=zeros();byMedium[key][x.grade]++;(ma===mb?pairSame:pairCross)[x.grade]++;
 if(x.providerA.some(x=>!x.providerId)||x.providerB.some(x=>!x.providerId))identityGaps.push({id:x.id,a:x.a,b:x.b,grade:x.grade});
 const map=new Map(x.audit?.exposureVerdicts?.map(e=>[e.row,e])||[]);
 for(const e of x.exposures){const g=map.get(e.row)?.grade||'pending';es[g]++;if(e.rank===1)rank1[g]++;}
}
if(seen.size!==502||exposureIds.size!==536)throw Error('Fixed scope is no longer 502/536');
const summary={schema:'constellation-visual-legacy-502-audit-summary/1',baseline:frozen.baseline,fixedPairs:502,fixedExposures:536,auditedPairs:reviewed.length,pendingPairs:incomplete.length,strictPairRateOfFixed:gs.strict/502,strictExposureRateOfFixed:es.strict/536,grades:gs,exposures:es,firstCard:rank1,cohorts:cohortStats,byMedia:byMedium,crossMedia:pairCross,sameMedia:pairSame,genreNote:'Comparable exact genre metadata not populated for catalog; do not infer genre crossings from media or taste tags. List reviewed genre-contrast cases qualitatively.',identityGaps,unreviewedPairIds:incomplete,validationIssues:issues,sourceUrls:[...new Set(reviewed.flatMap(x=>[...x.audit.aEvidence,...x.audit.bEvidence].map(e=>e.url)))].sort(),auditHashes:inputHashes,interpretation:'Strict is editorial acceptance of the original displayed reason based on checked bilateral sources. Unverified means inspected but insufficient source; pending means no individual assessment yet. These are not blinded independent scores or user engagement.'};
if(process.argv.includes('--write')){fs.writeFileSync(dir+'merged-audit.json',JSON.stringify(ledger,null,2)+'\n');fs.writeFileSync(dir+'audit-summary.json',JSON.stringify(summary,null,2)+'\n');}
console.log(JSON.stringify({...summary,identityGaps:identityGaps.length,sourceUrls:summary.sourceUrls.length,unreviewedPairIds:incomplete.length},null,2));
