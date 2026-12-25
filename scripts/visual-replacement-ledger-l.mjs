/** Scoped exact VISUAL replacements for the next frozen 68 actual weak exposures.
 * Independent strict review of the exact proposed reason is mandatory.
 * Other modes and the v129 default have no access to this graph.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';
import {tuple} from './edition-evidence-ledger.mjs';
import {expandVisualLegacyKeys} from './visual-legacy-facts.mjs';
const d=new URL('../quality/visual-replacement-l/',import.meta.url),file=n=>new URL(n,d),read=n=>JSON.parse(fs.readFileSync(file(n))),sha=n=>createHash('sha256').update(fs.readFileSync(file(n))).digest('hex'),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const validId=id=>typeof id==='string'&&id&&!['undefined','catalog:undefined'].includes(id);
export async function visualReplacementLedgerL(data,blockedIds,hardBlockedIds=blockedIds){
 if(!fs.existsSync(file('frozen-manifest.json')))return {edges:[],holds:[],legacy:[],admitted:[]};
 const m=read('frozen-manifest.json');
 for(const [n,h] of Object.entries(m.files))if(sha(n)!==h)throw Error('Frozen L cohort changed '+n);
 const q=read('queue.json').flatMap(x=>x.rows),byRow=new Map(q.map(x=>[x.row,x]));
 if(q.length!==68||byRow.size!==68||m.seeds!==46||m.originalKUnresolved!==18)throw Error('L fixed denominator invalid');
 if(!fs.existsSync(file('admission.json')))return {edges:[],holds:[],legacy:[],admitted:[]};
 const admission=read('admission.json');
 if(admission.queueSha!==m.files['queue.json'])throw Error('Admission queue mismatch');
 const refs=new Map();for(const r of data){const k=tuple(r);refs.set(k,[...(refs.get(k)||[]),r]);}
 const normalizeTitle=title=>title.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
 const {cardTitleKey,referenceKey}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(new URL('../src/work-reference.js',import.meta.url),'utf8')+'\nexport {cardTitleKey,referenceKey}').toString('base64'));
 const canonical=cardTitleKey(data.filter(x=>!x.searchOnly));
 const verified=new Map(),providerOwners=new Map();
 for(const r of data)for(const id of [r.id,r.providerId].filter(Boolean)){if(!providerOwners.has(id))providerOwners.set(id,new Set());providerOwners.get(id).add(tuple(r));}
 // Re-key only within the L VISUAL edge graph. No database/catalog migration,
 // no edits to stable default IDs, archived records, or other mode ranking.
 for(const root of [new URL('../quality/visual-replacement-k/',import.meta.url),d]){
  const f=n=>new URL(n,root),r=n=>JSON.parse(fs.readFileSync(f(n))),h=n=>createHash('sha256').update(fs.readFileSync(f(n))).digest('hex');
  if(!fs.existsSync(f('identity-admission.json')))continue;
  const v=r('identity-admission.json');
  for(const p of v.panels){
   if(h(p.panel)!==p.panelSha||h(p.ratings)!==p.ratingsSha)throw Error('L identity panel mutated');
   const panel=r(p.panel),raw=r(p.ratings),rr=Array.isArray(raw)?raw:raw.results||raw.ratings;
   if(rr.length!==panel.length||new Set(rr.map(x=>x.id)).size!==panel.length||rr.some(x=>!panel.find(z=>z.id===x.id)))throw Error('K identity ratings mismatch');
   for(const x of panel){
    const verdict=rr.find(z=>z.id===x.id)?.grade;if(verdict!=='strict'&&verdict!=='pass')continue;
    const match=x.verifiedProviderId.match(/^anilist:(\d+)$/),wiki=x.verifiedProviderId.match(/^wikidata:(Q[1-9]\d*)$/),kind=x.edition.startsWith('MANGA|')?'manga':'anime';
    const canonicalURL=match&&new RegExp('^https://anilist\\.co/'+kind+'/'+match[1]+'(?:/|$)').test(x.url)||wiki&&new RegExp('^https://(?:www\\.)?wikidata\\.org/wiki/'+wiki[1]+'(?:$|[?#])').test(x.url);
    const r=refs.get(x.edition)||[];
    if(!canonicalURL||!x.creator||!x.claim||r.length!==1||r[0].directOnly||r[0].catalogStatus==='quarantined'||!r[0].creator||!r[0].posterUrl)continue;
    // A conflict with an existing external provider or another edition is
    // not an alias; defer it for separate catalog audit.
    if([r[0].id,r[0].providerId].filter(id=>id&&!id.startsWith('catalog:')).some(id=>id!==x.verifiedProviderId)||blockedIds.includes(x.verifiedProviderId)||(verified.has(x.edition)&&verified.get(x.edition).verifiedProviderId!==x.verifiedProviderId)||[...(providerOwners.get(x.verifiedProviderId)||[])].some(e=>e!==x.edition)||[...verified.values()].some(e=>e.verifiedProviderId===x.verifiedProviderId&&e.edition!==x.edition))continue;
    verified.set(x.edition,x);
   }
  }
 }
 const aliasFor=r=>['catalog',r.mediaType.toLowerCase(),[r.title,r.originalTitle].filter(Boolean).map(referenceKey).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0],['MANGA','BOOK'].includes(r.mediaType)?'series':r.year].join(':');
 const aliasOwners=new Map();for(const r of data){const id=aliasFor(r);if(!aliasOwners.has(id))aliasOwners.set(id,new Set());aliasOwners.get(id).add(tuple(r));}
 const localAliases=r=>[r.id,r.providerId,r.canonicalKey?'catalog:'+r.canonicalKey:null,aliasOwners.get(aliasFor(r))?.size===1?aliasFor(r):null,verified.get(tuple(r))?.verifiedProviderId].filter(validId);
 const identity=(ref,id)=>localAliases(ref).includes(id)||(!validId(id)&&verified.has(tuple(ref)));
 const eligibleRef=r=>r&&r.posterUrl&&r.creator&&localAliases(r).length>0&&(validId(r.id||r.providerId)||!!r.canonicalKey||verified.has(tuple(r))||aliasOwners.get(aliasFor(r))?.size===1)&&!r.directOnly&&r.catalogStatus!=='quarantined'&&![r.id,r.providerId].filter(Boolean).some(id=>blockedIds.includes(id));
 const eligibleSource=(r,id)=>r&&r.creator&&identity(r,id)&&r.catalogStatus!=='quarantined'&&![r.id,r.providerId,id].filter(validId).some(id=>hardBlockedIds.includes(id));
 const postFreezeExclusions=new Map();
 if(fs.existsSync(file('post-review-exclusions.json'))){
  const x=read('post-review-exclusions.json');
  if(sha(x.panel)!==x.panelSha256||sha(x.ratings)!==x.ratingsSha256)throw Error('L fresh review was altered');
  const panel=read(x.panel),ratings=read(x.ratings);
  if(!Array.isArray(panel)||!Array.isArray(ratings)||ratings.length!==panel.length||new Set(ratings.map(r=>r.id)).size!==panel.length)throw Error('L fresh review incomplete');
  for(const item of x.entries){
   const shot=panel.find(v=>v.id===item.slot),r=ratings.find(v=>v.id===item.slot);
   if(!shot||!r||!byRow.has(item.row)||!item.reason||['strict','pass'].includes(r.grade||r.verdict)||postFreezeExclusions.has(item.id))throw Error('L invalid post-freeze candidate hold '+item.id);
   postFreezeExclusions.set(item.id,{...item,shot});
  }
 }
 const sourceLinkQuarantine=new Map();
 if(fs.existsSync(file('receipt-quarantine.json'))){
  for(const x of read('receipt-quarantine.json').entries){
   if(sha(x.panel)!==x.panelSha256||sha(x.ratings)!==x.ratingsSha256||sourceLinkQuarantine.has(x.id)||!x.reason)throw Error('L source-link evidence altered');
   const card=read(x.panel).find(y=>y.id===x.id),grade=read(x.ratings).find(y=>y.id===x.id);
   if(!card||!grade||!['strict','pass'].includes(grade.grade||grade.verdict)||!card.aEvidence.some(z=>z.url===x.oldURL)||!grade.checked.includes(x.oldURL)||!grade.checked.includes(x.checkedCorrectionURL))throw Error('L source-link receipt mismatch '+x.id);
   sourceLinkQuarantine.set(x.id,x);
  }
 }
 const receipts=[],legacyAttest=[],seen=new Set(),decisions=new Map();
 for(const p of admission.panels){
  for(const [f,h] of [[p.panel,p.panelSha],[p.map,p.mapSha],[p.ratings,p.ratingsSha]])if(sha(f)!==h)throw Error('L independent panel/receipt mutated '+f);
  const panel=read(p.panel),map=read(p.map),raw=read(p.ratings),rr=Array.isArray(raw)?raw:raw.ratings||raw.results;
  if(!Array.isArray(rr)||rr.length!==panel.length||new Set(rr.map(x=>x.id)).size!==panel.length||rr.some(x=>!panel.find(y=>y.id===x.id)))throw Error('L rating scope mismatch '+p.ratings);
  for(const card of panel){
   const internal=map.find(x=>x.id===card.id),rating=rr.find(x=>x.id===card.id);
   if(!internal||!rating||seen.has(card.id))throw Error('L missing/duplicate independent record '+card.id);
   const {id,...shown}=card;if(hash(shown)!==internal.digest)throw Error('Reviewed L copy mismatch '+id);seen.add(id);
   const row=byRow.get(internal.row);if(!row||row.source!==card.source||row.sourceId!==card.sourceId)throw Error('L source changed '+id);
   if(!decisions.has(row.row))decisions.set(row.row,{row,legacy:[],candidates:[]});const z=decisions.get(row.row);
   const verdict=rating.grade||rating.verdict;
   if(internal.kind==='legacy'){
    if(row.oldTarget!==card.target||row.oldTargetId!==card.targetId||row.oldReason!==card.reason)throw Error('Legacy reason changed '+id);
    const oldVerdict={id,verdict,nonVisual:rating.nonVisual===true,reason:rating.reason||''};
    // Independently strict legacy reasons may be retained with bilateral
    // checked references when no better eligible candidate is returned.
    if(verdict==='strict'||verdict==='pass'){
     const checked=new Set(rating.checked||[]),a=card.aEvidence.filter(x=>checked.has(x.url)&&x.text&&x.anchor&&x.label),b=card.bEvidence.filter(x=>checked.has(x.url)&&x.text&&x.anchor&&x.label);
     const sa=refs.get(row.source)||[],tb=refs.get(row.oldTarget)||[];
     if(a.length&&b.length&&validId(row.sourceId)&&validId(row.oldTargetId)&&sa.length===1&&tb.length===1&&eligibleSource(sa[0],row.sourceId)&&eligibleRef(tb[0])&&identity(tb[0],row.oldTargetId)){
      oldVerdict.attested=true;
      const citations=[[row.source,a],[row.oldTarget,b]].flatMap(([edition,rr])=>rr.map(v=>({edition,facet:'form',source:v.url,label:v.label,kind:'observed'})));
      const key=[row.source,row.sourceId,row.oldTarget,row.oldTargetId,row.oldReason];for(const alias of new Set([row.sourceId,...localAliases(sa[0])]))legacyAttest.push([JSON.stringify([key[0],alias,key[2],key[3],key[4]]),{id,row:row.row,citations}]);
     }
    }
    z.legacy.push(oldVerdict);continue;
   }
   const a=internal.proposal;if(!a||a.row!==row.row||a.source!==row.source||a.sourceId!==row.sourceId||a.oldTarget!==row.oldTarget||a.oldTargetId!==row.oldTargetId||a.target!==card.target||a.targetId!==card.targetId||a.status!=='source-checked')throw Error('New candidate outside locked L row '+id);
   const displayed=a.bridge+'\n〈'+a.source.split('|').slice(2).join('|')+'〉 '+a.visualA.text+'\n〈'+a.target.split('|').slice(2).join('|')+'〉 '+a.visualB.text;
   if(displayed!==card.reason||card.aEvidence[0]?.url!==a.visualA.url||card.bEvidence[0]?.url!==a.visualB.url)throw Error('Candidate changed after review '+id);
   const reject=reason=>{z.candidates.push({id,verdict,target:a.target,rejected:reason});};
   if(verdict!=='strict'&&verdict!=='pass'){reject('independent strict not achieved');continue;}
   const badLink=sourceLinkQuarantine.get(id);
   if(badLink){if(badLink.row!==row.row||badLink.oldURL!==a.visualA.url)throw Error('L quarantine source mismatch '+id);reject('independent source-link correction: '+badLink.reason);continue;}

   const newer=postFreezeExclusions.get(id);
   if(newer){
    if(newer.row!==row.row||newer.shot.source!==card.source||newer.shot.target!==card.target||newer.shot.reason!==card.reason)throw Error('L post-review receipt mismatch '+id);
    reject('fresh review: '+newer.reason);continue;
   }

   const checked=new Set(rating.checked||[]);if(!card.aEvidence.some(v=>checked.has(v.url))||!card.bEvidence.some(v=>checked.has(v.url))){reject('independent bilateral source check missing');continue;}
   const repairedSource=verified.get(a.source),repairedTarget=verified.get(a.target);
   if((!validId(row.sourceId)&&!repairedSource)||(!validId(a.targetId)&&!repairedTarget)){reject('missing exact stable identity');continue;}
   const sa=refs.get(a.source)||[],tb=refs.get(a.target)||[];
   if(sa.length!==1||tb.length!==1||!eligibleSource(sa[0],row.sourceId)||!eligibleRef(tb[0])||!identity(tb[0],a.targetId)){reject('unresolved exact catalog identity or excluded work');continue;}
   if(!a.sourceIdentity?.url?.startsWith('https://')||!a.sourceIdentity.claim||!a.targetIdentity?.url?.startsWith('https://')||!a.targetIdentity.claim||!a.bridge?.trim())throw Error('Missing edition evidence '+id);
   for(const v of [a.visualA,a.visualB])if(!v?.url?.startsWith('https://')||!v.text?.trim()||!v.label?.trim()||!v.anchor?.trim())throw Error('Missing bilateral VISUAL technique '+id);
   const sourceTitle=a.source.split('|').slice(2).join('|'),targetTitle=a.target.split('|').slice(2).join('|');
   const prior=[...Object.values(row.priorNonvisual).flatMap(x=>x.ids.map(y=>y[1])),...row.visualDeck.map(x=>x[0]),row.source];
   if(prior.some(e=>canonical(e.split('|').slice(2).join('|'))===canonical(targetTitle))||normalizeTitle(sourceTitle)===normalizeTitle(targetTitle)){reject('already exposed or same title');continue;}
   const targetId=validId(a.targetId)?a.targetId:repairedTarget.verifiedProviderId;
   z.candidates.push({id,verdict,target:a.target,admitted:true,identityRepaired:!!(repairedSource||repairedTarget)});receipts.push({id,row:row.row,rowKey:JSON.stringify([row.source,row.sourceId,row.oldTarget,row.oldTargetId,row.oldReason]),target:a.target,targetId,visualA:a.visualA,visualB:a.visualB,bridge:a.bridge,sourceCreator:sa[0].creator,specialSource:!!(sa[0].directOnly||!sa[0].posterUrl),targetCreator:tb[0].creator,identityRepaired:!!(repairedSource||repairedTarget),targetIdentityVerified:!!repairedTarget,targetLocalAliasVerified:targetId===aliasFor(tb[0])&&aliasOwners.get(aliasFor(tb[0]))?.size===1,sourceAliases:localAliases(sa[0])});
  }
 }
 // A new pair outranks a weak row only when independently strict; an explicit
 // independently established non-visual/misrepresented legacy comparison
 // can abstain, but no mass deletion simply because no candidate was found.
 const edges=new Map(),holds=[];
 for(const r of receipts){
  const key=JSON.parse(r.rowKey);
  for(const id of new Set([key[1],...r.sourceAliases])){
   const k=JSON.stringify([key[0],id,key[2],key[3],key[4]]);
   if(!edges.has(k))edges.set(k,[]);
   if(!edges.get(k).some(x=>x.id===r.id))edges.get(k).push(r);
  }
 }
 for(const z of decisions.values()){
  const r=z.row;
  if(z.legacy.some(x=>x.verdict==='strict'||x.verdict==='pass'))continue;
  if(!z.legacy.some(x=>x.nonVisual||['contradiction','fail','fail-factual','wrong-identity'].includes(x.verdict)))continue;
  const key=JSON.stringify([r.source,r.sourceId,r.oldTarget,r.oldTargetId,r.oldReason]);
  const ref=refs.get(r.source)||[],sourceAliases=ref.length===1&&identity(ref[0],r.sourceId)?localAliases(ref[0]):[];
  for(const alias of new Set([r.sourceId,...sourceAliases]))holds.push([JSON.stringify([r.source,alias,r.oldTarget,r.oldTargetId,r.oldReason]),{row:r.row,why:'해당 연결의 시각 기법 근거가 확인되지 않았습니다. 다른 연결 방식도 살펴보세요.'}]);
 }
 const mapped=expandVisualLegacyKeys([...edges],data),held=expandVisualLegacyKeys(holds,data),legacy=expandVisualLegacyKeys(legacyAttest,data);
 return {edges:mapped,holds:held,legacy,admitted:receipts,decisions:[...decisions.values()].map(x=>({row:x.row.row,legacy:x.legacy,candidates:x.candidates}))};
}
