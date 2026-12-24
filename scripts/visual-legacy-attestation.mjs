/** A narrow, post-ranking attestation. Only independently double-checked
 * original exact reasons are allowed, with exact API identities and hash.
 * This does not create ranking evidence/facets or validate adjacent titles.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';
const dir=new URL('../quality/visual-legacy-audit/',import.meta.url),file=name=>new URL(name,dir),read=name=>JSON.parse(fs.readFileSync(file(name)));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const key=(source,sourceId,target,targetId,reason)=>JSON.stringify([source,sourceId,target,targetId,reason]);
export function visualLegacyAttestations(){
 const release=file('attestation-admission.json');
 if(!fs.existsSync(release))return [];
 const admission=read('attestation-admission.json'),base=read('baseline-replay.json'),frozen=read('frozen-manifest.json'),rawMap=new Map(),auditMap=new Map(),receipts=new Map(),panelMap=new Map();
 if(admission.baseline!==frozen.baseline||admission.workerSha256!==base.workerSha256)throw Error('Legacy audit baseline mismatch');
 for(const [c,manifest] of Object.entries(frozen.cohorts)){
  if(createHash('sha256').update(fs.readFileSync(file(manifest.file))).digest('hex')!==manifest.sha256)throw Error('Legacy cohort changed '+c);
  for(const row of read(manifest.file))rawMap.set(row.id,row);
  const auditFile=file('audit-'+c+'.json');if(fs.existsSync(auditFile))for(const a of read('audit-'+c+'.json'))auditMap.set(a.id,a);
 }
 for(const f of admission.reviewFiles||[]){
  const p=read(f.panel),raw=read(f.ratings),r=Array.isArray(raw)?raw:raw.results||raw.ratings||[];
  if(hash(p)!==f.panelDigest||hash(r)!==f.ratingDigest)throw Error('Independent panel or ratings mutated: '+f.ratings);
  for(const row of p)panelMap.set(row.id,row);
  for(const row of r)receipts.set(row.id,row);
 }
 const out=[],seen=new Set();
 for(const a of admission.rows||[]){
  const row=rawMap.get(a.id),current=auditMap.get(a.id),recheck=receipts.get(a.id),panel=panelMap.get(a.id);
  if(!row||!current||!recheck||!panel||current.grade!=='strict'||recheck.grade!=='strict'||hash(current)!==a.auditDigest||hash(recheck)!==a.reviewDigest)throw Error('Attestation missing current double strict '+a.id);
  if(!row.providerA.some(z=>z.providerId)||!row.providerB.some(z=>z.providerId))throw Error('No stable verified identity '+a.id);
  const exp=row.exposures.find(e=>e.row===a.row),b=base.visual[a.row-1],pe=panel.exposures.find(e=>e.row===a.row);
  if(!exp||!b||b.row!==a.row||exp.source!==b.source||exp.target!==b.target||exp.reason!==b.reason||pe?.reason!==b.reason||hash(b.reason)!==b.reasonDigest||
     current.exposureVerdicts.find(x=>x.row===a.row)?.grade!=='strict'||recheck.exposureVerdicts?.find(x=>x.row===a.row)?.grade!=='strict'||!b.sourceId||!b.targetId||[b.sourceId,b.targetId].some(s=>s==='catalog:undefined'||s==='undefined'))throw Error('Legacy reason identity changed '+a.id);
  const as=recheck.approvedSourcesA,bs=recheck.approvedSourcesB;
  if(!as?.length||!bs?.length)throw Error('Independent bilateral approved source missing '+a.id);
  const citations=[[row.a,as],[row.b,bs]].flatMap(([edition,s])=>s.map(e=>{if(!/^https:\/\//.test(e.url||'')||!e.label?.trim()||!e.anchor?.trim()||!e.verifiedClaim?.trim())throw Error('Invalid independent approved source '+a.id);return {edition,facet:'form',source:e.url,label:e.label,kind:'observed'};}));
  const k=key(b.source,b.sourceId,b.target,b.targetId,b.reason);
  if(seen.has(k))throw Error('Duplicate attestation '+a.id);seen.add(k);
  out.push([k,{auditId:a.id,citations}]);
 }
 return out;
}
