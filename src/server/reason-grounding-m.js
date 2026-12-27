// Default-only verified reason layer. Separate evidence from candidate scores,
// avoid title-family/adaptation leakage, and leave the preview graph isolated.
const reasonModeM=payload=>payload.scope==='discovery'?'discovery':['story','mood','idea','visual','deep'].includes(payload.mode)?payload.mode:'deep';
const modeLabelM={deep:'매체를 건너 잇는 구조',story:'사건 전개와 인물의 선택',mood:'정서와 여운',idea:'가치와 질문',visual:'영상·작화·화면 구성',discovery:'새롭게 발견할 구체적인 지점'};
const reasonMIndex=new Map();for(const edge of VERIFIED_REASONS_M){const k=JSON.stringify([edge.source,edge.mode]);if(!reasonMIndex.has(k))reasonMIndex.set(k,[]);reasonMIndex.get(k).push(edge);}
const creatorKeyM=x=>String(x||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
function matchesReasonIdentityM(w,edition,ids,creator){return !!w?.id&&ids.includes(w.id)&&editionKey(w)===edition&&creatorKeyM(w.creator)===creatorKeyM(creator)&&!CATALOG_NON_WORK_IDS.has(w.id);}
function exactReasonEdgesM(source,mode){
 const k=editionKey(source);let edges=(reasonMIndex.get(JSON.stringify([k,mode]))||[]);
 if(mode==='discovery'){
  // Discovery uses an already checked distinct lens rather than asserting
  // obscurity from a title. Actual seen/recognition gates stay in the ranker.
  const seen=new Set(edges.map(e=>e.target));edges=[...edges];
  for(const m of ['story','mood','idea','visual','deep'])for(const e of reasonMIndex.get(JSON.stringify([k,m]))||[]){if(seen.has(e.target))continue;seen.add(e.target);edges.push({...e,mode:'discovery',discoveryFrom:m,reason:'발견의 단서 ('+modeLabelM[m]+') · '+e.reason});}
 }
 return edges.filter(e=>matchesReasonIdentityM(source,e.source,e.sourceIds,e.sourceCreator)&&(!['evangelion','parasite','her'].includes(source.id)||!(/^[WXY]-/.test(e.receipt||'')))&&(['evangelion','parasite','her'].includes(source.id)||!MISSING_COVERAGE_X.has(k)||!REASON_HOLDS_X.has(e.id)));
}
function exactReasonM(source,target,mode){return exactReasonEdgesM(source,mode).find(e=>matchesReasonIdentityM(target,e.target,e.targetIds,e.targetCreator)&&allowsScopedClaimH(source,target,e.discoveryFrom||mode,e.reason)&&!v130DisprovenSourceText(e.reason))||null;}
// V pilot is limited to exact first-view chip IDs and explicitly reviewed mode pairs.
const isHomeFirstProofV=p=>!!p?.receipt?.startsWith('V-independent:')&&!p.discoveryFrom;
function homeFirstEdgesV(source,mode){return exactReasonEdgesM(source,mode).filter(isHomeFirstProofV);}
// W admits only an existing, independently checked exact relation. It does
// not treat an individual facet, polished prose or a topic tag as a pair.
function catalogProofW(p){
 if(!p||!p.receipt||!p.citations?.length||!p.reason?.trim())return false;
 if(![p.source,p.target].every(ed=>p.citations.some(c=>c.edition===ed&&/^https:\/\//.test(c.source||'')&&c.label)))return false;
 const facet=p.discoveryFrom||p.mode;
 if(facet==='deep'&&p.source.split('|')[0]===p.target.split('|')[0])return false;
 if(facet==='visual'){
  if(![p.source,p.target].every(ed=>p.citations.some(c=>c.edition===ed&&['form','supplement'].includes(c.facet)&&c.kind==='observed')))return false;
  // A prose image is not cinematography. Only an explicit physical artwork,
  // cover/page/illustration of a book may be a VISUAL comparison.
  for(const ed of [p.source,p.target].filter(x=>x.startsWith('BOOK|'))){
   // A physical photograph mounted in an identified book is visual form,
   // but a prose mention of a photo is not. Require the actual artifact in
   // that BOOK's independently checked observed-form source anchor.
   const mounted=p.citations.some(c=>c.edition===ed&&c.facet==='form'&&c.kind==='observed'&&/원본 인화 사진|장착 인화 사진|mounted photographs/i.test(c.anchor||''))&&/사진.{0,20}(?:책에 붙|지면에 붙|붙여)|(?:책에 붙|지면에 붙).{0,20}사진/.test(p.reason);
   if(!mounted&&!/표지|삽화|도판|인쇄|판면|페이지|지면|그림|지도|판화/.test(p.reason))return false;
  }
 }
 return true;
}

function exactReasonCandidatesM(source,mode){
 const picked=new Map();for(const edge of exactReasonEdgesM(source,mode)){
  const normal=publicCandidates.find(w=>matchesReasonIdentityM(w,edge.target,edge.targetIds,edge.targetCreator));
  const refs=WORK_REFERENCES.filter(w=>editionKey(w)===edge.target&&creatorKeyM(w.creator)===creatorKeyM(edge.targetCreator));
  if(refs.length!==1)continue;const ref=refs[0];if(ref.directOnly||ref.catalogStatus==='quarantined')continue;
  const candidateId=[ref.id,ref.providerId,ref.canonicalKey?'catalog:'+ref.canonicalKey:null].find(id=>id&&edge.targetIds.includes(id)&&!CATALOG_NON_WORK_IDS.has(id));
  const work=normal||candidateId&&{...ref,id:candidateId,description:ref.description||ref.editorialIntro,source:'검수 카탈로그',editionVerified:ref.mediaType==='BOOK'};
  if(!work||!recommendationReady(work)||!exactReasonM(source,work,mode))continue;
  if(!picked.has(cardKey(work.title)))picked.set(cardKey(work.title),work);
 }
 return [...picked.values()];
}
// Use a bounded, opaque history token for the legacy ranking/duplicate logic;
// do not leak previously unsupported sentences as a public explanation.
const reasonTokenM=reason=>'rk1:'+stableHash(String(reason)).toString(16)+':'+stableHash('reason-m|'+String(reason)).toString(16)+':'+String(reason).length;
const reasonWasSeenM=(set,reason)=>!!set&&(set.has(reason)||set.has(reasonTokenM(reason)));
// These are the existing independently researched edition facts, NOT a
// validated relationship. Only an exact current identity can display them.
const reasonFacetIdentityM=new Map();for(const r of WORK_REFERENCES){const k=editionKey(r),arr=reasonFacetIdentityM.get(k)||[];arr.push(r);reasonFacetIdentityM.set(k,arr);}
let reasonPublicIdentityM;
function knownReasonIdentityM(w){
 const k=editionKey(w),entries=reasonFacetIdentityM.get(k)||[];if(entries.length!==1)return false;
 const ref=entries[0];if(ref.directOnly||ref.catalogStatus==='quarantined'||creatorKeyM(w.creator)!==creatorKeyM(ref.creator))return null;
 const ids=[ref.id,ref.providerId,ref.canonicalKey?'catalog:'+ref.canonicalKey:null].filter(Boolean);
 reasonPublicIdentityM||=new Map(publicCandidates.map(x=>[x.id,[editionKey(x),creatorKeyM(x.creator)]]));const known=reasonPublicIdentityM.get(w.id);
 const reviewedAlias=VERIFIED_REASONS_M.some(e=>!isHomeFirstProofV(e)&&!(/^[WXY]-/.test(e.receipt||''))&&(e.source===k&&e.sourceIds.includes(w.id)&&creatorKeyM(e.sourceCreator)===creatorKeyM(ref.creator)||e.target===k&&e.targetIds.includes(w.id)&&creatorKeyM(e.targetCreator)===creatorKeyM(ref.creator)));
 if(!ids.includes(w.id)&&!(known?.[0]===k&&known?.[1]===creatorKeyM(ref.creator))&&!reviewedAlias)return null;
 if(CATALOG_NON_WORK_IDS.has(w.id)||w.id==='catalog:undefined')return null;
 return true;
}
function facetRecordM(w){return knownReasonIdentityM(w)&&!v130QuarantinedLegacy.has(editionKey(w))?INDEPENDENT_V130.get(editionKey(w))||null:null;}
function facetLeadsM(a,b,mode){
 if(!allowsScopedClaimH(a,b,mode))return null;const left=facetRecordM(a),right=facetRecordM(b);if(!left||!right)return null;
 // A sourced typed relationship is a useful proposal, but until pair-level
 // adjudication it is still a lead. Never promote the typed label itself.
 const checked=mode==='deep'?deepExactProofV130(a,b):independentFacetProof(a,b,mode)||typedFacetProofV130(a,b,mode);
 let field=mode==='visual'?'form':mode;
 if(mode==='deep')field='story';
 if(mode==='discovery')field=checked?.fields?.[0]||({story:'story',idea:'idea',mood:'mood',visual:'form'})[checked?.tag]||'story';
 if(!['story','mood','idea','form'].includes(field))return null;
 const fixed=(w,f)=>{const change=REASON_FACT_CORRECTIONS_M.get(editionKey(w)+'|'+field);return change&&f?.text===change.old?{...f,text:change.replacement,url:change.url,label:change.label}:f};
 const x=fixed(a,left[field]),y=fixed(b,right[field]),factual=v=>v?.text&&v?.url?.startsWith('https://')&&['observed','inference'].includes(v.kind)&&!v130DisprovenSourceText(v.text);
 const knownWrongForm=(w,f)=>{
  const k=editionKey(w),url=f.url,text=f.text;
  return k==='FILM|1968|2001 스페이스 오디세이'&&/교차|수천 년/.test(text)||k==='FILM|2006|칠드런 오브 맨'&&/연속해서 촬영|한 번에 촬영|단 한 번/.test(text)||k.includes('타코피')&&/TV 애니메이션/.test(text)||/laputa015|majo015|chihiro003|nausicaa015/.test(url)||k.includes('유리 가면')&&/다섯 배우/.test(text);
 };
 if(!factual(x)||!factual(y)||x.text===y.text||!allowsScopedClaimH(a,b,mode,x.text+' '+y.text))return null;
 if(field==='form'){
  // Narrative prose, chronology and POV shifts are not pictorial technique.
  if(x.kind!=='observed'||y.kind!=='observed'||knownWrongForm(a,x)||knownWrongForm(b,y)||!presentForm(a,'form',x.text)||!presentForm(b,'form',y.text))return null;
  for(const [w,f] of [[a,x],[b,y]])if((w.media_type||w.mediaType)==='BOOK'&&!/표지|삽화|도판|인쇄된 그림|실제 지면/.test(f.text))return null;
 }
 const al='〈'+a.title+'〉 '+(x.kind==='inference'?'해석 단서: ':'')+x.text,bl='〈'+b.title+'〉 '+(y.kind==='inference'?'해석 단서: ':'')+y.text;
 return {reason:'연결 적합성은 미검증이에요. 기존 '+modeLabelM[mode]+' 출처 조사에서 찾은 비교용 단서입니다.\n'+al+'\n'+bl,citations:[[a,x],[b,y]].map(([w,v])=>({edition:editionKey(w),source:v.url,label:v.label,facet:field,kind:v.kind}))};
}
// R: do not erase a concrete earlier comparison merely because it has not
// yet earned independent source attestation. A hypothesis is distinct from
// verified proof and must correspond to edition-bounded editorial material.
// AD development fact-scope gate; prior independent AC audit found these
// exact statements false or unsupported. Do not infer a different relation
// simply by replacing a number. Preview remains separate.
function knownLegacyErrorAD(a,b,reason) {
 const keys=[editionKey(a),editionKey(b)];
 const both=(x,y)=>keys.includes(x)&&keys.includes(y);
 return keys.includes('ANIME|2026|장송의 프리렌 2기')&&/페른의 생일 선물/.test(reason)
 ||keys.includes('ANIME|2019|Sora no Aosa wo Shiru Hito yo')&&/열일곱 살의 자신/.test(reason)
 ||both('FILM|2014|위플래쉬','BOOK|1868|작은 아씨들')&&/출판사가 요구한 결말/.test(reason)
 ||both('FILM|1997|가타카','ANIME|1988|건버스터')&&/합쳐지려면 선배가 먼저 후배에게 약한 모습을/.test(reason)
 ||keys.includes('FILM|1999|어스')&&/유모를 하루 만에 다른 나라 사람/.test(reason);
}
function legacyHypothesisM(a,b,mode,reason,basis){
 if(knownLegacyErrorAD(a,b,reason))return null;
 // AE prior independently contradicted S.S.S. legacy statement. Production I.G official story starts with linked suicides, not serial arrests.
 if([a,b].some(w=>editionKey(w)==='ANIME|2006|공각기동대 S.A.C. Solid State Society')&&/범인을 한 명씩 붙잡을 때마다/.test(reason||''))return null;
 if(!reason?.trim()||reason.length<28||!['pair','scene','parallel'].includes(basis)||!knownReasonIdentityM(a)||!knownReasonIdentityM(b)||!v130TrustsLegacy(a,b,mode)||!allowsScopedClaimH(a,b,mode,reason)||v130DisprovenSourceText(reason))return null;
 if([a,b].some(w=>editionKey(w)==='BOOK|1818|프랑켄슈타인'&&w.id==='openlibrary:/works/OL26860869W'))return null;
 if([a,b].some(w=>editionKey(w)==='ANIME|2026|장송의 프리렌 2기')&&/평생|십 년|10년/.test(reason))return null;
 if(Object.values(themeQuestions).some(q=>reason.includes(q))||/두 작품에서.*의 의미는 어떻게 달라질까요/.test(reason)||reason.includes(' / '))return null;
 // Never revive a directly disproven factual statement in a legacy hypothesis.
 if([...REASON_FACT_CORRECTIONS_M.values()].some(x=>reason.includes(x.old))||/가족들은 서로에게 분노|메구리(?:가|는|에게)|같은 시각에 태어난 아이들|물고기를 잡지 못한 채 빈 배로|오랜만에 같은 날 죽|수천 년을 건너뛰/.test(reason))return null;
 const l=motifDetails(a),r=motifDetails(b);if(!l||!r)return null;
 const direct=sharedScene(a,b,mode==='discovery'?'deep':mode),motif=motifLink(a,b,mode),rel=relatedObservation(a,b,mode),cross=(a.media_type||a.mediaType)!==(b.media_type||b.mediaType);
 if(mode==='deep'&&!cross)return null;
 // VISUAL has a higher standard: not the story's setting or a prose image.
 // Legacy craft hypotheses must have genuine bilateral form signals and an
 // explicit formal comparison in the old sentence. No novel prose filler.
 if(mode==='visual'){
  if([a,b].some(w=>(w.media_type||w.mediaType)==='BOOK'))return null;
  const p=typedFacetProofV130(a,b,'visual')||editorialVisualH(a,b);
  if(!p?.citations?.length||!/카메라|화면|컷|클로즈업|프레임|작화|렌즈|구도|색채|조명|실루엣|롱테이크|쇼트|숏/.test(reason))return null;
 }
 const directMatch=direct?.[0]===mode,motifMatch=motif?.[0]===mode,relatedMatch=rel?.priority>=1;
 const specificMode=['deep','discovery'].includes(mode)||directMatch||motifMatch||relatedMatch;
 if(!specificMode&&mode==='visual')return null;
 const exactLine=pairLine(a,b)||comparisonFor(a,b);
 if(basis==='pair'&&exactLine===reason)return {reason,basis:'editorial-pair-hypothesis',modeFit:specificMode};
 if(basis==='scene'&&direct?.[2]===reason)return {reason,basis:'edition-scene-hypothesis',modeFit:specificMode};
 // For a parallel, require full distinct observations on both sides, not a
 // repeated source noun, title-only association, or generic trailing question.
 if(basis==='parallel')for(const x of Object.keys(l))for(const y of Object.keys(r)){
  if(motifGroups[x][0]!==motifGroups[y][0]||mode==='visual'&&motifGroups[x][1]!==mode&&motifGroups[y][1]!==mode)continue;
  const first=parallels.get(x)?.get(linkIdentity(a)),second=parallels.get(y)?.get(linkIdentity(b));
  if(first&&second&&first.length>=14&&second.length>=14&&first!==second&&reason===first+'. '+second+'.')return {reason,basis:'bilateral-observation-hypothesis',modeFit:specificMode};
 }
 return null;
}
function prospectiveHypothesisM(source,item,mode){
 const w=item.work,exact=pairLine(source,w)||comparisonFor(source,w);if(exact&&legacyHypothesisM(source,w,mode,exact,'pair'))return true;
 const direct=sharedScene(source,w,mode==='discovery'?'deep':mode);if(direct?.[2]&&legacyHypothesisM(source,w,mode,direct[2],'scene'))return true;
 const r=item.related;if(r&&legacyHypothesisM(source,w,mode,r.a+'. '+r.b+'.','parallel'))return true;
 if(item.motif){const p=parallelReading(item.motif,new Set());if(p&&legacyHypothesisM(source,w,mode,p,'parallel'))return true;}
 return false;
}
// AV: reviewed reference provenance is not an exact selected-edition or
// fully verified relationship. Exact pair/receipt only; never change ranking.
const qualificationLabelsAV={'reference-edition':'참조 판본 자료 확인 · 선택 인쇄판 미확인','identity-review':'정확 판본 검토 중','connection-review':'자료 단서 · 연결 검토 중'};
const matchQualificationIdentityAV=(source,target,mode,e)=>e.mode===mode&&e.source===editionKey(source)&&e.target===editionKey(target)&&e.sourceId===source.id&&e.targetId===target.id&&e.sourceCreator===source.creator&&e.targetCreator===target.creator;
function qualificationAV(source,target,mode,proof){return proof&&QUALIFIED_AV.entries.find(q=>q.receipt===proof.receipt&&matchQualificationIdentityAV(source,target,mode,q))||null;}
function qualificationViewAV(q){return {status:q.qualifiedStatus,label:qualificationLabelsAV[q.qualifiedStatus],note:q.note};}
// AZ: correct the independently observed personal name only on the exact
// 2016 television edition's already-rendered facts. Keep ranking, old tokens,
// provider key, and other names (미우라/미우치) unchanged.
const isMihaneWorkAZ=w=>!!w&&editionKey(w)===FACTUAL_SAFETY_AZ.mihane.source&&w.id===FACTUAL_SAFETY_AZ.mihane.sourceId&&w.creator===FACTUAL_SAFETY_AZ.mihane.sourceCreator;
const mihaneNameAZ=text=>typeof text==='string'?text.replace(/미우(?=는|은|가|이|를|을|의|와|과|에게|도|만|에서|로|[\s.,:;!?·'”’]|$)/gu,'미하네'):text;
function azNameCitations(citations){const current=citations||[];return [...current,...FACTUAL_SAFETY_AZ.mihane.nameCites.filter(c=>!current.some(x=>x.source===c.source))];}
function azNameProof(source,target,proof){if(!proof||!(isMihaneWorkAZ(source)||isMihaneWorkAZ(target)))return proof;const reason=mihaneNameAZ(proof.reason),fact=mihaneNameAZ(proof.fact);if(reason===proof.reason&&fact===proof.fact)return proof;return {...proof,reason,...(proof.fact!==undefined?{fact}:{}),citations:azNameCitations(proof.citations)};}
const isFlagWorkBB=w=>!!w&&editionKey(w)===FACTUAL_SAFETY_BB.flag.scope.edition&&w.id===FACTUAL_SAFETY_BB.flag.scope.sourceId&&w.creator===FACTUAL_SAFETY_BB.flag.scope.creator;
function flagTextBB(text){if(typeof text!=='string')return text;for(const x of FACTUAL_SAFETY_BB.flag.replacements)text=text.replaceAll(x.from,x.to);return text;}
function flagCitationsBB(citations){const c=citations||[];return [...c,...FACTUAL_SAFETY_BB.flag.flagCitations.filter(v=>!c.some(x=>x.source===v.source))];}
function flagProofBB(source,target,proof){if(!proof||!(isFlagWorkBB(source)||isFlagWorkBB(target)))return proof;const reason=flagTextBB(proof.reason),fact=flagTextBB(proof.fact);if(proof.reason===reason&&proof.fact===fact)return proof;
 const approved=proof.receipt==='AS-independent:AS-B-199-467'&&isFlagWorkBB(source)&&target?.id==='catalog:anime:목소리의형태:2016'&&editionKey(target)==='ANIME|2016|목소리의 형태'&&target.creator==='야마다 나오코';
 return {...proof,reason,...(proof.fact!==undefined?{fact}:{}),citations:flagCitationsBB(proof.citations),...(!approved&&!proof.qualification?{qualification:{status:'connection-review',label:qualificationLabelsAV['connection-review'],note:'미래를 보는 능력이 주인공에게만 있다는 사실 오류를 바로잡았습니다. 이 연결은 추가 검토 중입니다.'}}:{})};}
// BD: exact prior choice identity/receipt/literal, no ranking or token changes.
// Qualification is shown only for the already-existing source-only choice.
function bdChoiceView(source,saved,mode,c){
 if(!c.sourceOnly)return c;
 const r=[...FACTUAL_SAFETY_BD.choices,...FACTUAL_SAFETY_BF.choices].find(x=>x.mode===mode&&x.source===editionKey(source)&&x.source===editionKey(saved)&&source.id===x.sourceId&&saved.id===x.sourceId&&c.savedId===x.sourceId&&source.creator===x.sourceCreator&&saved.creator===x.sourceCreator&&c.observationId===x.observationId&&c.observation===x.oldObservation&&c.sourceObservationProof?.receipt===x.receipt&&JSON.stringify(c.sourceObservationProof)===JSON.stringify(x.oldProof));
 return r?{...c,observation:r.observation,sourceObservationProof:r.newProof}:c;
}
function bdPairProof(source,target,mode,p){
 const r=FACTUAL_SAFETY_BD.pair;
 return p&&p.receipt===r.receipt&&p.reason===r.oldReason&&matchQualificationIdentityAV(source,target,mode,r)?{...p,reason:r.reason,citations:r.citations}:p;
}
function bnPairProof(source,target,mode,proof){const r=EVIDENCE_BN.repair;return proof&&r&&mode===r.mode&&editionKey(source)===r.source&&source.id===r.sourceId&&source.creator===r.sourceCreator&&editionKey(target)===r.target&&target.id===r.targetId&&target.creator===r.targetCreator&&proof.receipt===r.receipt&&proof.reason===r.oldReason?{...proof,reason:r.reason}:proof;}
function bqPairProof(source,target,mode,proof){const r=proof&&EVIDENCE_BQ.repairs.find(r=>mode===r.mode&&editionKey(source)===r.source&&source.id===r.sourceId&&source.creator===r.sourceCreator&&editionKey(target)===r.target&&target.id===r.targetId&&target.creator===r.targetCreator&&proof.receipt===r.receipt&&proof.reason===r.oldReason);return r?{...proof,reason:r.reason,citations:r.citations}:proof;}
const sameBSIdentity=(source,target,mode,r)=>mode===r.mode&&source.id===r.sourceId&&source.creator===r.sourceCreator&&editionKey(source)===r.source&&target.id===r.targetId&&target.creator===r.targetCreator&&editionKey(target)===r.target;
function bsPairProof(source,target,mode,proof){const r=proof&&EVIDENCE_BS.repairs.find(r=>r.action!=='suppress-false-copy'&&sameBSIdentity(source,target,mode,r)&&proof.receipt===r.oldReceipt&&proof.reason===r.oldReason);return r?{...proof,reason:r.reason,citations:r.citations}:proof;}
function qualifiedProofViewAV(source,target,mode,proof){return bsPairProof(source,target,mode,bqPairProof(source,target,mode,bnPairProof(source,target,mode,bdPairProof(source,target,mode,flagProofBB(source,target,azNameProof(source,target,qualifiedOriginalProofAV(source,target,mode,proof)))))));}
function qualifiedOriginalProofAV(source,target,mode,proof){
 const q=qualificationAV(source,target,mode,proof);if(!q)return {reason:proof.reason,receipt:proof.receipt,citations:proof.citations};
 const citations=proof.citations.map(c=>{const r=q.citationChanges.find(x=>x.edition===c.edition&&x.originalURL===c.source);return r?{...c,source:r.approvedURL,label:r.label,...(c.anchor?{anchor:r.anchor}:{})}:c;});
 return {reason:proof.reason===q.reason?q.revisedReason:proof.reason,receipt:proof.receipt,citations,qualification:qualificationViewAV(q)};
}
function safeFactItemBS(source,item,mode){if(!item?.reasonEvidence)return item;const r=EVIDENCE_BS.repairs.find(r=>sameBSIdentity(source,item,mode,r)&&item.reason===r.oldReason&&item.reasonEvidence.status===r.oldStatus&&(item.reasonEvidence.receipt??null)===(r.oldReceipt??null));if(!r)return item;if(r.action==='suppress-false-copy')return {...item,reason:r.reason,connectionBasis:'pending-reason',reasonEvidence:{status:'needs-review',mode,citations:[]}};return {...item,reason:r.reason,reasonEvidence:{...item.reasonEvidence,citations:r.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};}
// CD: exact prior hypothesis only; the citations establish two facts, not a recommendation relationship.
function safeFactItemCD(source,item,mode){const f=EVIDENCE_CD.factual181;if(!f||!item?.reasonEvidence||mode!==f.mode||editionKey(source)!==f.source||source.id!==f.sourceId||source.creator!==f.sourceCreator||editionKey(item)!==f.target||item.id!==f.targetId||item.creator!==f.targetCreator||item.reason!==f.oldReason||item.reasonEvidence.status!==f.oldStatus||item.reasonEvidence.receipt)return item;return {...item,reason:f.reason,connectionBasis:'pending-reason',reasonEvidence:{status:f.replacementStatus,mode,citations:f.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};}
function attachVerifiedReasonM(source,item,mode,ac=false){const verified=safeFactItemCD(source,safeFactItemBS(source,safeFactItemBB(source,azNameItem(source,attachVerifiedOriginalReasonM(source,item,mode,ac)),mode),mode),mode);if(!verified)return verified;const {_deckCJReceipt,...out}=verified;return out;}
function safeFactItemBB(source,item,mode){
 if(!item)return item;const reason0=item.reason;if(typeof reason0!=='string')return item;
 // Source-bound repeated false hypotheses are not user taste. Never reuse
 // the wrong film, coercive encounter or unsupported cross-work analogy.
 const matches=FACTUAL_SAFETY_BB.repairs.find(x=>source.id===x.sourceId&&editionKey(source)===x.source&&source.creator===x.sourceCreator&&reason0.includes(x.falsePhrase));
 if(matches){const exact=matchQualificationIdentityAV(source,item,mode,matches)&&reason0===matches.oldReason;const reason=exact?matches.revisedReason:matches.sourceFact+' 〈'+item.title+'〉과의 구체적인 연결은 아직 검토 중입니다.';const citations=matches.citations.filter(c=>exact||c.edition===matches.source).map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}));return {...item,reason,connectionBasis:'qualified-reference',reasonEvidence:{status:matches.qualifiedStatus,mode,qualification:qualificationViewAV(matches),citations}};}
 if(!(isFlagWorkBB(source)||isFlagWorkBB(item)))return item;const reason=flagTextBB(reason0);if(reason===reason0)return item;const out={...item,reason};
 if(item.reasonEvidence){const ev=item.reasonEvidence,keep=ev.status!=='source-checked'||ev.receipt==='AS-independent:AS-B-199-467';out.reasonEvidence={...ev,citations:flagCitationsBB(ev.citations).map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind})),...(!keep?{status:'connection-review',qualification:{status:'connection-review',label:qualificationLabelsAV['connection-review'],note:'독점 능력 표현만 정정했습니다. 연결 자체는 검토 중입니다.'}}:{})};if(!keep)out.connectionBasis='qualified-reference';}
 if(item.modeEvidence)out.modeEvidence={...item.modeEvidence,citations:flagCitationsBB(item.modeEvidence.citations)};return out;
}
function azNameItem(source,item){if(!item||!(isMihaneWorkAZ(source)||isMihaneWorkAZ(item)))return item;const reason=mihaneNameAZ(item.reason);if(reason===item.reason)return item;const out={...item,reason};
 if(item.reasonEvidence)out.reasonEvidence={...item.reasonEvidence,citations:azNameCitations(item.reasonEvidence.citations).map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))};if(item.modeEvidence)out.modeEvidence={...item.modeEvidence,citations:azNameCitations(item.modeEvidence.citations)};return out;}
function attachVerifiedOriginalReasonM(source,item,mode,ac=false){
 const restoredBY=ac&&exactRestorableBY(source,item,mode);
 const reasonToken=restoredBY?.reason===item.reason?restoredBY.priorToken:reasonTokenM(item.reason||'');
 // Source record identifies the 2015 Andrew Schroeder English prose/fiction
 // ebook, not documented manga pages. Keep its catalog case visible for the
 // audit, but never attach an edition-specific manga claim to this ID.
 const uncertainEditionW=w=>editionKey(w)==='MANGA|2015|From the Sky'&&w.id==='googlebooks:k3EBCwAAQBAJ';
 if(uncertainEditionW(source)||uncertainEditionW(item))return {...item,reasonToken,reason:'2015년 Andrew Schroeder의 〈From the Sky〉는 Google Books의 소설 전자책 기록이며 만화 판본 여부가 확인되지 않았어요. 이 연결은 탐색 후보로만 제안합니다.',connectionBasis:'pending-reason',reasonEvidence:{status:'needs-review',mode,citations:[]}};
 const fBN=EVIDENCE_BN.factOnlyRepair;
 if(fBN&&mode===fBN.mode&&editionKey(source)===fBN.source&&source.id===fBN.sourceExactId&&source.creator===fBN.sourceCreator&&editionKey(item)===fBN.target&&item.id===fBN.targetExactId&&item.creator===fBN.targetCreator&&item.reason===fBN.oldReason)return {...item,reasonToken,reason:fBN.reason,connectionBasis:'pending-reason',reasonEvidence:{status:'needs-review',mode,citations:fBN.citations.filter(c=>c.edition==='source').map(({source:s,label,facet,kind})=>({edition:fBN.source,source:s,label,facet,kind}))}};
 const selectedAC=ac&&[exactReasonAC(source,item,mode),exactReasonAM(source,item,mode),restoredBY].find(p=>p?.reason===item.reason);
 const selectedCJ=item._deckCJReceipt?exactLaterProofCJ(source,item,mode,item._deckCJReceipt):null;
 const proof=selectedCJ&&selectedCJ.reason===item.reason?selectedCJ:(selectedAC||exactReasonM(source,item,mode)||exactOrdinaryRepairAP(source,item,mode));
 if(proof&&!item.exploratory){const v=qualifiedProofViewAV(source,item,mode,proof),q=v.qualification;return {...item,reasonToken,reason:v.reason,connectionBasis:q?'qualified-reference':'verified-pair',reasonEvidence:{status:q?.status||'source-checked',id:proof.id,mode,receipt:proof.receipt,...(q?{qualification:q}:{}),...(proof.discoveryFrom?{lens:proof.discoveryFrom}:{}),citations:v.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};}
 const hypothesis=!item.exploratory&&legacyHypothesisM(source,item,mode,item.reason,item.connectionBasis);const g=FACTUAL_SAFETY_AZ.gatsby;if(hypothesis&&hypothesis.reason===g.oldReason&&matchQualificationIdentityAV(source,item,mode,g))return {...item,reasonToken,reason:g.revisedReason,connectionBasis:'qualified-reference',reasonEvidence:{status:g.qualifiedStatus,mode,qualification:qualificationViewAV(g),citations:g.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};
 const f=QUALIFIED_AV.fact;if(hypothesis&&hypothesis.reason===f.oldReason&&matchQualificationIdentityAV(source,item,mode,f))return {...item,reasonToken,reason:f.revisedReason,connectionBasis:'qualified-reference',reasonEvidence:{status:'identity-review',mode,qualification:qualificationViewAV(f),citations:f.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};if(hypothesis)return {...item,reasonToken,reason:([source,item].some(w=>editionKey(w)==='ANIME|1995|신세기 에반게리온')?hypothesis.reason.replace('신지가 기다리던 아버지의 편지에는 아들이 맡아야 할 전투가 들어 있다','아버지의 부름을 받고 네르프 기지에 도착한 신지는 그 자리에서 사도와 싸우라는 임무를 받는다'):hypothesis.reason).replace('박 사장네 식탁 밑으로 숨는 순간 기택네는 고용주가 저녁에 나누는 진짜 대화를 듣는다','박 사장네 거실의 낮은 커피테이블 밑에 숨은 기택·기우·기정은 소파의 박 부부 대화를 듣는다'),connectionBasis:hypothesis.basis,reasonEvidence:{status:'editorial-hypothesis',mode,citations:[],legacyBasis:item.connectionBasis,modeFitUnverified:true}};
 const leads=!item.exploratory&&facetLeadsM(source,item,mode);if(leads)return {...item,reasonToken,reason:leads.reason,connectionBasis:'facet-leads',reasonEvidence:{status:'facet-leads',mode,citations:leads.citations}};
 return {...item,reasonToken,reason:'〈'+source.title+'〉과 〈'+item.title+'〉 사이의 '+modeLabelM[mode]+'은 아직 구체 근거를 확인하지 못했어요. 탐색 후보로만 제안합니다.',connectionBasis:'pending-reason',reasonEvidence:{status:'needs-review',mode,citations:[]}};
}

// AC is isolated from signed-in/guest taste ranking, archived association
// data, and the v130 preview. Additional direct evidence comes from locked
// independent reviews, not a similarity or prose score.
const firstACIndex=new Map();for(const e of FIRST_CHECKED_AC){const k=JSON.stringify([e.source,e.mode]);if(!firstACIndex.has(k))firstACIndex.set(k,[]);firstACIndex.get(k).push(e)}
const directModesAC=['story','mood','idea','visual','deep'];
function directEdgesAC(source,mode){
 const old=exactReasonEdgesM(source,mode).filter(e=>!e.discoveryFrom&&catalogProofW(e));
 const added=(firstACIndex.get(JSON.stringify([editionKey(source),mode]))||[]).filter(e=>matchesReasonIdentityM(source,e.source,e.sourceIds,e.sourceCreator)&&catalogProofW(e));
 const seen=new Set();return [...old,...added].filter(e=>{const k=JSON.stringify([e.target,e.targetCreator]);if(seen.has(k))return false;seen.add(k);return true});
}
function exactReasonAC(source,target,mode){
 const direct=directEdgesAC(source,mode);
 const edges=mode==='discovery'?[...direct,...directModesAC.flatMap(m=>directEdgesAC(source,m).map(p=>({...p,mode:'discovery',discoveryFrom:m,reason:'발견의 단서 ('+modeLabelM[m]+') · '+p.reason})))]:direct;
 return edges.find(p=>matchesReasonIdentityM(target,p.target,p.targetIds,p.targetCreator)&&allowsScopedClaimH(source,target,p.discoveryFrom||mode,p.reason)&&!v130DisprovenSourceText(p.reason))||null;
}
function checkedCandidatesAC(source,mode){
 const edges=mode==='discovery'?[...directEdgesAC(source,mode),...directModesAC.flatMap(m=>directEdgesAC(source,m))]:directEdgesAC(source,mode),items=new Map();
 for(const p of edges){
  const ref=[...WORK_REFERENCES,...bridgeWorks].filter(w=>editionKey(w)===p.target&&creatorKeyM(w.creator)===creatorKeyM(p.targetCreator));
  if(ref.length!==1||ref[0].directOnly||ref[0].catalogStatus==='quarantined')continue;
  const w=ref[0],ids=[w.id,w.providerId,w.canonicalKey?'catalog:'+w.canonicalKey:null,...p.targetIds].filter(id=>id&&p.targetIds.includes(id)&&!CATALOG_NON_WORK_IDS.has(id)&&id!=='catalog:undefined');
  const candidate=publicCandidates.find(w=>matchesReasonIdentityM(w,p.target,p.targetIds,p.targetCreator))||ids[0]&&{...w,id:ids[0],description:w.description||w.editorialIntro,source:'검수 카탈로그',editionVerified:w.mediaType==='BOOK'};
  // An exact vetted comparison may refer to a title with a poetic editorial
  // line but no provider synopsis. Use the factual target receipt only for the
  // catalog eligibility check, never alter the text used by ranking. Explicit
  // study metadata (title/category/tags), direct-only and identity vetoes stay.
  const exactFact=!w.description&&candidate&&!recommendationReady(candidate)&&!isStudyBookMetadata({...candidate,description:''})&&p.citations.filter(c=>c.edition===p.target&&c.kind==='observed'&&c.anchor).map(c=>c.anchor).join(' · ');
  if(!candidate||(!recommendationReady(candidate)&&!(exactFact&&recommendationReady({...candidate,description:exactFact})))||!exactReasonAC(source,candidate,mode))continue;
  const k=cardKey(candidate.title);if(!items.has(k))items.set(k,candidate);
 }
 return [...items.values()];
}
// Reserve one distinct exact direct comparison per mode if there is a
// feasible assignment. Stable augmenting paths avoid sacrificing STORY
// merely because the reader opened DISCOVERY first.
function allocateDirectTitlesAC(pools){
 const owners=new Map(),byMode=new Map(),order=directModesAC.slice().sort((a,b)=>pools.get(a).length-pools.get(b).length||directModesAC.indexOf(a)-directModesAC.indexOf(b));
 function claim(mode,visited){
  for(const w of pools.get(mode)){const k=cardKey(w.title);if(visited.has(k))continue;visited.add(k);
   const old=owners.get(k);if(!old||claim(old,visited)){owners.set(k,mode);byMode.set(mode,k);return true}
  }
  return false;
 }
 for(const mode of order)claim(mode,new Set());
 return {owners,byMode};
}

// AM only supplies independently rechecked ordinary gaps. It is deliberately
// NOT a directEdgesAC source used by the saved-taste finder or archive.
const ordinaryAMIndex=new Map();
for(const p of [...ORDINARY_AM.edges,...ORDINARY_AN.edges,...DISCOVERY_AP.edges,...SOURCE_AR.edges,...SOURCE_AS.edges,...REVERSE_AT.edges,...REVERSE_AU.edges,...EVIDENCE_AX.edges,...EVIDENCE_BA.edges,...EVIDENCE_BG.edges,...EVIDENCE_BJ.edges,...EVIDENCE_BM.edges,...EVIDENCE_BN.edges,...EVIDENCE_BO.edges,...EVIDENCE_BP.edges,...EVIDENCE_BQ.edges,...EVIDENCE_BR.edges,...EVIDENCE_BT.edges,...EVIDENCE_BU.edges,...EVIDENCE_BW.edges,...EVIDENCE_BV.edges,...EVIDENCE_CA.edges,...EVIDENCE_BZ.edges,...EVIDENCE_CB.edges,...EVIDENCE_CD.edges,...EVIDENCE_CE.edges,...EVIDENCE_CF.edges,...EVIDENCE_CG.edges]){const k=JSON.stringify([p.source,p.mode]);if(!ordinaryAMIndex.has(k))ordinaryAMIndex.set(k,[]);ordinaryAMIndex.get(k).push(p);}
function ordinaryEdgesAM(source,mode){
 return (ordinaryAMIndex.get(JSON.stringify([editionKey(source),mode]))||[]).filter(p=>matchesReasonIdentityM(source,p.source,p.sourceIds,p.sourceCreator)&&catalogProofW(p));
}
function exactReasonAM(source,target,mode){
 return ordinaryEdgesAM(source,mode).find(p=>matchesReasonIdentityM(target,p.target,p.targetIds,p.targetCreator)&&allowsScopedClaimH(source,target,p.discoveryFrom||mode,p.reason)&&!v130DisprovenSourceText(p.reason))||null;
}
// CB: the BY conversion previously verified only the already-selected first.
 // A later exact good pair must not disappear solely because an earlier mode
 // inserted another card. Expose prior exact non-discovery proofs separately;
 // never use them to rank or relabel a naturally selected BY row.
function restorableEdgesBY(source,mode){
 if(mode==='discovery')return [];
 return EVIDENCE_BY.repairs.flatMap(p=>{const t=EVIDENCE_CB.byRestoreTokens.find(t=>t.id===p.id&&['source','sourceId','target','targetId','mode','receipt'].every(k=>t[k]===p[k]));return t&&p.mode===mode&&matchesReasonIdentityM(source,p.source,[p.sourceId],p.sourceCreator)&&catalogProofW(p)?[{...p,sourceIds:[p.sourceId],targetIds:[p.targetId],sourceExactId:p.sourceId,targetExactId:p.targetId,priorToken:t.token}]:[];});
}
function exactRestorableBY(source,target,mode){
 return restorableEdgesBY(source,mode).find(p=>matchesReasonIdentityM(target,p.target,p.targetIds,p.targetCreator)&&allowsScopedClaimH(source,target,mode,p.reason)&&!v130DisprovenSourceText(p.reason))||null;
}
function exactOrdinaryRepairAP(source,target,mode){return [...DISCOVERY_AP.repairs,...SOURCE_AS.repairs].find(p=>p.mode===mode&&matchesReasonIdentityM(source,p.source,p.sourceIds,p.sourceCreator)&&matchesReasonIdentityM(target,p.target,p.targetIds,p.targetCreator)&&catalogProofW(p)&&allowsScopedClaimH(source,target,mode,p.reason))||null;}
function checkedCandidatesAM(source,mode,qualifiedOnly=false,qualityOnly=false,restoreOnly=false){
 const out=new Map();
 for(const p of (restoreOnly?restorableEdgesBY(source,mode):ordinaryEdgesAM(source,mode))){
  if(Boolean(p.qualifiedPrior)!==qualifiedOnly||Boolean(p.qualityPrior)!==qualityOnly)continue;
  const refs=[...WORK_REFERENCES,...bridgeWorks].filter(w=>editionKey(w)===p.target&&creatorKeyM(w.creator)===creatorKeyM(p.targetCreator));
  if(refs.length!==1||refs[0].directOnly||refs[0].catalogStatus==='quarantined')continue;
  const ref=refs[0],id=p.targetExactId;
  if(!id||!p.targetIds.includes(id)||id==='catalog:undefined'||CATALOG_NON_WORK_IDS.has(id))continue;
  const candidate=publicCandidates.find(w=>matchesReasonIdentityM(w,p.target,p.targetIds,p.targetCreator))||{...ref,id,description:ref.description||ref.editorialIntro,source:'검수 카탈로그',editionVerified:ref.mediaType==='BOOK'};
  const factual=!ref.description&&!recommendationReady(candidate)&&!isStudyBookMetadata({...candidate,description:''})&&p.citations.filter(c=>c.edition===p.target&&c.kind==='observed').map(c=>c.anchor).join(' · ');
  if(!matchesReasonIdentityM(candidate,p.target,p.targetIds,p.targetCreator)||!recommendationReady(candidate)&&!(factual&&recommendationReady({...candidate,description:factual}))||(restoreOnly?!exactRestorableBY(source,candidate,mode):!exactReasonAM(source,candidate,mode)))continue;
  const k=cardKey(candidate.title);if(!out.has(k))out.set(k,candidate);
 }
 return [...out.values()];
}

// Experimental opt-in read-only bridge finder. This does not alter the default
// recommendation deck or infer why a user liked a work. Each offered observation
// is literally the saved-work side of an already attested exact relation.
function personalFacetObservationAF(p){
 const a=p.source.split('|').slice(2).join('|'),b=p.target.split('|').slice(2).join('|');
 const escap=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const patterns=[new RegExp('〈'+escap(a)+'〉\\s*[:：]?\\s*([^\\n]+)','g'),new RegExp('《'+escap(a)+'》[^\\n。.!?]+','g')];
 for(let i=0;i<patterns.length;i++)for(const m of p.reason.matchAll(patterns[i])){
  let v=(i===0?m[1].split(/[〈《]/)[0]:m[0]).trim();
  if(v.length>15&&!v.includes(b))return v;
 }
 return null;
}
function personalFacetPreviewAF(source,mode,archiveRows,available,shown,exposed,previousReasons,request,discovery){
 const blank={items:[],mode,scope:'facet-preview',engine:'explicit-saved-observation-experiment',cached:false,facetPreview:{choices:[],matches:[],selected:null}};
 if(discovery)return blank;
 const checked=(a,b)=>{const p=exactReasonM(a,b,mode);return catalogProofW(p)&&!p.discoveryFrom?p:null;};
 const eligible=c=>available(c)&&!shown.has(cardKey(c.title))&&!exposed.has(cardKey(c.title))&&!reasonWasSeenM(previousReasons.get(cardKey(c.title)),checked(source,c)?.reason);
 // Independent opt-in blind panel 2026-12-25 found this precise source-side
 // VISUAL comparison partial; do not expose it as a verified personal bridge.
 // Ordinary recommendations and other modes/editions remain unchanged.
 const partialHold=c=>mode==='visual'&&editionKey(source)==='FILM|2019|어스'&&editionKey(c)==='FILM|2000|화양연화';
 const sourceCandidates=exactReasonCandidatesM(source,mode).filter(c=>checked(source,c)&&eligible(c)&&!partialHold(c));
 const choices=[],links=[];
 for(const row of archiveRows){
  if(!row.work_json?.title||!row.work_id)continue;
  const saved=row.work_json.media_type?{...row.work_json,id:row.work_id}:normalizeWork({...row.work_json,id:row.work_id});
  if(editionKey(saved)===editionKey(source)){
   const same=sameSavedFocusAG(source,saved,mode,row.work_id,request,c=>available(c)&&!shown.has(cardKey(c.title))&&!exposed.has(cardKey(c.title)),previousReasons);choices.push(...same.choices);links.push(...same.links);continue;
  }
  const options=new Map();
  // Options are not restricted to currently matching candidates, so an unmet
  // motivating observation is an honest empty result rather than disappearing.
  for(const candidate of exactReasonCandidatesM(saved,mode)){
    const p=checked(saved,candidate),observation=p&&personalFacetObservationAF(p);
    if(!observation)continue;
    if(!options.has(observation))options.set(observation,[]);
    options.get(observation).push({candidate,p});
  }
  for(const [observation,refs] of options){
    const observationId=reasonTokenM('facet-af|'+editionKey(saved)+'|'+row.work_id+'|'+mode+'|'+observation);
    const choice={savedId:row.work_id,savedTitle:saved.title,mode,observation,observationId};
    choices.push(choice);
    if(request.savedId!==row.work_id||request.observationId!==observationId)continue;
    for(const c of sourceCandidates){
      const q=checked(saved,c),r=checked(source,c);
      if(!q||!r||personalFacetObservationAF(q)!==observation)continue;
      links.push({work:c,sourceProof:qualifiedProofViewAV(source,c,mode,r),savedProof:qualifiedProofViewAV(saved,c,mode,q)});
    }
  }
 }
 blank.facetPreview.choices=choices;
 const selected=choices.find(x=>x.savedId===request.savedId&&x.observationId===request.observationId)||null;
 blank.facetPreview.selected=selected;
 if(selected&&choices.filter(x=>x.savedId===request.savedId&&x.observationId===request.observationId).length===1)blank.facetPreview.matches=links;
 return blank;
}

// Exact same saved/current work: one individually verified comparison, not
// two separate bridges. Curated motives and reusable observed source anchors
// never change the ordinary deck or infer a taste from a rating.
const focusAGKey=x=>String(x??'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
function focusAGAnchor(p){return p.citations?.find(c=>c.edition===p.source&&c.kind==='observed'&&c.anchor?.trim())?.anchor?.trim()||null}
function focusAGReady(p){
 if(!catalogProofW(p)||p.discoveryFrom||!focusAGAnchor(p)||!p.citations?.some(c=>c.edition===p.target&&c.kind==='observed'&&c.anchor?.trim()))return null;
 const refs=[...WORK_REFERENCES,...bridgeWorks].filter(w=>editionKey(w)===p.target&&creatorKeyM(w.creator)===creatorKeyM(p.targetCreator));
 if(refs.length!==1||refs[0].directOnly||refs[0].catalogStatus==='quarantined')return null;
 const ref=refs[0],rawId=[ref.id,ref.providerId,ref.canonicalKey?'catalog:'+ref.canonicalKey:null].find(x=>x&&p.targetIds.includes(x)&&!CATALOG_NON_WORK_IDS.has(x)&&x!=='catalog:undefined');
 // AI edges bind an actual 553-edition exact-search receipt at build time.
 // Search-only refs may lack raw canonicalKey entirely. Use that verified ID
 // only for this exact newly adjudicated edge; never invent an alias/title ID.
 const checkedAIId=/^(?:AI|AK|AL|AO|AY|BC|BE|BF|BH|BI|BK|BL)-independent:|^AL-repair:/.test(p.receipt||'')&&Number.isInteger(p.verifiedTargetIndexAI)&&p.targetIds.includes(p.verifiedTargetIdAI)&&!CATALOG_NON_WORK_IDS.has(p.verifiedTargetIdAI)&&p.verifiedTargetIdAI!=='catalog:undefined'?p.verifiedTargetIdAI:null;
 const id=rawId||checkedAIId;
 const candidate=publicCandidates.find(w=>matchesReasonIdentityM(w,p.target,p.targetIds,p.targetCreator))||id&&{...ref,id,description:ref.description||ref.editorialIntro,source:'검수 카탈로그',editionVerified:ref.mediaType==='BOOK'};
 if(!candidate||!matchesReasonIdentityM(candidate,p.target,p.targetIds,p.targetCreator))return null;
 const exactFact=!ref.description&&!recommendationReady(candidate)&&!isStudyBookMetadata({...candidate,description:''})&&p.citations.filter(c=>c.edition===p.target&&c.kind==='observed'&&c.anchor).map(c=>c.anchor).join(' · ');
 if(!recommendationReady(candidate)&&!(exactFact&&recommendationReady({...candidate,description:exactFact})))return null;
 return candidate;
}
// Restore an already admitted comparison's independently observed anchors
// only for the explicit saved-current-work explorer. The ordinary proof and
// ranker remain byte-for-byte unchanged. No new facts from keywords or prose.
const focusAHKey=p=>JSON.stringify([p.id,p.source,p.target,p.mode,p.receipt]);
const focusAHRestored=new Map(PERSONAL_FACET_AH.restored.map(x=>[focusAHKey(x),x]));
function focusAHProof(p){
 const r=focusAHRestored.get(focusAHKey(p)),f=PERSONAL_FACET_AH.fix;
 let e=r?{...p,citations:r.citations}:p;
 if(e.id===f.id&&e.receipt===f.receipt&&e.source===f.source&&e.target===f.target&&e.mode===f.mode)
  e={...e,citations:e.citations.map(c=>c.edition===f.target&&c.source===f.oldURL&&c.label===f.label?{...c,source:f.newURL}:c)};
 return e;
}
// AI: same-source observation recovery is separate from relationship supply.
// A previous independently reviewed pair may have a valid source fact even
// when the other work is not an eligible new card. Do not turn it into a pair.
const focusAIIndex=new Map(),focusAIKey=(ed,m)=>JSON.stringify([ed,m]),focusAILiteral=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const focusAIField={story:'story',mood:'mood',idea:'idea',visual:'form',deep:'story'};
const focusAIFieldMode={story:'story',mood:'mood',idea:'idea',form:'visual'};
const focusAISourceCitation=(c,ed)=>c.edition===ed&&c.kind==='observed'&&c.anchor?.trim()&&c.label?.trim()&&/^https:\/\//.test(c.source||'')&&!v130DisprovenSourceText(c.anchor);
function focusAISourceObservationValid(c,mode,ed){
 if(!focusAISourceCitation(c,ed)||focusAILiteral(c.anchor).length<18)return false;
 if(mode==='visual'&&(!['form','supplement'].includes(c.facet)||ed.startsWith('BOOK|')&&!/표지|삽화|도판|인쇄|판면|페이지|지면|그림|지도|판화|인화 사진/.test(c.anchor)))return false;
 if(/^(?:ISBN|Google Books(?: ID)?|AniList(?: ID)?|TMDB(?: ID)?|Open Library(?: ID)?)\b/i.test(c.anchor.trim()))return false;
 return true;
}
function focusAIAddObservation(row){
 const k=focusAIKey(row.source,row.mode);if(!focusAIIndex.has(k))focusAIIndex.set(k,[]);
 const list=focusAIIndex.get(k),i=list.findIndex(e=>focusAGKey(e.observation)===focusAGKey(row.observation));if(i<0)list.push(row);else if(/^(?:AI|AJ)-source-independent:/.test(row.receipt)&&!/^(?:AI|AJ)-source-independent:/.test(list[i].receipt))list[i]=row;
}
// Build once from all existing exact approved directions, never from generic
// tags or standalone unadjudicated inferred facts. Source-only recovery keeps
// the role of the fact and mode provenance, not the earlier target claim.
for(const e of [...VERIFIED_REASONS_M,...FIRST_CHECKED_AC,...PERSONAL_FACET_AH.reverse,...PERSONAL_FACET_AG]){
 if(e.mode==='discovery'||REASON_HOLDS_X.has(e.id)||!catalogProofW(e)||v130DisprovenSourceText(e.reason))continue;
 let p=focusAHProof(e);const f=PERSONAL_FACET_AI.generalFix;
 p={...p,citations:p.citations.map(c=>c.edition===f.edition&&c.source===f.oldURL&&PERSONAL_FACET_AI.generalAllowed.some(x=>x.source===c.edition&&x.citations.some(v=>v.anchor===c.anchor&&v.source===c.source))?{...c,source:f.newURL,label:f.label}:c)};
 for(const side of ['source','target']){
  const ed=p[side],ids=p[side+'Ids'],creator=p[side+'Creator'];if(!ids?.length||!creator)continue;
  for(const c of p.citations.filter(c=>focusAISourceCitation(c,ed))){
   const modes=new Set([p.mode,focusAIFieldMode[c.facet]].filter(Boolean));
   for(const mode of modes){
    if(!focusAISourceObservationValid(c,mode,ed))continue;
    focusAIAddObservation({source:ed,sourceCreator:creator,sourceIds:ids,mode,observation:c.anchor,receipt:p.receipt,citations:[c],sameOriginalMode:mode===p.mode,sourceSide:side==='source'});
   }
  }
 }
}
for(const p of PERSONAL_FACET_AI.standalone)focusAIAddObservation({...p,sameOriginalMode:true,sourceSide:true});
// AJ contains source-only observations, not candidates, and the build admits
// only previously missing exact source/mode slots. Never create a relationship.
const isAJSource=p=>/^AJ-(?:source-independent|general-individual|prior-source):|^AK-general-individual:|^AO-source-independent:|^AY-source-independent:|^BH-source-independent:|^BI-source-independent:|^BK-source-independent:/.test(p?.receipt||'');
for(const p of PERSONAL_FACET_AJ.observations)focusAIAddObservation({...p,sameOriginalMode:true,sourceSide:true});
// AK only fills previously missing exact identity/mode. If identical prose
// is indexed under a different provider or unapproved receipt, keep the new
// independently checked binding rather than treating prose as identity.
for(const p of PERSONAL_FACET_AK.observations){
 const k=focusAIKey(p.source,p.mode),old=focusAIIndex.get(k)||[];
 if(!old.some(x=>x.receipt===p.receipt))focusAIIndex.set(k,[...old,{...p,sameOriginalMode:true,sourceSide:true}]);
}
// AO: independently approved, previously missing exact source observations only.
for(const p of PERSONAL_FACET_AO.observations){const k=focusAIKey(p.source,p.mode),old=focusAIIndex.get(k)||[];if(!old.some(x=>x.receipt===p.receipt))focusAIIndex.set(k,[...old,{...p,sameOriginalMode:true,sourceSide:true}]);}
for(const p of PERSONAL_FACET_AY.observations){const k=focusAIKey(p.source,p.mode),old=focusAIIndex.get(k)||[];if(!old.some(x=>x.receipt===p.receipt))focusAIIndex.set(k,[...old,{...p,sameOriginalMode:true,sourceSide:true}]);}
for(const p of PERSONAL_FACET_BH.observations){const k=focusAIKey(p.source,p.mode),old=focusAIIndex.get(k)||[];if(!old.some(x=>x.receipt===p.receipt))focusAIIndex.set(k,[...old,{...p,sameOriginalMode:true,sourceSide:true}]);}
for(const p of PERSONAL_FACET_BI.observations){const k=focusAIKey(p.source,p.mode),old=focusAIIndex.get(k)||[];if(!old.some(x=>x.receipt===p.receipt))focusAIIndex.set(k,[...old,{...p,sameOriginalMode:true,sourceSide:true}]);}
for(const p of PERSONAL_FACET_BK.observations){const k=focusAIKey(p.source,p.mode),old=focusAIIndex.get(k)||[];if(!old.some(x=>x.receipt===p.receipt))focusAIIndex.set(k,[...old,{...p,sameOriginalMode:true,sourceSide:true}]);}
function validAJSource(p){return isAJSource(p)&&p.factualBasis?.trim().length>=16&&p.observation?.trim()&&['observed','grounded-interpretation'].includes(p.readingType)&&!v130DisprovenSourceText(p.observation)&&!v130DisprovenSourceText(p.factualBasis)&&p.citations.every(c=>focusAISourceCitation(c,p.source))&&(p.mode!=='visual'||p.citations.some(c=>['form','supplement'].includes(c.facet)));}

function focusAIObservedAlias(source,p){
 const mode=p.mode,field=focusAIField[mode],f=INDEPENDENT_V130.get(p.source)?.[field];
 if(!f||f.kind!=='observed'||v130QuarantinedLegacy.has(p.source)||REASON_FACT_CORRECTIONS_M.has(p.source+'|'+field)||v130DisprovenSourceText(f.text)||focusAILiteral(f.text).length<22)return null;
 // An exact existing source observation may be a literal substring of the
 // independently checked cited observation. No lexical similarity or topic
 // threshold: every factual word is already in the approved source anchor.
 const cites=p.citations.filter(c=>focusAISourceCitation(c,p.source)&&c.source===f.url&&focusAILiteral(c.anchor).includes(focusAILiteral(f.text)));
 if(!cites.length||mode==='visual'&&!cites.some(c=>['form','supplement'].includes(c.facet)))return null;
 return f.text;
}
// Isolated actual selected-interest adjudication: 36/53 strict.
const CK_EXPLICIT_RECEIPTS=new Set(["CJ-independent:CJ-D-39-idea-2","CJ-independent:CJ-C-62-mood-1","CJ-independent:CJ-C-112-mood-1","CJ-independent:CJ-C-112-mood-2","CJ-independent:CJ-C-115-visual-1","CJ-independent:CJ-D-141-deep-1","CJ-independent:CJ-D-141-deep-2","CJ-independent:CJ-B-154-idea-1","CJ-independent:CJ-B-154-idea-2","CJ-independent:CJ-B-223-story-1","CJ-independent:CJ-D-236-deep-2","CJ-independent:CJ-D-237-visual-1","CJ-independent:CJ-D-241-story-1","CJ-independent:CJ-D-260-mood-1","CJ-independent:CJ-D-265-mood-1","CJ-independent:CJ-D-265-mood-2","CJ-independent:CJ-B-295-mood-1","CJ-independent:CJ-D-296-deep-1","CJ-independent:CJ-A-317-mood-2","CJ-independent:CJ-C-342-deep-1","CJ-independent:CJ-C-342-deep-2","CJ-independent:CJ-A-344-deep-1","CJ-independent:CJ-D-352-idea-2","CJ-independent:CJ-B-353-deep-1","CJ-independent:CJ-B-353-deep-2","CJ-independent:CJ-B-362-story-1","CJ-independent:CJ-B-362-story-2","CJ-independent:CJ-D-405-idea-1","CJ-independent:CJ-D-405-idea-2","CJ-independent:CJ-C-451-mood-1","CJ-independent:CJ-A-476-mood-2","CJ-independent:CJ-D-486-story-1","CJ-independent:CJ-D-486-story-2","CJ-independent:CJ-C-513-story-2","CJ-independent:CJ-C-539-idea-2","CJ-independent:CJ-D-554-visual-2"]);
function sameSavedFocusAG(source,saved,mode,savedId,request,eligible,previousReasons){
 const choices=[],links=[],groups=new Map(),targets=new Set(),fits=p=>p.mode===mode&&matchesReasonIdentityM(source,p.source,p.sourceIds,p.sourceCreator)&&matchesReasonIdentityM(saved,p.source,p.sourceIds,p.sourceCreator);
 const curated=PERSONAL_FACET_AG.filter(fits).slice().sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
 const ordinary=directEdgesAC(source,mode).filter(fits).map(focusAHProof),newDirections=PERSONAL_FACET_AH.reverse.filter(fits);
 const initial=[...curated,...ordinary,...newDirections];
 function add(p,{extra=false,alias=null}={}){
  // Three old exact relationships newly exposed by a repaired guest identity
  // failed independent actual verification. Do not offer them as verified.
  if(PERSONAL_FACET_BK.legacyHolds.some(h=>h.source===p.source&&h.target===p.target&&h.mode===p.mode&&h.receipt===p.receipt))return;
  const obs=alias||p.observationAI||(p.motive?p.observation:focusAGAnchor(p));if(!obs||!extra&&targets.has(p.target))return;
  const candidate=focusAGReady(p);
  if(!candidate||!allowsScopedClaimH(source,candidate,mode,p.reason)||v130DisprovenSourceText(p.reason))return;
  const group=p.motive?'motive:'+p.motive:'anchor:'+focusAGKey(obs);
  if(!groups.has(group))groups.set(group,{observation:obs,entries:[],motive:p.motive||null});
  const value=groups.get(group);if(/^(?:AK|AL|AO|AY|BC|BE|BF|BH|BI|BK|BL)-independent:/.test(p.receipt||'')&&p.originalSourceProof)value.originalSourceProof=p.originalSourceProof;
  const entries=value.entries;if(entries.some(x=>x.p.target===p.target))return;
  entries.push({p,candidate});targets.add(p.target);
 }
 for(const p of initial)add(p);
 // Preserve the curated Evangelion controls. For every other exact edition,
 // recover receipts lost by early target dedup and literal observation aliases.
 if(!curated.length){
  const extras=[...exactReasonEdgesM(source,mode),...(firstACIndex.get(focusAIKey(editionKey(source),mode))||[])].filter(p=>!p.discoveryFrom&&fits(p)&&catalogProofW(p)).map(focusAHProof);
  const oldKeys=new Set(initial.map(focusAHKey));
  for(const p of extras)if(!oldKeys.has(focusAHKey(p)))add(p,{extra:true});
  for(const p of [...initial,...extras]){
   const alias=focusAIObservedAlias(source,p);
   if(alias&&focusAGKey(alias)!==focusAGKey(focusAGAnchor(p)))add(p,{extra:true,alias});
  }
  for(const p of PERSONAL_FACET_AI.edges.filter(fits))add(p,{extra:true});
  for(const p of PERSONAL_FACET_AK.edges.filter(fits))add(p,{extra:true});
  for(const p of PERSONAL_FACET_AL.edges.filter(fits))add(p,{extra:true});
  for(const p of PERSONAL_FACET_AO.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of PERSONAL_FACET_AY.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of PERSONAL_FACET_BC.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of PERSONAL_FACET_BE.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of FACTUAL_SAFETY_BF.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of PERSONAL_FACET_BH.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of PERSONAL_FACET_BI.edges.filter(fits))add(p,{extra:true});
  if(!groups.size)for(const p of PERSONAL_FACET_BL.edges.filter(fits))add(p,{extra:true});
  if(PERSONAL_FACET_AL.repair&&fits(PERSONAL_FACET_AL.repair))add(PERSONAL_FACET_AL.repair,{extra:true});
  // If not a single valid paired interest is available, surface precisely
  // one observed source fact, with its actual source. Never claim an alternative.
  // AN: two independent reviews rejected the exact older travel-guide ↔
  // Barakamon DEEP analogy. Keep the verified literal source fact and its
  // existing choice token, but honestly offer no unverified alternative.
  const retained=ORDINARY_AN.retained;
  if(!groups.size&&mode===retained.mode&&editionKey(source)===retained.source&&editionKey(saved)===retained.source&&source.id===retained.sourceId&&savedId===retained.sourceId)
   groups.set('anchor:'+focusAGKey(retained.observation),{observation:retained.observation,entries:[],motive:null,sourceOnly:true,sourceObservationProof:{reason:retained.observation,receipt:'AN-source-retained:'+retained.oldReceipt,citations:retained.citations}});
  // AQ: preserve the exact old literal interest token, but no claim of an
  // independently verified provider or adaptation influence. Identity pending.
  const aqRetained=RISK_AQ.retained.find(x=>x.mode===mode&&x.source===editionKey(source)&&x.source===editionKey(saved)&&x.sourceId===source.id&&x.sourceId===savedId);
  if(!groups.size&&aqRetained)groups.set('anchor:'+focusAGKey(aqRetained.observation),{observation:aqRetained.observation,entries:[],motive:null,sourceOnly:true,sourceObservationProof:{reason:aqRetained.observation,receipt:'AQ-provider-recheck-pending:'+aqRetained.oldReceipt,citations:aqRetained.citations,identityPending:true}});
  if(!groups.size){
   const options=(focusAIIndex.get(focusAIKey(editionKey(source),mode))||[]).filter(fits).filter(p=>isAJSource(p)?validAJSource(p):p.citations.some(c=>focusAISourceObservationValid(c,mode,p.source))).filter(p=>isAJSource(p)||p.receipt.startsWith('AI-source-independent:')||PERSONAL_FACET_AI.generalModes.includes(mode)||PERSONAL_FACET_AI.generalAllowed.some(x=>x.source===p.source&&x.sourceId===source.id&&x.mode===mode&&focusAGKey(x.observation)===focusAGKey(p.observation)&&x.citations.some(v=>p.citations.some(c=>c.source===v.source&&c.anchor===v.anchor))));
   options.sort((a,b)=>Number(/^(?:AI|AJ)-source-independent:/.test(b.receipt))-Number(/^(?:AI|AJ)-source-independent:/.test(a.receipt))||Number(b.sameOriginalMode)-Number(a.sameOriginalMode)||Number(b.sourceSide)-Number(a.sourceSide)||a.observation.localeCompare(b.observation,'ko')||a.receipt.localeCompare(b.receipt));
   // For the three newly exposed old relations that failed exact display
   // review, prefer the newly adjudicated original-work fact. An explicit
   // previously verified source-only token still resolves without rewriting it.
   const heldBKScope=PERSONAL_FACET_BK.legacyHolds.some(h=>h.source===editionKey(source)&&h.mode===mode);
   const requestedBK=heldBKScope&&request.savedId===savedId?options.find(o=>request.observationId===reasonTokenM('facet-ag|'+editionKey(saved)+'|'+savedId+'|'+mode+'|anchor:'+focusAGKey(o.observation)+'|'+o.observation)):null;
   const p=requestedBK||(heldBKScope?options.find(o=>(o.receipt||'').startsWith('BK-source-independent:')):null)||options[0];if(p)groups.set('anchor:'+focusAGKey(p.observation),{observation:p.observation,entries:[],motive:null,sourceOnly:true,sourceObservationProof:{reason:p.observation,receipt:p.receipt,citations:p.citations,...(isAJSource(p)?{fact:p.factualBasis,readingType:p.readingType,sourceOrigin:p.sourceOrigin}:{})}});
  }
  // BK: do not turn a restored alias into an empty interest with no verified
  // source. Keep all usable pre-existing groups and exact selection tokens.
  // Add only independently evaluated available alternatives, or honest source-only.
  const bkObserved=PERSONAL_FACET_BK.observations.find(p=>fits(p)&&validAJSource(p));
  const bkPairAvailable=({p,candidate})=>eligible(candidate)&&!reasonWasSeenM(previousReasons.get(cardKey(candidate.title)),p.reason);
  const hasBKPair=()=>[...groups.values()].some(v=>v.entries.some(bkPairAvailable));
  const hasBKSource=()=>[...groups.values()].some(v=>v.sourceOnly&&v.sourceObservationProof);
  const oldBKSelected=request.savedId===savedId&&[...groups].some(([g,v])=>request.observationId===reasonTokenM('facet-ag|'+editionKey(saved)+'|'+savedId+'|'+mode+'|'+g+'|'+v.observation));
  if(bkObserved&&!hasBKPair()){
   if(!hasBKSource()&&!oldBKSelected)groups.clear();
   for(const p of PERSONAL_FACET_BK.edges.filter(fits)){
    const candidate=focusAGReady(p);if(!candidate||!bkPairAvailable({p,candidate}))continue;
    add(p,{extra:true});
    const group='anchor:'+focusAGKey(p.observationAI||focusAGAnchor(p)),v=groups.get(group);
    if(v?.sourceOnly&&v.entries.some(bkPairAvailable)){v.sourceOnly=false;v.originalSourceProof=v.sourceObservationProof;delete v.sourceObservationProof;}
   }
   if(!hasBKPair()&&!hasBKSource()){
    if(!oldBKSelected)groups.clear();groups.set('anchor:'+focusAGKey(bkObserved.observation),{observation:bkObserved.observation,entries:[],motive:null,sourceOnly:true,sourceObservationProof:{reason:bkObserved.observation,receipt:bkObserved.receipt,citations:bkObserved.citations,fact:bkObserved.factualBasis,readingType:bkObserved.readingType,sourceOrigin:bkObserved.sourceOrigin}});
   }
  }

  // CK explicit interest: reuse individually admitted CJ two-sided relations.
  // The reader must actively select a concrete original source observation.
  // Keep existing option IDs and order; append only a new exact alternative,
  // or complete the identical observed source-only group with an actual pair.
  for(const e of deckPoolsCJ(source).pools.get(mode)||[]){
   const p=e.proof,candidate=e.work;
   if(!CK_EXPLICIT_RECEIPTS.has(p.receipt)||!fits(p)||!bkPairAvailable({p,candidate})||!focusAGAnchor(p))continue;
   const obs=focusAGAnchor(p);if(!p.citations.some(c=>focusAISourceObservationValid(c,mode,p.source)&&c.anchor===obs))continue;
   const group='anchor:'+focusAGKey(obs);let v=groups.get(group);
   if(!v){v={observation:obs,entries:[],motive:null};groups.set(group,v);}
   if(v.entries.some(r=>r.p.target===p.target))continue;
   v.entries.push({p,candidate});
   if(v.sourceOnly){v.sourceOnly=false;v.originalSourceProof=v.sourceObservationProof;delete v.sourceObservationProof;}
  }

 }
 for(const [group,v] of groups){
  const observationId=reasonTokenM('facet-ag|'+editionKey(saved)+'|'+savedId+'|'+mode+'|'+group+'|'+v.observation);
  choices.push(bdChoiceView(source,saved,mode,{savedId,savedTitle:saved.title,mode,observation:isMihaneWorkAZ(source)&&isMihaneWorkAZ(saved)?mihaneNameAZ(v.observation):v.observation,observationId,kind:'same-work',...(v.motive?{motive:v.motive}:{}),...(v.sourceOnly?{sourceOnly:true,sourceObservationProof:azNameProof(source,null,v.sourceObservationProof)}:v.originalSourceProof?{sourceObservationProof:azNameProof(source,null,v.originalSourceProof)}:{})}));
  if(request.savedId!==savedId||request.observationId!==observationId)continue;
  const distinct=new Set();
  for(const {p,candidate} of v.entries){
   const title=cardKey(candidate.title);
   if(!eligible(candidate)||reasonWasSeenM(previousReasons.get(title),p.reason)||distinct.has(title))continue;
   distinct.add(title);links.push({work:candidate,sameSource:true,sourceProof:qualifiedProofViewAV(source,candidate,mode,p)});
   if(links.length===3)break;
  }
 }
 return {choices,links};
}

// BV independently verified citation-only transport fixes preserve reason,
// receipt and order. Qualify an older substantive nonstrict comparison ONLY
// if the independently verified stronger actual replacement is displayed first.
function applyDeepQualityBV(source,items,mode){
 if(mode!=='deep')return items;
 const repair=x=>{const r=EVIDENCE_BV.repairs.find(r=>sameBSIdentity(source,x,mode,r)&&x.reason===r.oldReason&&x.reasonEvidence?.status===r.oldStatus&&x.reasonEvidence?.receipt===r.oldReceipt);return r?{...x,reasonEvidence:{...x.reasonEvidence,citations:r.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}}:x};
 const lead=items[0],p=lead&&EVIDENCE_BV.edges.find(p=>p.qualityPrior?.upgrade&&lead.reasonEvidence?.status==='source-checked'&&p.receipt===lead.reasonEvidence?.receipt&&p.source===editionKey(source)&&p.sourceExactId===source.id&&p.sourceCreator===source.creator&&p.target===editionKey(lead)&&p.targetExactId===lead.id&&p.targetCreator===lead.creator&&p.reason===lead.reason),old=p?.qualityPrior;
 return items.map(x=>{
  const item=repair(x);if(!old||!sameBSIdentity(source,item,mode,old)||item.reason!==old.reason||item.reasonEvidence?.receipt!==old.receipt||item.reasonEvidence.status!=='source-checked')return item;
  return {...item,connectionBasis:'qualified-reference',reasonEvidence:{...item.reasonEvidence,status:'connection-review',qualification:{status:'connection-review',label:qualificationLabelsAV['connection-review'],note:'양쪽 작품의 사실은 확인했지만 이 비교의 본질적 연결은 아직 충분히 검증되지 않았습니다.'}}};
 });
}

// BX original exact checked first audit: only separately independently proved
// copy/links are repaired. A recovered exact ID does NOT establish relevance;
// retain the previously displayed association with a clear connection review.
function applyFactSafetyBX(source,items,mode){
 return items.map(item=>{
  const r=EVIDENCE_BX.repairs.find(r=>sameBSIdentity(source,item,mode,r)&&item.reason===r.oldReason&&item.reasonEvidence?.status===r.oldStatus&&item.reasonEvidence?.receipt===r.oldReceipt);
  if(!r)return item;
  const evidence={...item.reasonEvidence,citations:r.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))};
  if(r.qualify)return {...item,reason:r.reason,connectionBasis:'qualified-reference',reasonEvidence:{...evidence,status:'connection-review',qualification:{status:'connection-review',label:qualificationLabelsAV['connection-review'],note:'정확한 판본은 확인했습니다. 이 작품 사이의 구체적인 구조 연결은 아직 충분히 검증되지 않았습니다.'}}};
  return {...item,reason:r.reason,reasonEvidence:evidence};
 });
}

// BY: already-displayed first facet-lead relations only. Do not rank using
// prose or promote a candidate under a different edition. Old reason token
// remains unchanged for repeat detection; independently checked precise facts
// and mechanism replace the honest pending copy only for identical identity.
function applyFacetConversionBY(source,items,mode){
 return items.map((item,i)=>{
  if(i!==0||item.reasonEvidence?.status!=='facet-leads')return item;
  const r=EVIDENCE_BY.repairs.find(r=>sameBSIdentity(source,item,mode,r)&&item.reason===r.oldReason&&(item.reasonEvidence?.receipt??null)===r.oldReceipt&&JSON.stringify(item.reasonEvidence.citations)===JSON.stringify(r.oldCitations));
  if(!r)return item;
  return {...item,reason:r.reason,connectionBasis:'verified-pair',reasonEvidence:{status:'source-checked',id:r.id,mode,receipt:r.receipt,...(r.discoveryFrom?{lens:r.discoveryFrom}:{}),citations:r.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};
 });
}


// CJ: ordinary later-deck candidates from the existing independently reviewed
// graph. This does not infer a relationship from tags or the existence of
// citations. The cache contains immutable public work identity and proofs only.
// Borrow only actual, independently approved public same-source comparison
// receipts. Do not import private saved choices or inferred taste. Require the
// exact observed source and target provider IDs; one initial judged relation
// may not be broadly applied to another edition.
const deckCJExtraIndex=new Map(),deckCJExtraAdd=e=>{const k=JSON.stringify([e.source,e.mode]),xs=deckCJExtraIndex.get(k)||[];xs.push(e);deckCJExtraIndex.set(k,xs)};
for(const e of DECK_EXTRA_CJ)deckCJExtraAdd(e);
for(const e of DECK_EXTRA_CN)deckCJExtraAdd(e);
const cjOptinSources=[...PERSONAL_FACET_AG,...PERSONAL_FACET_AH.reverse,...PERSONAL_FACET_AI.edges,...PERSONAL_FACET_AK.edges,...PERSONAL_FACET_AL.edges,...PERSONAL_FACET_AO.edges,...PERSONAL_FACET_AY.edges,...PERSONAL_FACET_BC.edges,...PERSONAL_FACET_BE.edges,...FACTUAL_SAFETY_BF.edges,...PERSONAL_FACET_BH.edges,...PERSONAL_FACET_BI.edges,...PERSONAL_FACET_BK.edges,...PERSONAL_FACET_BL.edges,...(PERSONAL_FACET_AL.repair?[PERSONAL_FACET_AL.repair]:[])];
const cjOptinByReceipt=new Map();for(const p of cjOptinSources){const xs=cjOptinByReceipt.get(p.receipt)||[];xs.push(p);cjOptinByReceipt.set(p.receipt,xs)}
for(const [receipt,sourceId,mode,targetId] of DECK_OPTIN_PUBLIC_CJ){
 const xs=(cjOptinByReceipt.get(receipt)||[]).filter(p=>p.mode===mode&&p.sourceIds.includes(sourceId)&&p.targetIds.includes(targetId)&&!p.discoveryFrom&&catalogProofW(p)&&!PERSONAL_FACET_BK.legacyHolds.some(h=>h.source===p.source&&h.target===p.target&&h.mode===p.mode&&h.receipt===p.receipt));
 if(xs.length===1)deckCJExtraAdd({...xs[0],sourceIds:[sourceId],targetIds:[targetId],targetExactId:targetId,sourceExactId:sourceId,deckCJImported:true});
}
function laterProofsCJ(source,mode){return (deckCJExtraIndex.get(JSON.stringify([editionKey(source),mode]))||[]).filter(p=>matchesReasonIdentityM(source,p.source,p.sourceIds,p.sourceCreator)&&catalogProofW(p));}
function exactLaterProofCJ(source,target,mode,receipt){return laterProofsCJ(source,mode).find(p=>p.receipt===receipt&&matchesReasonIdentityM(target,p.target,p.targetIds,p.targetCreator)&&allowsScopedClaimH(source,target,p.discoveryFrom||mode,p.reason)&&!v130DisprovenSourceText(p.reason))||null;}
function laterCandidateCJ(source,mode,p){
 const refs=WORK_REFERENCES.filter(w=>editionKey(w)===p.target&&creatorKeyM(w.creator)===creatorKeyM(p.targetCreator));
 if(refs.length!==1||refs[0].directOnly||refs[0].catalogStatus==='quarantined'||!p.targetIds.includes(p.targetExactId)||p.targetExactId==='catalog:undefined'||CATALOG_NON_WORK_IDS.has(p.targetExactId))return null;
 const ref=refs[0],work=publicCandidates.find(w=>w.id===p.targetExactId&&matchesReasonIdentityM(w,p.target,p.targetIds,p.targetCreator))||{...ref,id:p.targetExactId,description:ref.description||ref.editorialIntro,source:'검수 카탈로그',editionVerified:ref.mediaType==='BOOK'};
 const factual=!ref.description&&!recommendationReady(work)&&!isStudyBookMetadata({...work,description:''})&&p.citations.filter(c=>c.edition===p.target&&c.kind==='observed').map(c=>c.anchor).join(' · ');
 return exactLaterProofCJ(source,work,mode,p.receipt)&&(recommendationReady(work)||factual&&recommendationReady({...work,description:factual}))?work:null;
}
const deckCJPoolCache=new Map();
function deckPoolsCJ(source){
 const cacheKey=[editionKey(source),source.id,creatorKeyM(source.creator)].join('~');
 if(deckCJPoolCache.has(cacheKey))return deckCJPoolCache.get(cacheKey);
 const modes=['discovery','story','mood','idea','visual','deep'],pools=new Map(),titles=new Map();
 for(const m of modes){
  const seen=new Set(),entries=[];
  const add=(work,proof,later=false)=>{if(!proof||!catalogProofW(proof)||!matchesReasonIdentityM(work,proof.target,proof.targetIds,proof.targetCreator)||!matchesReasonIdentityM(source,proof.source,proof.sourceIds,proof.sourceCreator))return;
   const key=cardKey(work.title);if(seen.has(key)||key===cardKey(source.title)||m==='discovery'&&hasWorkRecognition(work)||m==='deep'&&(work.mediaType===source.media_type||![work.mediaType,source.media_type].some(t=>['BOOK','MANGA'].includes(t))))return;
   const checked=qualifiedProofViewAV(source,work,m,proof);if(!checked||checked.qualification)return;
   if(proof.discoveryFrom&&m!=='discovery')return;
   // Visual book material needs an actual published/printed/image artifact
   // documented on that exact work's own side, not merely a prose metaphor.
   const facet=proof.discoveryFrom||m;
   if(facet==='visual'&&[proof.source,proof.target].filter(e=>e.startsWith('BOOK|')).some(ed=>!proof.citations.some(c=>c.edition===ed&&c.kind==='observed'&&['form','supplement'].includes(c.facet)&&/실제.*(?:표지|도판|그림|사진)|표지|도판|삽화|장정|판면|인쇄|지도|컬러면|지면|페이지|cover|plate|illustration|photograph|engraving/i.test(c.anchor||''))))return;
   seen.add(key);entries.push({work,proof,checked,key,later});
  };
  for(const work of checkedCandidatesAC(source,m))add(work,exactReasonAC(source,work,m));
  for(const work of checkedCandidatesAM(source,m))add(work,exactReasonAM(source,work,m));
  for(const proof of laterProofsCJ(source,m)){if(proof.rank3Only)continue;const work=laterCandidateCJ(source,m,proof);if(work)add(work,proof,true);}
  pools.set(m,entries);
  // Include even conditional, qualified, or non-candidate proof titles in
  // preservation reservations: a later lens must have its previous chance
  // at a genuinely independent existing lead.
  const all=[...exactReasonEdgesM(source,m),...directEdgesAC(source,m),...ordinaryEdgesAM(source,m),...restorableEdgesBY(source,m),...laterProofsCJ(source,m).filter(p=>!p.rank3Only)];
  titles.set(m,new Set(all.map(p=>cardKey(p.target.split('|').slice(2).join('|')))));
 }
 const result={pools,titles};
 if(deckCJPoolCache.size>=1024)deckCJPoolCache.delete(deckCJPoolCache.keys().next().value);
 deckCJPoolCache.set(cacheKey,result);
 return result;
}
