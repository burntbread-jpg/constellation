/** Exact verified search-only overlays; never alter catalog references or
 * recommendation destination exclusions/saved-work keys. */
import {readFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {tuple} from './edition-evidence-ledger.mjs';
const root=new URL('../quality/deep-search-AE/',import.meta.url),bytes=f=>readFile(new URL(f,root)),read=async f=>JSON.parse(await bytes(f)),sha=x=>createHash('sha256').update(x).digest('hex');
export async function search18LedgerAE(cases){
 const files=await readdir(root);if(!files.includes('search18-admission.json'))return [];
 const lock=await read('search18-admission.json');for(const [f,h] of Object.entries(lock.files))if(sha(await bytes(f))!==h)throw Error('AE search receipt drift '+f);
 const fixed=await read('original-search18.json'),proofs=await read('search18-proofs.json'),ratings=await read('search18-ratings.json');
 if(fixed.length!==18||proofs.length!==18||ratings.length!==18||sha(await bytes('original-search18.json'))!=='70c47011a9a529d3471285e1bd810214e8d1f101798d945f7d44026747fdc9fd')throw Error('AE original search18 denominator drift');
 const out=[];
 for(const [i,row] of fixed.entries()){
  const original=proofs[i],r=ratings[i],w=cases[row.index],id=w.id||w.providerId;
  const recovered=original.status==='unverified'&&r.recoveredProof&&r.identityGrade==='strict';
  const corrected=row.index===442?(await read('search18-442-toc.json')).correctedOriginalLabelProof:null;
  const p=corrected?.grade==='strict'?corrected:recovered?r.recoveredProof:original;
  if(p.index!==row.index||r.index!==row.index||p.edition!==row.edition||p.desiredId!==id||tuple(w)!==row.edition||w.creator!==row.creator||id!==row.desired.id)throw Error('AE search edition identity drift '+row.index);
  if(row.index===132||row.index===270||w.catalogStatus==='quarantined')continue;
  // Do not silently rekey or merge mismatched stored work identities.
  if(p.status!=='verified'||r.identityGrade!=='strict'||p.verifiedId!==id||!p.claims?.length||!p.editionLabel?.trim())continue;
  const checked=new Set(corrected?.grade==='strict'?corrected.checked:r.checked||[]);
  if(recovered&&!corrected){
   const confirm=(await read('search18-recovered-ratings.json')).find(x=>x.index===row.index);
   if(confirm?.grade!=='strict'||!p.claims.some(c=>(confirm.checked||[]).includes(c.url)))continue;
  }
  if(!p.claims.some(x=>checked.has(x.url)&&/^https:\/\//.test(x.url)&&x.label&&x.anchor))continue;
  const aliases=corrected?.grade==='strict'?corrected.aliases:r.approvedAliases||[],allowed=new Set(p.aliases||[]);
  if(aliases.some(a=>!allowed.has(a)||typeof a!=='string'||a.length>250))throw Error('AE alias was not proposed '+row.index);
  const poster=p.posterVerified===true&&r.posterGrade==='strict'&&p.posterUrl?.startsWith('https://')?p.posterUrl:null;
  const derived=[w.title,w.title+' '+p.editionLabel,w.year?w.title+' '+w.year:null,w.title+' '+w.creator];
  const aliasList=[...new Set([...derived,...aliases].filter(Boolean))];
  const base={...w,id,posterUrl:poster,reviewedPosterUrl:poster,source:'검수 카탈로그 · 정확 판본',editionLabel:p.editionLabel,aliases:[...new Set([...(w.aliases||[]),...aliasList])],searchOnly:true,searchable:true,searchIdentityVerifiedAE:true,editionVerified:['BOOK','MANGA'].includes(w.mediaType),evidenceUrl:p.claims.find(x=>checked.has(x.url)).url};
  // Only this exact overlay is searchable. It remains barred from
  // recommendation destinations if the original was directOnly.
  out.push({index:row.index,record:base,aliases:aliasList,query:w.title+' '+p.editionLabel,posterVerified:!!poster});
 }
 return out;
}
