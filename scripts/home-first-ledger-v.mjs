/** First-view pilot: exact home-chip editions only. Admission requires a frozen
 * bilateral source comparison and separate strict review, never prose quality. */
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root=new URL('../quality/home-first-V/',import.meta.url),read=async name=>JSON.parse(await readFile(new URL(name,root),'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const modes=['discovery','story','mood','idea','visual','deep'];
export async function homeFirstLedgerV(refs,excluded){
 const manifest=await read('frozen-manifest.json');if(sha(await readFile(new URL('baseline-sequential.json',root)))!==manifest.baselineSha)throw Error('V baseline changed');
 for(const [name,hash] of Object.entries(manifest.proposalFiles))if(sha(await readFile(new URL(name,root)))!==hash)throw Error('V panel changed: '+name);
 const baseline=await read('baseline-sequential.json'),proposals=await read('proposals.json'),groups=['eva','parasite','her'],panels=await Promise.all(groups.map(async g=>({rows:await read('proposals-'+g+'.json'),ratings:await read('ratings-'+g+'.json')})));
 if(proposals.length!==18||baseline.length!==18||new Set(proposals.map(x=>x.seed+'|'+x.mode)).size!==18||JSON.stringify(proposals)!==JSON.stringify(panels.flatMap(x=>x.rows)))throw Error('V fixed denominator failure');
 const repaired=await read('repairs-eva.json');panels.push({rows:repaired,ratings:await read('ratings-repairs-eva.json')});
 const final=await read('repairs-final-panel.json');
 const expectedFinal=[...(await read('repairs-parasite.json')),...(await read('repairs-her.json')),...(await read('repairs-eva2.json'))];if(JSON.stringify(final)!==JSON.stringify(expectedFinal))throw Error('V final repair panel changed');
 panels.push({rows:final,ratings:await read('ratings-repairs-final.json')});
 const actualPanel=await read('panel-actual.json'),actualRatings=await read('ratings-actual.json'),actualProof=await read('frozen-candidate-sequential.json'),postActual=await read('post-actual-repair.json');
 if(actualPanel.length!==18||actualRatings.length!==18||actualProof.length!==18||new Set(actualRatings.map(x=>x.id)).size!==18)throw Error('V actual first-slot review denominator changed');
 for(const slot of actualPanel){const observed=actualProof.find(x=>x.seed===slot.sourceId&&x.mode===slot.mode),first=observed?.response.items[0];if(!first||slot.target!==keyActual(first)||slot.targetId!==first.id||slot.reason!==first.reason||JSON.stringify(slot.sources)!==JSON.stringify(first.reasonEvidence?.citations||[]))throw Error('V actual frozen receipt mismatch '+slot.id);}
 panels.push({rows:postActual,ratings:await read('ratings-post-actual-repair.json')});
 const finalManifest=await read('final-frozen-manifest.json');for(const [file,hash] of Object.entries(finalManifest.files))if(sha(await readFile(new URL(file,root)))!==hash)throw Error('V final independent review file changed '+file);
 function keyActual(w){return [w.mediaType,w.year,w.title].join('|');}
 const chosen=new Map(),all=new Map(),key=w=>[w.mediaType,w.year,w.title].join('|');
 for(const {rows,ratings} of panels){
  if(!ratings.length)continue;if(rows.length!==ratings.length||new Set(ratings.map(x=>x.id)).size!==rows.length)throw Error('V incomplete independent judgments');
  for(const row of rows){
   const vote=ratings.find(x=>x.id===row.id);if(!vote)throw Error('V missing vote '+row.id);
   const k=row.seed+'|'+row.mode;if(row.priorId&&(!all.has(row.priorId)||all.get(row.priorId)!==k))throw Error('V repair identity mismatch '+row.id);all.set(row.id,k);
   if(vote.grade!=='strict'&&vote.grade!=='pass')continue;
   const s=refs.filter(x=>key(x)===row.source),t=refs.filter(x=>key(x)===row.target),proof=baseline.find(x=>x.seed===row.seed&&x.mode===row.mode);
   if(s.length!==1||t.length!==1||!proof||proof.request.work.id!==row.seed||row.sourceIds.length!==1||row.sourceIds[0]!==row.seed||!modes.includes(row.mode)||s[0].creator!==row.sourceCreator||t[0].creator!==row.targetCreator||row.target===row.source||t[0].directOnly||t[0].catalogStatus==='quarantined'||!t[0].posterUrl||row.targetIds.some(id=>!id||id==='catalog:undefined'||excluded.includes(id))||!row.targetIds.length||row.mode==='deep'&&s[0].mediaType===t[0].mediaType||row.mode==='visual'&&[s[0],t[0]].some(w=>w.mediaType==='BOOK'))throw Error('V exact edition / craft guard '+row.id);
   const known=new Set([t[0].id,t[0].providerId,t[0].canonicalKey&&'catalog:'+t[0].canonicalKey,t[0].canonicalKey&&['BOOK','MANGA'].includes(t[0].mediaType)&&'catalog:'+t[0].canonicalKey.replace(/:[^:]+$/,':series'),...baseline.flatMap(x=>x.response.items).filter(w=>key(w)===row.target&&w.creator===row.targetCreator).map(w=>w.id)].filter(Boolean));
   if(row.targetIds.some(id=>!known.has(id)))throw Error('V unobserved candidate ID '+row.id);
   const checked=new Set(vote.checked||[]);let citations=row.citations.filter(c=>checked.has(c.source));
   // Independent examiner opened the chapter PDF (same publisher/chapter,
   // same figure 1.3); use the exact verified working document instead.
   if(row.id==='d5cc038a0bb4f607f7b7'){
    const url='https://www.stockholmuniversitypress.se/en/chapters/65/files/be9ebb17-7dd3-4f65-82ef-1ef99cc3d6ca.pdf#page=15';const citation=row.citations.find(x=>x.edition===row.source);if(checked.has(url)&&citation)citations=[{...citation,source:url},...citations];
   }
   if(![row.source,row.target].every(ed=>citations.some(c=>c.edition===ed&&c.source?.startsWith('https://')&&c.label&&c.anchor&&c.kind==='observed'))||!row.reason?.includes('〈')||!row.reason.includes(s[0].title)||!row.reason.includes(t[0].title))throw Error('V strict but bilateral checked links missing '+row.id);
   chosen.set(k,{...row,citations,receipt:'V-independent:'+row.id});
  }
 }
 // A subsequent independent actual-card judgment can veto an earlier
 // proposal. A partial receives no retrospective credit: only the narrowly
 // corrected copy with a separate strict review may remain admitted.
 for(const [k,e] of chosen){const slot=actualPanel.find(x=>x.sourceId===e.seed&&x.mode===e.mode&&x.target===e.target);if(!slot)throw Error('V candidate absent from frozen actual panel: '+k);const v=actualRatings.find(x=>x.id===slot.id);if(!v)throw Error('V missing actual rating');if(v.grade==='strict'||v.grade==='pass'){if(e.reason!==slot.reason)throw Error('V strict actual reason changed '+k);continue;}if(v.grade==='partial'&&e.actualReviewId===slot.id&&e.priorId&&e.reason!==slot.reason)continue;chosen.delete(k);}
 return [...chosen.values()];
}
