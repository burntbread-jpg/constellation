/** Exact follow-up to X's frozen 16 unserved rows. Only independently
 * adjudicated direct relationships can join, never a title-only fallback. */
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root=new URL('../quality/missing352-Y/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,root),'utf8')),sha=x=>createHash('sha256').update(x).digest('hex');
const key=w=>[w.mediaType,String(w.year),w.title].join('|'),id=w=>w.id||w.providerId||(w.canonicalKey?'catalog:'+w.canonicalKey:'catalog:undefined');
export async function catalogMissing352Y(cases,excluded,old){
 const lock=await read('admission-lock.json');for(const[f,h]of Object.entries(lock.files))if(sha(await readFile(new URL(f,root)))!==h)throw Error('Y frozen receipt drift '+f);
 const base=JSON.parse(await readFile(new URL('../missing352-X/final-352-ledger.json',root),'utf8')),targetRows=base.filter(r=>['legacy-not-served','admitted-not-displayed','identity-unresolved'].includes(r.status));
 if(targetRows.length!==16||cases.length!==556)throw Error('Y diagnostic denominator drift');
 const targetIndices=new Set(targetRows.map(r=>r.seedIndex)),lookup=new Map(cases.map((w,i)=>[i,w])),rowById=new Map(targetRows.map(r=>[r.seedIndex,r]));
 const recovery=await read('identity-recovery.json'),ref=lookup.get(recovery.seedIndex);
 if(key(ref)!==recovery.edition||ref.creator!==recovery.creator||id(ref)!==recovery.originalId||ref.posterUrl||recovery.localWorkId!=='catalog:book:눈길:1977'||!recovery.url.startsWith('https://library.ltikorea.or.kr/originalworks/')||!recovery.cover.url.startsWith('https://')||!recovery.cover.source.startsWith('https://')||!recovery.cover.editionLabel||cases.some(w=>id(w)===recovery.localWorkId))throw Error('Y recoverable work-level identity drift');
 const safe=x=>x&&x!=='catalog:undefined'&&!excluded.includes(x),exact=k=>{const a=cases.filter(w=>key(w)===k);return a.length===1?a[0]:null};
 const diagnostic=await read('diagnostic-X.json');if(diagnostic.length!==16||!diagnostic.every(x=>targetIndices.has(x.seedIndex)&&lookup.get(x.seedIndex)&&key(lookup.get(x.seedIndex))===x.edition))throw Error('Y diagnostic mismatch');
 const oldAlias=JSON.parse(await readFile(new URL('../catalog-wide-W/identity-aliases.json',root),'utf8')),xIds=JSON.parse(await readFile(new URL('../missing352-X/search-identity-receipts.json',root),'utf8'));
 const aliases=(w,extra=[])=>[...new Set([id(w),...(oldAlias[key(w)]||[]),...xIds.results.filter(r=>r.edition===key(w)&&r.creator===w.creator&&r.status==='exact-search-id').map(r=>r.id),...extra].filter(safe))];
 const scope=e=>JSON.stringify([e.source,e.target,e.mode]),prior=new Map(old.map(e=>[scope(e),e])),edges=[],seen=new Set();
 const panel1=await read('panel-1.json'),panel2=await read('panel-2.json'),allPanels=[...panel1,...panel2],proposals=(await Promise.all(['A','B','C','D'].map(c=>read('proposals-'+c+'.json')))).flat(),gaps=(await Promise.all(['A','B','C','D'].map(c=>read('gaps-'+c+'.json')))).flat();
 if(allPanels.length!==proposals.length||new Set([...proposals,...gaps].map(r=>r.seedIndex)).size!==15||[...proposals,...gaps].some(r=>!targetIndices.has(r.seedIndex)||r.seedIndex===375))throw Error('Y proposal coverage mismatch');
 const ratings=[...await read('ratings-1.json'),...await read('ratings-2.json')],grades=new Map(ratings.map(r=>[r.id,r]));
 if(ratings.length!==allPanels.length||grades.size!==allPanels.length)throw Error('Y missing review');
 for(const row of allPanels){
  const {id:pid,...proposal}=row,original=proposals.find(p=>p.seedIndex===row.seedIndex),r=grades.get(pid);if(!original||JSON.stringify(original)!==JSON.stringify(proposal)||!r||seen.has(row.seedIndex))throw Error('Y altered proposal');seen.add(row.seedIndex);if(!['strict','pass'].includes(r.grade))continue;
  const a=lookup.get(row.seedIndex),b=exact(row.target),local=row.seedIndex===recovery.seedIndex,observed=diagnostic.find(x=>x.seedIndex===row.seedIndex),sIds=aliases(a,[...(observed.actualSearchMatches.length===1?observed.actualSearchMatches.map(x=>x.id):[]),local?recovery.localWorkId:null]),tIds=b?aliases(b):[];
  if(key(a)!==row.source||a.creator!==row.sourceCreator||!b||b.creator!==row.targetCreator||!sIds.includes(row.sourceId)||!tIds.includes(row.targetId)||a.directOnly||b.directOnly||a.catalogStatus==='quarantined'||b.catalogStatus==='quarantined'||!b.posterUrl||(!a.posterUrl&&!local)||row.source===row.target)continue;
  if(rowById.get(row.seedIndex).exactSearchId!==row.sourceId&&!(local&&row.sourceId===recovery.localWorkId)&&!sIds.includes(row.sourceId))continue;
  const mode=String(row.mode).toLowerCase();if(!['story','mood','idea','visual','deep'].includes(mode)||mode==='deep'&&a.mediaType===b.mediaType||!row.reason?.trim()||!row.reason.includes(a.title)||!row.reason.includes(b.title))continue;
  const checked=new Set(r.checked||[]),citations=[[row.source,row.sourceEvidence],[row.target,row.targetEvidence]].map(([edition,s])=>({edition,source:s.url,label:s.label,anchor:s.anchor,facet:mode==='visual'?'form':mode,kind:'observed'}));
  if(!citations.every(c=>checked.has(c.source)&&c.source.startsWith('https://')&&c.label&&c.anchor))continue;
  const e={id:pid,source:row.source,target:row.target,mode,sourceIds:sIds,targetIds:tIds,sourceCreator:row.sourceCreator,targetCreator:row.targetCreator,reason:row.reason,citations,receipt:'Y-independent:'+pid};
  if(prior.has(scope(e))||edges.some(x=>scope(x)===scope(e)))continue;edges.push(e);
 }
 return {edges,identity:{edition:recovery.edition,creator:recovery.creator,id:recovery.localWorkId,posterUrl:recovery.cover.url,editionLabel:recovery.cover.editionLabel,sourceUrl:recovery.url}};
}
