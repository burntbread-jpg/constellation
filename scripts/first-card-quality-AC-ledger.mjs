/** Independently verified exact comparisons, only for the default first-card
 * editorial policy. No recommendation prose is treated as evidence. */
import {readFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root=new URL('../quality/first-card-quality-AC/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,root),'utf8')),sha=x=>createHash('sha256').update(x).digest('hex');
const key=w=>[w.mediaType,w.year,w.title].join('|');
const scope=e=>JSON.stringify([e.source,e.target,e.mode]);
const modes=['story','mood','idea','visual','deep'];
export async function firstCardLedgerAC(cases,excluded,old,archive,holdIds){
 const refs=new Map();for(const w of cases){const k=key(w);refs.set(k,[...(refs.get(k)||[]),w])}
 const exact=k=>refs.get(k)?.length===1?refs.get(k)[0]:null;
 const safe=x=>typeof x==='string'&&x&&!/^catalog:(undefined|null|unknown)$/i.test(x)&&!excluded.includes(x);
 const usable=w=>w&&!w.directOnly&&w.catalogStatus!=='quarantined'&&!!w.posterUrl&&!!w.creator;
 const aliases=JSON.parse(await readFile(new URL('../catalog-wide-W/identity-aliases.json',root),'utf8'));
 const identityRows=JSON.parse(await readFile(new URL('../missing352-X/search-identity-receipts.json',root),'utf8')).results;
 const identityUnsafe=JSON.parse(await readFile(new URL('../missing352-X/identity-unsafe-holds.json',root),'utf8'));
 const tooRisky=(k,ids)=>identityUnsafe.some(h=>h.edition===k&&ids.includes(h.catalogId))||k==='MANGA|2015|From the Sky';
 const ordinaryId=w=>w.id||w.providerId||(w.canonicalKey?'catalog:'+w.canonicalKey:null);
 const idList=(w)=>[...new Set([ordinaryId(w),...(aliases[key(w)]||[]),...identityRows.filter(r=>r.edition===key(w)&&r.creator===w.creator&&r.status==='exact-search-id').map(r=>r.id)].filter(safe))];
 const names=(reason,title)=>['〈'+title+'〉','《'+title+'》','『'+title+'』'].some(n=>reason.includes(n));
 const reversible=p=>names(p.reason,p.source.split('|').slice(2).join('|'))&&names(p.reason,p.target.split('|').slice(2).join('|'))&&!/좋아하셨다면|추천합니다|다음 작품으로|추천 이유는|입문작으로/.test(p.reason);
 const prior=new Set(old.map(scope)),out=new Map();
 const admit=p=>{
  if(!modes.includes(p.mode)||p.source===p.target||p.mode==='deep'&&p.source.split('|')[0]===p.target.split('|')[0]||prior.has(scope(p))||out.has(scope(p)))return;
  const a=exact(p.source),b=exact(p.target);
  if(!usable(a)||!usable(b)||a.creator!==p.sourceCreator||b.creator!==p.targetCreator||
     !p.sourceIds.some(safe)||!p.targetIds.some(safe)||tooRisky(p.source,p.sourceIds)||tooRisky(p.target,p.targetIds)||
     !p.reason?.trim()||![p.source,p.target].every(k=>p.citations?.some(c=>c.edition===k&&/^https:\/\//.test(c.source||'')&&c.label&&c.anchor)))return;
  out.set(scope(p),{...p,sourceIds:p.sourceIds.filter(safe),targetIds:p.targetIds.filter(safe)});
 };
 const reverse=p=>{if(!reversible(p))return;admit({...p,id:sha(p.id+'|AC-reverse').slice(0,20),source:p.target,target:p.source,sourceIds:p.targetIds,targetIds:p.sourceIds,sourceCreator:p.targetCreator,targetCreator:p.sourceCreator,receipt:'AC-symmetric:'+p.receipt});};
 // Reusing a validated bilateral comparison is not a new independent
 // judgment. Both specific title references must survive verbatim.
 for(const p of old)if(/^[WXY]-independent:/.test(p.receipt||'')&&!holdIds.includes(p.id)&&!p.receipt.includes('reverse')&&modes.includes(p.mode))reverse(p);
 for(const p of archive){const e={...p,id:sha(p.id+'|AC-archive').slice(0,20),receipt:'AC-adopted-archive:'+p.receipt};admit(e);reverse(e)}
 // New source-checked research occupies only its originally assigned
 // development edition and mode; rejected/blank rows remain explicit.
 const files=(await readdir(root)).filter(f=>/^admission-[A-E]\.json$/.test(f)).sort();
 const assigned=new Set(),baseline=await read('holdout-plan.json'),held=new Set(baseline.plan.map(p=>p.seedIndex));
 const identityHolds=await read('identity-holds.json'),identityHoldLock=await read('identity-holds-lock.json');if(sha(await readFile(new URL('identity-holds.json',root)))!==identityHoldLock.sha256)throw Error('AC identity hold drift');
 const overrides=await read('citation-overrides.json'),lockOverride=await read('citation-overrides-lock.json');if(sha(await readFile(new URL('citation-overrides.json',root)))!==lockOverride.sha256)throw Error('AC citation override drift');
 for(const name of files){
  const c=name.slice(10,11),lock=await read(name);
  for(const [f,h] of Object.entries(lock.files))if(sha(await readFile(new URL(f,root)))!==h)throw Error('AC frozen research drift '+f);
  const panel=await read('panel-'+c+'.json'),ratings=await read('ratings-'+c+'.json'),cohort=await read('cohort-'+c+'.json'),proposals=await read('proposals-'+c+'.json'),gaps=await read('gaps-'+c+'.json');
  if(cohort.length!==24||panel.length!==proposals.length||ratings.length!==panel.length||proposals.length+gaps.length!==cohort.length||new Set([...proposals,...gaps].map(x=>x.seedIndex)).size!==cohort.length)throw Error('AC incomplete cohort '+c);
  for(const p of panel){
   const {id,...original}=p,old=proposals.find(x=>x.seedIndex===p.seedIndex),row=cohort.find(x=>x.seedIndex===p.seedIndex),r=ratings.find(x=>x.id===p.id);
   if(!old||JSON.stringify(old)!==JSON.stringify(original)||!row||row.source!==p.source||row.sourceId!==p.sourceId||row.sourceCreator!==p.sourceCreator||row.mode!==p.mode||assigned.has(p.seedIndex)||held.has(p.seedIndex)||!r)throw Error('AC altered or overlapping development item '+p.id);
   assigned.add(p.seedIndex);
   if(r.grade!=='strict'&&r.grade!=='pass'||identityHolds.some(h=>h.id===p.id))continue;
   const a=exact(p.source),b=exact(p.target);if(!usable(a)||!usable(b)||a.creator!==p.sourceCreator||b.creator!==p.targetCreator||!idList(a).includes(p.sourceId)||!idList(b).includes(p.targetId))continue;
   const evidence=[{edition:p.source,...p.sourceEvidence},{edition:p.target,...p.targetEvidence}].map(({edition,url,label,anchor})=>({edition,source:url,label,anchor,facet:p.mode==='visual'?'form':p.mode,kind:'observed'}));
   const checked=new Set((r.checked||[]).map(x=>typeof x==='string'?x:x.url));
   for(const e of evidence){const o=overrides.find(x=>x.id===p.id&&x.edition===e.edition);if(o){if(o.oldUrl!==e.source||!checked.has(o.source)||!o.label||!o.anchor)throw Error('AC invalid reviewed citation replacement '+p.id);Object.assign(e,{source:o.source,label:o.label,anchor:o.anchor});}}
   if(!evidence.every(e=>checked.has(e.source)&&/^https:\/\//.test(e.source)&&e.label&&e.anchor))continue;
   const e={id:p.id,source:p.source,target:p.target,sourceCreator:p.sourceCreator,targetCreator:p.targetCreator,sourceIds:idList(a),targetIds:idList(b),mode:p.mode,reason:p.reason,citations:evidence,receipt:'AC-independent:'+p.id};admit(e);reverse(e);
  }
 }
 const targetNames=await readdir(root);
 if(targetNames.includes('targeted-fact-admission.json')){
  const lock=await read('targeted-fact-admission.json');
  for(const [f,h] of Object.entries(lock.files))if(sha(await readFile(new URL(f,root)))!==h)throw Error('AC targeted fact repair changed');
  const [p]=await read('targeted-fact-repair-panel.json'),[r]=await read('targeted-fact-ratings.json');
  if(r.id!==p.id||p.source!=="BOOK|2023|The Housemaid's Secret"||p.target!=='FILM|2019|기생충'||p.mode!=='mood'||!p.reason.includes('커피테이블'))throw Error('AC targeted repair not bound to prior development error');
  const a=exact(p.source),b=exact(p.target),checked=new Set((r.checked||[]).map(x=>typeof x==='string'?x:x.url));
  const citations=[{edition:p.source,...p.sourceEvidence},{edition:p.target,...p.targetEvidence}].map(({edition,url,label,anchor})=>({edition,source:url,label,anchor,facet:'mood',kind:'observed'}));
  if(r.grade==='strict'&&usable(a)&&usable(b)&&a.creator===p.sourceCreator&&b.creator===p.targetCreator&&idList(a).includes(p.sourceId)&&idList(b).includes(p.targetId)&&citations.every(e=>checked.has(e.source))){
   admit({id:p.id,source:p.source,target:p.target,sourceCreator:p.sourceCreator,targetCreator:p.targetCreator,sourceIds:idList(a),targetIds:idList(b),mode:p.mode,reason:p.reason,citations,receipt:'AC-targeted-fact:'+p.id});
  }
 }
 return [...out.values()];
}
