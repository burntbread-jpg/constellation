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
 ||both('FILM|1997|가타카','ANIME|1988|건버스터')&&/합쳐지려면 선배가 먼저 후배에게 약한 모습을/.test(reason);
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
function attachVerifiedReasonM(source,item,mode,ac=false){
 const reasonToken=reasonTokenM(item.reason||'');
 // Source record identifies the 2015 Andrew Schroeder English prose/fiction
 // ebook, not documented manga pages. Keep its catalog case visible for the
 // audit, but never attach an edition-specific manga claim to this ID.
 const uncertainEditionW=w=>editionKey(w)==='MANGA|2015|From the Sky'&&w.id==='googlebooks:k3EBCwAAQBAJ';
 if(uncertainEditionW(source)||uncertainEditionW(item))return {...item,reasonToken,reason:'2015년 Andrew Schroeder의 〈From the Sky〉는 Google Books의 소설 전자책 기록이며 만화 판본 여부가 확인되지 않았어요. 이 연결은 탐색 후보로만 제안합니다.',connectionBasis:'pending-reason',reasonEvidence:{status:'needs-review',mode,citations:[]}};
 const selectedAC=ac&&exactReasonAC(source,item,mode);
 const proof=selectedAC&&item.reason===selectedAC.reason?selectedAC:exactReasonM(source,item,mode);
 if(proof&&!item.exploratory)return {...item,reasonToken,reason:proof.reason,connectionBasis:'verified-pair',reasonEvidence:{status:'source-checked',id:proof.id,mode,receipt:proof.receipt,...(proof.discoveryFrom?{lens:proof.discoveryFrom}:{}),citations:proof.citations.map(({edition,source,label,facet,kind})=>({edition,source,label,facet,kind}))}};
 const hypothesis=!item.exploratory&&legacyHypothesisM(source,item,mode,item.reason,item.connectionBasis);if(hypothesis)return {...item,reasonToken,reason:([source,item].some(w=>editionKey(w)==='ANIME|1995|신세기 에반게리온')?hypothesis.reason.replace('신지가 기다리던 아버지의 편지에는 아들이 맡아야 할 전투가 들어 있다','아버지의 부름을 받고 네르프 기지에 도착한 신지는 그 자리에서 사도와 싸우라는 임무를 받는다'):hypothesis.reason).replace('박 사장네 식탁 밑으로 숨는 순간 기택네는 고용주가 저녁에 나누는 진짜 대화를 듣는다','박 사장네 거실의 낮은 커피테이블 밑에 숨은 기택·기우·기정은 소파의 박 부부 대화를 듣는다'),connectionBasis:hypothesis.basis,reasonEvidence:{status:'editorial-hypothesis',mode,citations:[],legacyBasis:item.connectionBasis,modeFitUnverified:true}};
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
  if(!candidate||!recommendationReady(candidate)||!exactReasonAC(source,candidate,mode))continue;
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
