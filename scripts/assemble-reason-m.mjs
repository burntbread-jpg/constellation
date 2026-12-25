/** Export ONLY exact reason receipts from the previous adjudicated catalog.
 * Uses protected L worker; no new scoring, source claims, or retrospective grading.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const [workerPath,previewPath]=process.argv.slice(2);if(!workerPath||!previewPath)throw Error('Previous worker and frozen preview replay required');
const modPath='/tmp/reason-m-audit-'+process.pid+'.mjs';fs.writeFileSync(modPath,fs.readFileSync(workerPath,'utf8')+'\nexport {WORK_REFERENCES,publicCandidates,editionKey,independentFacetProof,typedFacetProofV130,deepExactProofV130,visualExactProofI,editorialVisualH,VISUAL_PAIRS_I,CATALOG_NON_WORK_IDS,allowsScopedClaimH,v130DisprovenSourceText};');
const lib=await import(pathToFileURL(modPath));fs.unlinkSync(modPath);const {WORK_REFERENCES:refs,editionKey,publicCandidates:publicPool}=lib;
const read=f=>JSON.parse(fs.readFileSync(f));const dir='quality/reports/',out='quality/reason-grounding-m/prior-receipts.json';const sha=x=>createHash('sha256').update(x).digest('hex');
const byKey=new Map();for(const r of refs){const k=editionKey(r);byKey.set(k,[...(byKey.get(k)||[]),r]);}
const safeId=id=>typeof id==='string'&&!['catalog:undefined','undefined',''].includes(id)&&!lib.CATALOG_NON_WORK_IDS.has(id);
const identity=(k)=>{const entries=byKey.get(k)||[];if(entries.length!==1)return null;const r=entries[0];if(r.directOnly||r.catalogStatus==='quarantined')return null;const ids=[r.id,r.providerId,r.canonicalKey?'catalog:'+r.canonicalKey:null,...publicPool.filter(w=>editionKey(w)===k&&w.creator===r.creator).map(w=>w.id)].filter(safeId);return ids.length?{...r,ids:[...new Set(ids)]}:null;};
const key=(a,b,m)=>[a,b,m].join('~~');const edges=new Map(),skip={};const rejected=k=>skip[k]=(skip[k]||0)+1;
function add({source,target,mode,reason,citations,receipt,sourceId,targetId}){
 const a=identity(source),b=identity(target);if(!a||!b||source===target)return rejected('ambiguous or unverified identity');if(sourceId&&!a.ids.includes(sourceId)||targetId&&!b.ids.includes(targetId))return rejected('ID mismatch');
 if(!['story','mood','idea','deep','visual','discovery'].includes(mode)||!reason?.trim()||lib.v130DisprovenSourceText(reason)||!lib.allowsScopedClaimH(a,b,mode,reason))return rejected('veto or invalid');
 if(mode==='deep'&&a.mediaType===b.mediaType)return rejected('deep medium');
 const sources=(citations||[]).filter(c=>[source,target].includes(c.edition)&&/^https:\/\//.test(c.source||'')&&c.label);
 if(![source,target].every(k=>sources.some(c=>c.edition===k)))return rejected('bilateral sources absent');
 if(mode==='visual'&&!sources.every(c=>!c.facet||c.facet==='form'||c.facet==='supplement'))return rejected('non-form');
 const k=key(source,target,mode);if(edges.has(k))return;
 edges.set(k,{id:sha(k+'|'+reason).slice(0,20),source,target,mode,sourceCreator:a.creator,targetCreator:b.creator,sourceIds:a.ids,targetIds:b.ids,reason,citations:sources,receipt});
}
// Current deployed-candidate evidence, after the latest exact exclusions.
for(const row of read(previewPath).rows){const p=row.evidence;if(!p||row.mode!=='visual')continue;
 if(p.replacementK||p.replacementL||p.legacyAudit||p.legacyAuditK||p.legacyAuditL||p.method==='edition-form-contrast')add({...row,citations:p.citations,receipt:'L-actual:'+JSON.stringify(p.replacementL||p.replacementK||p.legacyAuditL||p.legacyAuditK||p.legacyAudit||p.method)});
}
for(const pair of lib.VISUAL_PAIRS_I){for(const [source,target] of [[pair.a,pair.b],[pair.b,pair.a]]){const a=identity(source),b=identity(target);if(!a||!b)continue;const p=lib.visualExactProofI(a,b);if(p)add({source,target,mode:'visual',reason:p.evidence,citations:p.citations,receipt:'I-admitted-form-ledger'});}}
const panels=[['v130-mode-holdout','v130-holdout-ratings'],['v130-repair-holdout','v130-repair-independent-ratings'],['v130-typed-e-independent-x','v130-typed-e-ratings-x'],['v130-typed-e-independent-y','v130-typed-e-ratings-y'],['v130-deep-f-panel-m','v130-deep-f-ratings-m'],['v130-deep-f-panel-r','v130-deep-f-ratings-r'],['v130-deep-supplied-panel-s','v130-deep-supplied-ratings-s'],['v130-g174-frozen-supplied','v130-g174-ratings-supplied'],['v130-i-blind-target-1','v130-i-blind-target-1-ratings'],['v130-i-blind-target-2','v130-i-blind-target-2-ratings'],['v130-i-blind-holdout','v130-i-blind-holdout-ratings']];
const toKey=w=>Array.isArray(w)&&w.length===3?[w[2],w[1],w[0]].join('|'):null;
for(const [pFile,rFile] of panels){const panel=read(dir+pFile+'.json'),ratings=read(dir+rFile+'.json');if(!Array.isArray(panel)||!Array.isArray(ratings))continue;
 const votes=new Map(ratings.map(r=>[r.id,r]));for(const row of panel){const r=votes.get(row.id);if(!r||!['strict','pass'].includes(r.grade||r.rating)||!row.reason||!row.source||!row.target)continue;const source=toKey(row.source),target=toKey(row.target),mode=row.mode||'deep',a=identity(source),b=identity(target);if(!a||!b){rejected('audited identity unresolved');continue;}
  const proofs=[lib.independentFacetProof(a,b,mode),lib.typedFacetProofV130(a,b,mode),mode==='deep'?lib.deepExactProofV130(a,b):null,mode==='visual'?lib.visualExactProofI(a,b):null,mode==='visual'?lib.editorialVisualH(a,b):null].filter(Boolean);
  const match=proofs.find(p=>p.evidence===row.reason&&p.citations?.length);if(!match){rejected('frozen strict wording no longer exact current source proof');continue;}
  add({source,target,mode,reason:row.reason,citations:match.citations,receipt:pFile+'/'+rFile+'#'+row.id});
 }
}
fs.writeFileSync(out,JSON.stringify({schema:'reason-M-prior/1',basisWorkerSha:sha(fs.readFileSync(workerPath)),previewReplaySha:sha(fs.readFileSync(previewPath)),skipped:skip,edges:[...edges.values()].sort((a,b)=>a.id.localeCompare(b.id))},null,2)+'\n');console.log('edges',edges.size,Object.fromEntries(['story','mood','idea','deep','visual','discovery'].map(m=>[m,[...edges.values()].filter(e=>e.mode===m).length])),skip);
