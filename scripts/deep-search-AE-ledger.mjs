/** Independently verified exact comparisons, only for the default first-card
 * editorial policy. No recommendation prose is treated as evidence. */
import {readFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root=new URL('../quality/deep-search-AE/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,root),'utf8')),sha=x=>createHash('sha256').update(x).digest('hex');
const key=w=>[w.mediaType,w.year,w.title].join('|');
const scope=e=>JSON.stringify([e.source,e.target,e.mode]);
const modes=['deep'];
export async function deepLedgerAE(cases,excluded,old){
 const refs=new Map();for(const w of cases){const k=key(w);refs.set(k,[...(refs.get(k)||[]),w])}
 const exact=k=>refs.get(k)?.length===1?refs.get(k)[0]:null;
 const safe=x=>typeof x==='string'&&x&&!/^catalog:(undefined|null|unknown)$/i.test(x)&&!excluded.includes(x);
 const usable=w=>w&&!w.directOnly&&w.catalogStatus!=='quarantined'&&!!w.posterUrl&&!!w.creator;
 const aliases=JSON.parse(await readFile(new URL('../catalog-wide-W/identity-aliases.json',root),'utf8'));
 const identityRows=JSON.parse(await readFile(new URL('../missing352-X/search-identity-receipts.json',root),'utf8')).results;
 const identityUnsafe=JSON.parse(await readFile(new URL('../missing352-X/identity-unsafe-holds.json',root),'utf8'));
 const cleared=new Set(old.filter(e=>e.source==='BOOK|1956|사랑의 기술'&&e.sourceIds.includes('googlebooks:iS2sDwAAQBAJ')&&e.citations.some(c=>c.facet==='identity'&&c.source.includes('id=iS2sDwAAQBAJ'))).map(e=>e.source+'|googlebooks:iS2sDwAAQBAJ'));
 const tooRisky=(k,ids)=>identityUnsafe.some(h=>h.edition===k&&ids.includes(h.catalogId))||k==='MANGA|2015|From the Sky'||ids.some(id=>['googlebooks:iS2sDwAAQBAJ','googlebooks:XuAGEAAAQBAJ','googlebooks:CAFDEAAAQBAJ','googlebooks:Bo7VDwAAQBAJ','openlibrary:/works/OL26860869W'].includes(id)&&!cleared.has(k+'|'+id));
 const ordinaryId=w=>w.id||w.providerId||(w.canonicalKey?'catalog:'+w.canonicalKey:null);
 const idList=(w)=>[...new Set([ordinaryId(w),...(aliases[key(w)]||[]),...identityRows.filter(r=>r.edition===key(w)&&r.creator===w.creator&&r.status==='exact-search-id').map(r=>r.id)].filter(safe))];
 const names=(reason,title)=>['〈'+title+'〉','《'+title+'》','『'+title+'』'].some(n=>reason.includes(n));
 const reversible=p=>names(p.reason,p.source.split('|').slice(2).join('|'))&&names(p.reason,p.target.split('|').slice(2).join('|'))&&!/좋아하셨다면|추천합니다|다음 작품으로|추천 이유는|입문작으로/.test(p.reason);
 const prior=new Set(old.map(scope)),out=new Map();
 const admit=p=>{
  if(!modes.includes(p.mode)||p.source===p.target||p.source.split('|').slice(2).join('|')===p.target.split('|').slice(2).join('|')||p.mode==='deep'&&p.source.split('|')[0]===p.target.split('|')[0]||prior.has(scope(p))||out.has(scope(p)))return;
  const a=exact(p.source),b=exact(p.target);
  if(!usable(a)||!usable(b)||a.creator!==p.sourceCreator||b.creator!==p.targetCreator||
     !p.sourceIds.some(safe)||!p.targetIds.some(safe)||tooRisky(p.source,p.sourceIds)||tooRisky(p.target,p.targetIds)||
     !p.reason?.trim()||![p.source,p.target].every(k=>p.citations?.some(c=>c.edition===k&&/^https:\/\//.test(c.source||'')&&c.label&&c.anchor)))return;
  out.set(scope(p),{...p,sourceIds:p.sourceIds.filter(safe),targetIds:p.targetIds.filter(safe)});
 };
 const reverse=p=>{if(!reversible(p))return;admit({...p,id:sha(p.id+'|AE-reverse').slice(0,20),source:p.target,target:p.source,sourceIds:p.targetIds,targetIds:p.sourceIds,sourceCreator:p.targetCreator,targetCreator:p.sourceCreator,receipt:'AE-symmetric:'+p.receipt});};
 // New source-checked research occupies only its originally assigned
 // development edition and mode; rejected/blank rows remain explicit.
 const files=(await readdir(root)).filter(f=>/^admission-[A-D]\.json$/.test(f)).sort();
 const assigned=new Set(),baseline=await read('holdout-plan.json'),held=new Set(baseline.plan.map(p=>p.seedIndex)),allowedInvent=new Map((await read('inventory.json')).map(x=>[x.edition,x]));
 const identityHolds=await read('identity-holds.json'),identityHoldLock=await read('identity-holds-lock.json');if(sha(await readFile(new URL('identity-holds.json',root)))!==identityHoldLock.sha256)throw Error('AE identity hold drift');
 const identityRecheck=(await readdir(root)).includes('identity-recheck-A.json')?await read('identity-recheck-A.json'):[];
 const overrides=await read('citation-overrides.json'),lockOverride=await read('citation-overrides-lock.json');if(sha(await readFile(new URL('citation-overrides.json',root)))!==lockOverride.sha256)throw Error('AE citation override drift');

 for(const name of files){
  const c=name.slice(10,11),lock=await read(name);
  for(const [f,h] of Object.entries(lock.files))if(sha(await readFile(new URL(f,root)))!==h)throw Error('AE frozen research drift '+f);
  const panel=await read('panel-'+c+'.json'),ratings=await read('ratings-'+c+'.json'),cohort=await read('cohort-'+c+'.json'),proposals=await read('proposals-'+c+'.json'),gaps=await read('gaps-'+c+'.json');
  if(cohort.length!==30||panel.length!==proposals.length||ratings.length!==panel.length||proposals.length+gaps.length!==cohort.length||new Set([...proposals,...gaps].map(x=>x.seedIndex)).size!==cohort.length)throw Error('AE incomplete cohort '+c);
  for(const p of panel){
   const {id,...original}=p,old=proposals.find(x=>x.seedIndex===p.seedIndex),row=cohort.find(x=>x.seedIndex===p.seedIndex),r=ratings.find(x=>x.id===p.id);
   if(!old||JSON.stringify(old)!==JSON.stringify(original)||!row||row.source!==p.source||row.sourceId!==p.sourceId||row.sourceCreator!==p.sourceCreator||row.mode!==p.mode||assigned.has(p.seedIndex)||held.has(p.seedIndex)||!allowedInvent.has(p.target)||!r)throw Error('AE altered or overlapping development item '+p.id);
   assigned.add(p.seedIndex);
   if(r.grade!=='strict'&&r.grade!=='pass'||identityHolds.some(h=>h.id===p.id)||r.identityGrade&&r.identityGrade!=='strict'&&!identityRecheck.some(x=>x.id===p.id&&x.grade==='strict'))continue;
   const a=exact(p.source),b=exact(p.target);if(!usable(a)||!usable(b)||a.creator!==p.sourceCreator||b.creator!==p.targetCreator||!idList(a).includes(p.sourceId)||!idList(b).includes(p.targetId))continue;
   const evidence=[{edition:p.source,...p.sourceEvidence},{edition:p.target,...p.targetEvidence}].map(({edition,url,label,anchor})=>({edition,source:url,label,anchor,facet:p.mode==='visual'?'form':p.mode,kind:'observed'}));
   const checked=new Set((r.checked||[]).map(x=>typeof x==='string'?x:x.url));
   for(const e of evidence){const o=overrides.find(x=>x.id===p.id&&x.edition===e.edition);if(o){
    if(o.oldUrl!==e.source||!checked.has(o.source)||!o.label||!o.anchor)throw Error('AE invalid reviewed citation replacement '+p.id);Object.assign(e,{source:o.source,label:o.label,anchor:o.anchor});
   }}
   if(!evidence.every(e=>checked.has(e.source)&&/^https:\/\//.test(e.source)&&e.label&&e.anchor))continue;
   const e={id:p.id,source:p.source,target:p.target,sourceCreator:p.sourceCreator,targetCreator:p.targetCreator,sourceIds:idList(a),targetIds:idList(b),mode:p.mode,reason:p.reason,citations:evidence,receipt:'AE-independent:'+p.id};admit(e);reverse(e);
  }
 }
 return [...out.values()];
}
