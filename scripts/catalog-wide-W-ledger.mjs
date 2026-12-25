import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root=new URL('../quality/catalog-wide-W/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,root),'utf8')),sha=x=>createHash('sha256').update(x).digest('hex');
const key=w=>[w.mediaType,w.year,w.title].join('|'),id=w=>w.id||w.providerId||(w.canonicalKey?'catalog:'+w.canonicalKey:null);
export async function catalogWideLedgerW(cases,excluded,old,v){
 const manifest=await read('research-frozen-manifest.json');for(const [f,h] of Object.entries(manifest.files))if(sha(await readFile(new URL(f,root)))!==h)throw Error('W frozen research panel changed '+f);
 const aliases=await read('identity-aliases.json'),known=new Map();for(const w of cases){const k=key(w);known.set(k,[...(known.get(k)||[]),w])}
 const exact=k=>{const a=known.get(k)||[];return a.length===1?a[0]:null};const safe=x=>x&&x!=='catalog:undefined'&&!excluded.includes(x);const getIds=e=>(aliases[e]||[]).filter(safe);
 const admitted=new Map(),scope=e=>JSON.stringify([e.source,e.target,e.mode]),prior=new Set(old.map(scope));const accept=e=>{if(prior.has(scope(e))||admitted.has(scope(e)))return;admitted.set(scope(e),e)};
 // Existing V direct-chip facts have already been independently reviewed.
 // Reuse them for the exact canonical edition too, without learning a new
 // alias for unrelated legacy reasons or changing the original V records.
 for(const row of v){const s=exact(row.source),t=exact(row.target);if(!s||!t||s.creator!==row.sourceCreator||t.creator!==row.targetCreator||t.directOnly||t.catalogStatus==='quarantined')continue;const sourceIds=getIds(row.source),targetIds=getIds(row.target);if(!sourceIds.length||!targetIds.length)continue;accept({...row,id:sha(row.id+'|W-canonical').slice(0,20),sourceIds,targetIds,receipt:'W-adopted-V:'+row.id});}
 const hold=new Set((await read('fixed-plan.json')).map(x=>x.source)),panels=[['panel-new-part1.json','ratings-new-part1.json'],['panel-new-idea.json','ratings-new-idea.json']];
 const research=Object.fromEntries(await Promise.all(['story','mood','idea'].map(async m=>[m,await read('cohort-'+m+'.json')]))),rows=await read('research-pool.json');if(rows.length!==556)throw Error('W research inventory changed');
 const assignments=new Map();for(const m of ['story','mood','idea']){
  const [p,g]=await Promise.all([read('proposals-'+m+'.json'),read('gaps-'+m+'.json')]);if(p.length+g.length!==research[m].length)throw Error('W research denominator changed '+m);
  for(const v of p){const k=v.source+'|'+m;if(assignments.has(k)||!research[m].some(r=>r.edition===v.source&&r.id===v.sourceId)||hold.has(v.source))throw Error('W cohort/source collision '+k);assignments.set(k,v)}
 }
 const allPanels=[];for(const [pFile,rFile] of panels){const p=await read(pFile),r=await read(rFile);if(p.length!==r.length||new Set(r.map(x=>x.id)).size!==p.length)throw Error('Incomplete W panel '+pFile);for(const x of p){const {id:rid,...rest}=x,proposal=assignments.get(x.source+'|'+x.mode);if(!proposal||JSON.stringify(proposal)!==JSON.stringify(rest))throw Error('W proposal differs from frozen panel '+rid);const vote=r.find(v=>v.id===rid);if(!vote)throw Error('Missing W rating '+rid);allPanels.push(x);if(vote.grade!=='strict'&&vote.grade!=='pass')continue;
  const a=exact(x.source),b=exact(x.target);if(!a||!b||a.creator!==x.sourceCreator||b.creator!==x.targetCreator||id(a)!==x.sourceId||id(b)!==x.targetId||a.directOnly||b.directOnly||a.catalogStatus==='quarantined'||b.catalogStatus==='quarantined'||!b.posterUrl||!safe(x.sourceId)||!safe(x.targetId)||x.source===x.target||[x.source,x.target].includes('MANGA|2015|From the Sky')){console.warn('W withheld exact candidate: '+x.id+' '+x.source+' | '+x.target);continue;}
  // A reviewer must have actually opened both specified source URLs. An
  // independently checked alternative must be explicitly admitted later.
  const checked=new Set(vote.checked||[]),proof=[{edition:x.source,source:x.sourceEvidence.url,label:x.sourceEvidence.label,anchor:x.sourceEvidence.anchor,facet:x.mode,kind:'observed'},{edition:x.target,source:x.targetEvidence.url,label:x.targetEvidence.label,anchor:x.targetEvidence.anchor,facet:x.mode,kind:'observed'}];
  if(!proof.every(c=>checked.has(c.source)&&/^https:\/\//.test(c.source)&&c.label&&c.anchor)||!x.reason.includes(a.title)||!x.reason.includes(b.title))continue;
  const sourceIds=[...new Set([...getIds(x.source),x.sourceId])],targetIds=[...new Set([...getIds(x.target),x.targetId])];if(!sourceIds.length||!targetIds.length)continue;
  const e={id:x.id,source:x.source,target:x.target,sourceIds,targetIds,sourceCreator:x.sourceCreator,targetCreator:x.targetCreator,mode:x.mode,reason:x.reason,citations:proof,receipt:'W-independent:'+x.id};accept(e);
  // The same explicitly named, bilateral scene comparison can be displayed
  // in the other direction with no new claims. Preserve original review ID;
  // do not count reverse as an independently adjudicated new comparison.
  if(!hold.has(x.target)&&x.reason.includes('〈'+a.title+'〉')&&x.reason.includes('〈'+b.title+'〉'))accept({...e,id:sha(e.id+'|W-reverse').slice(0,20),source:e.target,target:e.source,sourceIds:e.targetIds,targetIds:e.sourceIds,sourceCreator:e.targetCreator,targetCreator:e.sourceCreator,receipt:e.receipt+'|same-two-facts-reverse'});
 }}
 if(allPanels.length!==assignments.size||new Set(allPanels.map(x=>x.id)).size!==assignments.size)throw Error('W incomplete frozen proposal union');return [...admitted.values()];
}
