// Opt-in, read-only v130 semantic preview. Stable ranker stays v129 pending release gates.
// A read-only correction for Urasawa's 1994 manga only (not the television
// series, titlesakes or a database migration). Historical personal IDs still
// exclude an edition saved before the provider collision was found.
function exactUrasawaPreviewH(w){return editionKey(w)==='MANGA|1994|몬스터'&&(!w.creator||/(?:우라사와|Urasawa|浦沢)/i.test(w.creator));}
function canonicalPreviewIDH(w){
 return exactUrasawaPreviewH(w)&&[w.id,w.providerId].includes('anilist:139395')?{...w,id:'anilist:30001',providerId:'anilist:30001'}:w;
}
async function recommendationsPreviewV130(request,env,context){let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}if(!payload||typeof payload!=='object'||Array.isArray(payload))return json({error:'추천할 작품 정보가 올바르지 않습니다.'},400);const source=normalizeWork(payload.work||{}),mode=['story','mood','idea','visual','deep'].includes(payload.mode)?payload.mode:'deep';if(!source.id||!source.title)return json({error:'추천할 작품 정보가 올바르지 않습니다.'},400);
const user=await currentUser(request),sourceAnalysis=connectionAnalysis(source,payload.work?.analysis),discovery=payload.scope==='discovery';
const activeMode=discovery?'discovery':mode;
let feedback=[],archiveRows=[];
if(user&&dbReady(env)){
  const [votes,shelf]=await Promise.allSettled(tasteInputs(env,user,{forRanking:true}));
  feedback=votes.value||[];archiveRows=shelf.value||[];
}else if(!user){archiveRows=guestTrialRows(payload,user);}
const {affinity}=preferenceSignals(feedback);
const rejected=new Set(),rejectedTitleKeys=new Set(!user&&Array.isArray(payload.trialHidden)?payload.trialHidden.slice(-30).filter(x=>typeof x==='string').map(x=>cardKey(x.slice(0,240))):[]);
for(const row of feedback)if(Number(row.value)<0){
  rejected.add(row.to_work_id);
  if(row.to_work_title_key)rejectedTitleKeys.add(cardKey(row.to_work_title_key));
}
// Exposure is ephemeral and bounded. Keep only work titles and public recommendation text.
const previousReasons=new Map();
for(const row of (Array.isArray(payload.previousReasons)?payload.previousReasons.slice(-90):[])){
  if(!Array.isArray(row)||typeof row[0]!=='string'||typeof row[1]!=='string')continue;
  const k=cardKey(row[0].slice(0,240)), reason=row[1].slice(0,500);
  if(!k||!reason)continue;
  if(!previousReasons.has(k))previousReasons.set(k,new Set());
  previousReasons.get(k).add(reason);
}
const keys=(input,limit)=>Array.isArray(input)?input.slice(-limit).filter(t=>typeof t==='string').map(t=>cardKey(t.slice(0,240))).filter(Boolean):[];
// Repeat exposure is a ranking signal, never a reason to drop a good match in a thin pool.
// A visit is different: exclude the entire reviewed title, even if its provider ID changes.
const shown=new Map(),prior=keys(payload.shown,18),exposed=new Set(keys(payload.exposed,90));
for(const key of prior)shown.set(key,(shown.get(key)||0)+1);
const visited=new Set([cardKey(source.title),...keys(payload.recent,10)].filter(Boolean));
const wasVisited=w=>visited.has(cardKey(w.title))||visited.has(cardKey(w.originalTitle));
const alreadySaved=archiveTitleIndex(archiveRows.map(r=>r.work_json),cardKey).has;
const sourceFeedback=new Map(feedback.filter(row=>row.from_work_id===source.id&&row.connection_mode===mode).map(row=>[row.to_work_id,Number(row.value)||0]));
const excluded=new Set([source.id,...archiveRows.map(row=>row.work_id),...rejected]);
const available=work=>!v130SameKnownEdition(source,work)&&!excluded.has(work.id)&&!excluded.has(canonicalPreviewIDH(work).id)&&!rejectedTitleKeys.has(cardKey(work.title))&&!rejectedTitleKeys.has(cardKey(work.originalTitle))&&!wasVisited(work)&&!alreadySaved(work);
for(const candidate of publicCandidates)if(rejected.has(candidate.id))rejectedTitleKeys.add(cardKey(candidate.title));
const taste=archiveTaste(archiveRows,affinity);
const diagnostics={excludedSaved:archiveRows.length,rejected:rejected.size,preferenceTags:affinity.size,globalFeedbackSignals:feedback.length,
  archiveSignals:taste.count,archivePreferenceTags:taste.weights.size,dimensions:LEXICON.length};
const feedbackValue=item=>Math.max(-.12,Math.min(.12,(item.sharedTags||[]).reduce((sum,tag)=>sum+(affinity.get(tag)||0)*.025,0)));
const present=(item,match)=>({...item,...(match?{archiveMatch:match}:{}),personalization:Number((feedbackValue(item)+(match?.boost||0)).toFixed(4))});
const queries=[];for(const tag of sourceAnalysis.tags){const seed=PUBLIC_TAG_SEEDS[tag.tag];if(seed&&!queries.includes(seed))queries.push(seed);if(queries.length===2)break}if(!queries.includes(source.title))queries.push(source.title);for(const seed of PUBLIC_MODE_SEEDS[mode]||PUBLIC_MODE_SEEDS.deep){if(queries.length>=3)break;if(!queries.includes(seed))queries.push(seed)}const catalog=await catalogMatches(env,sourceAnalysis,excluded,mode);
const sourceTitle=recommendationTitleKey(source.title),sourceModeVector=weightedVectorValues(sourceAnalysis.tags,mode),sourceOverallVector=vectorValues(sourceAnalysis.tags);
const sourceSupport=supportedTasteTags(source,sourceAnalysis);
const rank=pool=>pool
  .filter(work=>(activeMode!=='deep'||deepNeighborsV130.get(editionKey(source))?.has(editionKey(work)))&&allowsScopedClaimH(source,work,activeMode)&&available(work)&&(!discovery||!hasWorkRecognition(work)))
  .map(work=>{
    const normalized=immutableCandidateMetadata.get(work)||normalizeWork(work);
    const profile=reviewedProfiles.get(work.id),analysis=profile?.analysis||connectionAnalysis(normalized,work._catalogAnalysis);
    const shared=sourceAnalysis.tags.filter(a=>a.score>.27&&analysis.tags.some(b=>b.tag===a.tag&&b.score>.27)).sort((a,b)=>Number(b.category===MODE_CATEGORY[mode])-Number(a.category===MODE_CATEGORY[mode])||b.score-a.score);
    const modeSimilarity=cosineSimilarity(sourceModeVector,profile?.vectors[mode]||weightedVectorValues(analysis.tags,mode));
    const overallSimilarity=cosineSimilarity(sourceOverallVector,profile?.vectors.deep||vectorValues(analysis.tags));
    const pgSimilarity=Math.max(0,Math.min(1,Number(work._catalogSimilarity)||0));
    const vectorScore=pgSimilarity?pgSimilarity*.28+modeSimilarity*.42+overallSimilarity*.30:modeSimilarity*.56+overallSimilarity*.44;
    const proof=(activeMode==='visual'?editorialVisualH(source,normalized):null)||modeProof(source,normalized,activeMode);
    if(!allowsScopedClaimH(source,work,activeMode,proof?.evidence))return null;
    if(activeMode==='deep'&&!proof)return null;
    if(work._sourcedPreview&&proof?.tier!=='sourced-facets')return null;
    const crossMedia=normalized.media_type!==source.media_type,metadataBonus=(work.posterUrl?.015:0)+(work.description?.015:0);
    const feedbackBoost=(sourceFeedback.get(work.id)||0)*.08+Math.max(-.12,Math.min(.12,shared.reduce((n,t)=>n+(affinity.get(t.tag)||0)*.025,0)));
    const axis=MODE_CATEGORY[mode];
    const targetSupport=supportedTasteTags(normalized,analysis);
    const strength=t=>Math.min(sourceSupport.get(t.tag)||0,targetSupport.get(t.tag)||0);
    shared.sort((a,b)=>strength(b)-strength(a));
    const supported=shared.filter(t=>strength(t)>0);
    const direct=sharedScene(source,normalized,mode);
    const motif=motifLink(source,normalized,mode);
    if(motif&&!direct){
      const a=linkIdentity(source),b=linkIdentity(normalized);
      const reviewed=editionLinks.get(editionLinkKey(a,b));
      // An adaptation sharing the very same event is not a new perspective.
      const readings=parallels.get(motif[1]);
      if(reviewed===false||(!reviewed&&readings.get(a)===readings.get(b)&&!(activeMode==='deep'&&proof?.method==='edition-pair-contrast'&&deepDivergentAdaptationsV130.has(deepKeyV130(editionKey(source),editionKey(normalized))))))return null;
    }
    // Corroborate a broader connection with two edition-specific observations
    // on the SAME theme. Never invent an event from a shared genre.
    const related=!direct&&!motif?relatedObservation(source,normalized,mode):null;
    if(editionLinks.get(editionLinkKey(linkIdentity(source),linkIdentity(normalized)))===false)return null;
    const scene=direct||motif;
    if(supported.length)shared.splice(0,shared.length,...supported);
    if(related&&!shared.some(t=>t.tag===related.tag))shared.unshift({tag:related.tag});
    if(scene&&!shared.length)shared.push({tag:scene[3]||motif?.[3]||'공통 장면'});
    if(motif&&sourceSupport.has(motif[3])&&!shared.some(t=>t.tag===motif[3]))shared.unshift({tag:motif[3]});
    // A reviewed story link should not automatically dominate visual or mood results.
    const sceneWeight=direct ? (direct[0]===mode ? .72 : mode==='deep' ? .55 : .29) : motif ? (motif[0]===mode ? .43 : .33) : 0;
    const baseSimilarity=vectorScore+(1-vectorScore)*(sceneWeight||(related?.32:0));
    // Independent mode evidence may identify formal affinities with disjoint subject matter.
    const similarity=proof?Math.max(baseSimilarity,proof.score*.82):baseSimilarity;
    if(proof&&!shared.length)shared.push({tag:activeMode==='visual'?(formTerms[proof.axis]||'시각적 형식'):({story:'사건과 선택',mood:'정서와 여운',idea:'가치의 충돌',deep:'매체를 잇는 구조',discovery:'새로운 표현 방식'})[activeMode]});

    const focus=axis?Math.min(2,analysis.tags.filter(t=>t.score>.5&&t.category===axis).length)*.13:0;
    const tieBreak=(stableHash([sourceTitle,mode,work.title].join('|'))%100)*.0007;
    // Score documented overlap, not the presence, length, or polish of a pair line.
    const sceneBoost=sceneWeight*.8+(direct ? .15 : 0)+(axis&&supported.some(t=>t.category===axis) ? .14 : 0);
    const relevance=sceneBoost+Math.min(3,shared.length)*.07+focus+tieBreak+(mode==='deep'?Math.min(2,supported.length)*.08:0)-(supported.length||scene?0:.35);
    const key=cardKey(work.title),times=shown.get(key)||0;
    const repeatCost=times ? Math.min(1.1,.55+times*.25) : exposed.has(key) ? .28 : 0;
    const evidence=taste.weights.size&&similarity>=.32&&shared.length
      ?[...targetSupport]:[];
    const match=archiveFit(taste,evidence,mode);
    return{work,shared,scene,motif,related,proof,overallSimilarity,supportedCount:supported.length,pgSimilarity,repeatCost,match,evidence,similarity:Math.max(.2,similarity),score:similarity+(crossMedia?.16:0)+(mode==='deep'&&crossMedia?.06:0)+metadataBonus+feedbackBoost+relevance+recognitionBoost(work)*.52+(match?.boost||0)*2+modeRankPriority(activeMode,proof,{overall:overallSimilarity,crossMedia,newToSession:!times&&!exposed.has(key),related:!!related,tagSupport:Math.min(2,supported.length)})-repeatCost};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);

const localCandidates=[...PREFERRED_LITERARY_BOOKS,...catalog,...PUBLIC_FALLBACK_CATALOG];
// Search-only is not blanket permission to recommend. Only when both
// editions have an exact independently grounded relation for this tab may a
// known public metadata result re-enter this read-only, non-persisted pool.
const extra=[...(activeMode==='visual'?visualSeedWorks:[])];
const groups=independentPairGroups.get(editionKey(source));
{
 const peers=activeMode==='deep'?new Set(deepNeighborsV130.get(editionKey(source))||[]):typedPeerKeysV130(editionKey(source),activeMode);
 if(activeMode!=='deep')for(const [key,list] of groups||[])if(key===activeMode||['discovery','deep'].includes(activeMode))for(const set of list)for(const k of set.keys)peers.add(k);
 for(const ref of WORK_REFERENCES){
  const k=editionKey(ref);
  if(!ref.searchOnly||!peers.has(k)||!ref.posterUrl||!ref.creator||ref.directOnly||ref.catalogStatus==='quarantined'||!(activeMode==='deep'?deepExactProofV130(source,ref):independentFacetProof(source,ref,activeMode)||typedFacetProofV130(source,ref,activeMode)))continue;
  const id=ref.id||ref.providerId||(activeMode==='deep' ? VERIFIED_PUBLIC_DEEP_IDS_V130.get(k) : null);if(!id||CATALOG_NON_WORK_IDS.has(id))continue;
  const f=INDEPENDENT_V130.get(k)||(activeMode==='deep'&&DEEP_ONLY_H.get(k)),detail=f.story||f.idea||f.mood||f.form;
  extra.push({...ref,id,description:detail.text,editorialIntro:detail.text,source:'판본 검수 실험',_sourcedPreview:true});
 }
}
const appendExtras=items=>[...items,...extra.filter(e=>!items.some(w=>editionKey(w)===editionKey(e)))];
let ranked=rank(appendExtras(catalog.length?connectionPool(localCandidates):publicCandidates));
const relevant=item=>item.similarity>=.32&&item.shared.length;
const cross=item=>item.work.mediaType!==source.media_type;
// First qualify by content, not by whether someone has already written prose.
// Out-of-catalog work may have only a provider synopsis, not an edition sheet.
 // Keep its metadata suggestions distinctly labeled; never fill VISUAL with plot.
const previewAllowed=activeMode!=='deep'&&activeMode!=='visual'&&!motifDetails(source)&&!sceneIndex.has(editionKey(source));
const linkedEnough=x=>relevant(x)&&(!!x.proof||previewAllowed&&v130TrustsLegacy(source,x.work,activeMode)&&x.supportedCount>0);
const select=(candidates)=>{
  const fresh=x=>!shown.has(cardKey(x.work.title))&&!exposed.has(cardKey(x.work.title));
  let trusted=candidates.filter(linkedEnough);
  // Three documented film-form contrasts should not be spent on a less
  // diagnostic tab when enough unrelated, fresh, qualified candidates remain.
  if(!['visual','discovery','deep'].includes(activeMode)&&formSourceH.has(editionKey(source))){
   const other=trusted.filter(x=>!editorialVisualH(source,x.work));
   if(new Set(other.filter(x=>fresh(x)&&x.proof).map(x=>cardKey(x.work.title))).size>=3)trusted=other;
  }
  const sorted=[...trusted].sort((a,b)=>Number(Boolean(b.scene))-Number(Boolean(a.scene))||b.overallSimilarity-a.overallSimilarity||cardKey(a.work.title).localeCompare(cardKey(b.work.title)));
  const reserves=!discovery&&activeMode!=='visual'&&(shown.size||exposed.size)?new Set(sorted.filter(x=>fresh(x)&&!hasWorkRecognition(x.work)&&cross(x)).slice(0,3)):new Set();
  const unreserved=trusted.filter(x=>!reserves.has(x));
  const pool=unreserved.filter(x=>fresh(x)).length>=3?unreserved:trusted;
  const unique=list=>new Set(list.map(x=>cardKey(x.work.title))).size;
  const unseen=pool.filter(fresh),crossFresh=unseen.filter(cross);
 const high=x=>x.proof?.tier==='sourced-facets'||x.proof?.explicit;
 const highFresh=unseen.filter(high);
  const tailored=activeMode==='visual';
  const eligible=unique(highFresh)>=3?highFresh:tailored?(unique(unseen)>=3?unseen:pool):unique(crossFresh)>=3?crossFresh:unique(unseen)>=3?unseen:pool;
  const scored=eligible.map(x=>({...x,score:x.score+(fresh(x)?6:0)}));
  return diverseRecommendations(scored,3,tailored?'':source.media_type,mode);
};
let chosen=select(ranked);
const catalogFirst=chosen.length===3&&new Set(chosen.map(item=>item.work.mediaType)).size>=2;
let indexed=0;
if(!catalogFirst&&activeMode!=='deep'&&activeMode!=='visual'&&!motifDetails(source)){
  const signal=AbortSignal.timeout(1500);
  const batches=await Promise.all(queries.map(query=>recommendationSearch(query,env,signal)));
  const external=recommendationDedupe(batches.flat());
  indexed=0; // No catalog writes or source/provider mutations in preview.
  if(external.length)ranked=rank(appendExtras(connectionPool([...localCandidates,...external])));
  chosen=select(ranked);
  // If a query itself has no verifiable signal (for example a blank custom
  // work), offer a clearly labelled browse slot rather than claiming affinity.
  // A known work with an exhausted pool gets a short deck, never filler.
  if(activeMode!=='visual'&&chosen.length<3&&!motifDetails(source)&&!visualFormProfiles.has(editionKey(source))&&!supportedTasteTags(source,sourceAnalysis).size){
    const used=new Set(chosen.map(item=>cardKey(item.work.title)));
    const browse=ranked.filter(item=>!item.shared.length&&!used.has(cardKey(item.work.title)));
    for(const next of diverseRecommendations(browse,3-chosen.length,source.media_type,mode)){
      chosen.push({...next,exploratory:true,similarity:0,match:null});
    }
  }
}
// Avoid returning an earlier trio in a new order in very small pools.
if(prior.length>=3&&chosen.length===3){
  const sig=list=>list.slice().sort().join('|'),previous=new Set();
  for(let i=0;i+3<=prior.length;i+=3)previous.add(sig(prior.slice(i,i+3)));
  const titles=chosen.map(x=>cardKey(x.work.title));
  if(previous.has(sig(titles))){
    const represented=ranked.filter(linkedEnough);
    const next=represented.find(x=>!titles.includes(cardKey(x.work.title))&&!previous.has(sig([...titles.slice(0,2),cardKey(x.work.title)])));
    if(next)chosen[2]=next;
  }
}
const usedTitles=new Set();
const visualFactKeyJ=(work,reason)=>JSON.stringify([editionKey(source),source.id,editionKey(work),work.id,reason]);
const fixVisualTextJ=(text,rules)=>typeof text==='string'?rules.reduce((value,r)=>value.replaceAll(r.old,r.replacement),text):text;
function compose(item){
  if(!v130TrustsLegacy(source,item.work,activeMode)&&!item.proof)return null;
  if(!item.proof&&previewAllowed&&!item.exploratory){
    const lens=item.shared[0]?.tag;if(!lens)return null;
    const intro=item.work.editorialIntro||item.work.description;
    if(!intro)return null;
    const reason='작품 소개 기준 후보 · '+lens+' — '+intro;
    if(previousReasons.get(cardKey(item.work.title))?.has(reason))return null;
    return {reason,basis:'metadata-preview'};
  }
  if(item.proof){
    const {evidence,axis}=item.proof,old=previousReasons.get(cardKey(item.work.title));
    const corrected=activeMode==='visual'?fixVisualTextJ(evidence,VISUAL_FACTS_J.get(visualFactKeyJ(item.work,evidence))||[]):evidence;
    if(old?.has(evidence)||old?.has(corrected)||item.proof.bridge&&old&&[...old].some(t=>t.startsWith(item.proof.bridge.slice(0,500)))||old&&item.proof.details?.length===2&&[...old].some(copy=>item.proof.details.every(detail=>copy.includes(detail))))return null;
    return {reason:evidence,basis:item.proof.explicit?'pair':item.scene?.[0]===activeMode&&item.scene[2]===evidence?'scene':'mode',axis};
  }
  if(item.exploratory)return {reason:'공통 근거 미확인 · 둘러볼 작품입니다.',basis:'browse'};
  return null;
}
const baseItems=[],byId=new Map();
const admit=item=>{
  const k=cardKey(item.work.title);
  if(usedTitles.has(k))return;
  const copy=compose(item);if(!copy||v130DisprovenSourceText(copy.reason)||!allowsScopedClaimH(source,item.work,activeMode,copy.reason))return;
  usedTitles.add(k);byId.set(item.work.id,item);
  baseItems.push({...stripCatalogMeta(item.work),similarity:Number(item.similarity.toFixed(4)),
    sharedTags:item.shared.slice(0,3).map(tag=>tag.tag),exploratory:Boolean(item.exploratory),reason:copy.reason,connectionBasis:copy.basis,modeEvidence:item.proof?{mode:activeMode,axis:item.proof.axis,tier:item.proof.tier||(item.proof.explicit?'editorial':'structural'),details:item.proof.details,...(item.proof.citations?{citations:item.proof.citations}:{}),...(item.proof.method?{method:item.proof.method}:{}),...(item.proof.fields?{facets:item.proof.fields}:{}),...(item.proof.bridge?{bridge:item.proof.bridge}:{})}:null,
    fromWorkId:source.id,mode,feedback:sourceFeedback.get(item.work.id)||0});
};
for(const x of chosen)admit(x);
if(baseItems.length<3){
  // A repeated card with no new evidence is replaced, never padded by talk.
  const backups=ranked.filter(linkedEnough).sort((a,b)=>Number(!previousReasons.has(cardKey(b.work.title)))-Number(!previousReasons.has(cardKey(a.work.title)))||Number(b.proof?.tier==='sourced-facets')-Number(a.proof?.tier==='sourced-facets')||Number(cross(b))-Number(cross(a))||b.score-a.score);
  for(const x of backups){if(baseItems.length>=3)break;admit(x)}
}
// Fill vacant VISUAL slots only. Do not substitute weaker comparisons for an
// existing recommendation or add source-work evidence to the other modes.
// Prefer unexposed work, then personal fit; reason length contributes nothing.
if(activeMode==='visual'&&baseItems.length<3){
 const supplement=visualCandidatesI(source).filter(work=>available(work)&&allowsScopedClaimH(source,work,activeMode)&&editionLinks.get(editionLinkKey(linkIdentity(source),linkIdentity(work)))!==false)
 .map(work=>{
  const proof=visualExactProofI(source,work);const norm=normalizeWork(work),analysis=connectionAnalysis(norm),evidence=[...supportedTasteTags(norm,analysis)];
  const match=archiveFit(taste,evidence,mode),fresh=!shown.has(cardKey(work.title))&&!exposed.has(cardKey(work.title));
  return {work,proof,match,visualSupplementI:true,similarity:.98,shared:[{tag:'시각적 표현 기법'}],score:-20+(fresh?2:0)+(match?.boost||0)};
 }).filter(x=>x.proof).sort((a,b)=>b.score-a.score||a.work.id.localeCompare(b.work.id));
 for(const x of supplement){if(baseItems.length>=3)break;admit(x);}
}
const items=baseItems.map((item,i)=>present({...item,persisted:false},byId.get(item.id).match)) .sort((a,b)=>{
    const quality=w=>w.modeEvidence?.tier==='sourced-facets'||w.modeEvidence?.tier==='editorial'?1:0;
    // Do not undo the tab's own scoring by a generic awards/popularity sort.
    return Number(Boolean(byId.get(a.id)?.visualSupplementI))-Number(Boolean(byId.get(b.id)?.visualSupplementI))||quality(b)-quality(a)||(byId.get(b.id)?.score||0)-(byId.get(a.id)?.score||0)||compareConnectionRank(a,b);
  });
// Attach independently checked citations only AFTER selection and sorting.
// The original reason and exact provider IDs must match the frozen replay.
if(activeMode==='visual')for(const item of items){
 const keyJ=visualFactKeyJ(item,item.reason);
 const reviewed=VISUAL_LEGACY_J.get(keyJ);
 if(reviewed&&item.modeEvidence)item.modeEvidence={...item.modeEvidence,citations:[...(item.modeEvidence.citations||[]).filter(x=>x.facet!=='form'),...reviewed.citations],legacyAudit:reviewed.auditId};
 const factFixes=VISUAL_FACTS_J.get(keyJ);
 if(factFixes&&item.modeEvidence){
  item.reason=fixVisualTextJ(item.reason,factFixes);
  if(item.modeEvidence.details)item.modeEvidence.details=item.modeEvidence.details.map(t=>fixVisualTextJ(t,factFixes));
  if(item.modeEvidence.bridge)item.modeEvidence.bridge=fixVisualTextJ(item.modeEvidence.bridge,factFixes);
  item.modeEvidence.legacyFactCorrections=factFixes.map(({id,edition,source,anchor})=>({id,edition,source,anchor}));
 }
}
// Independent K replacements may change only an exact frozen weak VISUAL receipt,
// after original scoring, order and previous J citation/copy fixes. Never
// silently replace a validated pair, saved/hidden/visited work, or pad a gap.
let finalItems=items,visualHeldK=[];
if(activeMode==='visual'){
 const priorTitles=new Set(items.map(w=>cardKey(w.title))),inserted=new Set();
 finalItems=[];
 for(const old of items){
  if(old.modeEvidence?.legacyAudit){finalItems.push(old);continue;}
  const keyK=visualFactKeyJ(old,old.reason),fixed=VISUAL_REPLACEMENTS_K.get(keyK)||[],hold=VISUAL_HOLDS_K.get(keyK);
  const candidates=[];
  for(const edge of fixed){
   if(edge.identityRepaired&&source.creator!==edge.sourceCreator)continue;
   const refs=WORK_REFERENCES.filter(w=>editionKey(w)===edge.target&&w.creator===edge.targetCreator&&([w.id,w.providerId,w.canonicalKey?'catalog:'+w.canonicalKey:null].includes(edge.targetId)||edge.targetIdentityVerified||edge.targetLocalAliasVerified));
   if(refs.length!==1)continue;
   const work={...refs[0],id:edge.targetId,source:'검수 카탈로그'},k=cardKey(work.title);
   if(priorTitles.has(k)||inserted.has(k)||shown.has(k)||exposed.has(k)||!available(work)||!allowsScopedClaimH(source,work,activeMode)||editionLinks.get(editionLinkKey(linkIdentity(source),linkIdentity(work)))===false)continue;
   const reason=edge.bridge+'\n〈'+source.title+'〉 '+edge.visualA.text+'\n〈'+work.title+'〉 '+edge.visualB.text;
   if(previousReasons.has(k)||!allowsScopedClaimH(source,work,activeMode,reason)||v130DisprovenSourceText(reason))continue;
   const norm=normalizeWork(work),match=archiveFit(taste,[...supportedTasteTags(norm,connectionAnalysis(norm))],mode);
   candidates.push({edge,work,k,reason,match});
  }
  candidates.sort((a,b)=>(b.match?.boost||0)-(a.match?.boost||0)||a.work.id.localeCompare(b.work.id));
  const next=candidates[0];
  // Established explicit positive source feedback is retained unless the
  // original visual claim independently failed as factual/non-visual.
  if(next&&(!(sourceFeedback.get(old.id)>0)||hold)){
   inserted.add(next.k);const {edge,work,reason,match}=next;
   finalItems.push(present({...stripCatalogMeta(work),sharedTags:['시각적 표현 기법'],exploratory:false,reason,connectionBasis:'pair',
      modeEvidence:{mode:'visual',axis:'visual/edition-form-replacement-k',tier:'sourced-facets',method:'edition-form-replacement-k',details:[edge.visualA.text,edge.visualB.text],
      bridge:edge.bridge,facets:['form'],citations:[{edition:editionKey(source),facet:'form',source:edge.visualA.url,label:edge.visualA.label,kind:'observed'},{edition:editionKey(work),facet:'form',source:edge.visualB.url,label:edge.visualB.label,kind:'observed'}],
      replacementK:{row:edge.row,id:edge.id,oldEdition:editionKey(old)}},fromWorkId:source.id,mode,feedback:sourceFeedback.get(work.id)||0,persisted:false},match));
  }else if(hold){visualHeldK.push({row:hold.row,reason:hold.why});}
  else {
   const reviewed=VISUAL_RETAINED_K.get(keyK);
   if(reviewed&&old.modeEvidence)old.modeEvidence={...old.modeEvidence,citations:[...(old.modeEvidence.citations||[]).filter(x=>x.facet!=='form'),...reviewed.citations],legacyAuditK:{row:reviewed.row,id:reviewed.id}};
   finalItems.push(old);
  }
 }
}
// Independent L replacements may change only an exact frozen weak VISUAL receipt,
// after previous J/K receipts. Never
// silently replace a validated pair, saved/hidden/visited work, or pad a gap.
let visualHeldL=[];
if(activeMode==='visual'){
 const kFinalItems=finalItems;
 const priorTitles=new Set(kFinalItems.map(w=>cardKey(w.title))),inserted=new Set();
 finalItems=[];
 for(const old of kFinalItems){
  if(old.modeEvidence?.legacyAudit||old.modeEvidence?.legacyAuditK||old.modeEvidence?.replacementK){finalItems.push(old);continue;}
  const keyL=visualFactKeyJ(old,old.reason),fixed=VISUAL_REPLACEMENTS_L.get(keyL)||[],hold=VISUAL_HOLDS_L.get(keyL);
  const candidates=[];
  for(const edge of fixed){
   if((edge.identityRepaired||edge.specialSource)&&source.creator!==edge.sourceCreator)continue;
   const refs=WORK_REFERENCES.filter(w=>editionKey(w)===edge.target&&w.creator===edge.targetCreator&&([w.id,w.providerId,w.canonicalKey?'catalog:'+w.canonicalKey:null].includes(edge.targetId)||edge.targetIdentityVerified||edge.targetLocalAliasVerified));
   if(refs.length!==1)continue;
   const work={...refs[0],id:edge.targetId,source:'검수 카탈로그'},k=cardKey(work.title);
   if(priorTitles.has(k)||inserted.has(k)||shown.has(k)||exposed.has(k)||!available(work)||!allowsScopedClaimH(source,work,activeMode)||editionLinks.get(editionLinkKey(linkIdentity(source),linkIdentity(work)))===false)continue;
   const reason=edge.bridge+'\n〈'+source.title+'〉 '+edge.visualA.text+'\n〈'+work.title+'〉 '+edge.visualB.text;
   if(previousReasons.has(k)||!allowsScopedClaimH(source,work,activeMode,reason)||v130DisprovenSourceText(reason))continue;
   const norm=normalizeWork(work),match=archiveFit(taste,[...supportedTasteTags(norm,connectionAnalysis(norm))],mode);
   candidates.push({edge,work,k,reason,match});
  }
  candidates.sort((a,b)=>(b.match?.boost||0)-(a.match?.boost||0)||a.work.id.localeCompare(b.work.id));
  const next=candidates[0];
  // Established explicit positive source feedback is retained unless the
  // original visual claim independently failed as factual/non-visual.
  if(next&&(!(sourceFeedback.get(old.id)>0)||hold)){
   inserted.add(next.k);const {edge,work,reason,match}=next;
   finalItems.push(present({...stripCatalogMeta(work),sharedTags:['시각적 표현 기법'],exploratory:false,reason,connectionBasis:'pair',
      modeEvidence:{mode:'visual',axis:'visual/edition-form-replacement-l',tier:'sourced-facets',method:'edition-form-replacement-l',details:[edge.visualA.text,edge.visualB.text],
      bridge:edge.bridge,facets:['form'],citations:[{edition:editionKey(source),facet:'form',source:edge.visualA.url,label:edge.visualA.label,kind:'observed'},{edition:editionKey(work),facet:'form',source:edge.visualB.url,label:edge.visualB.label,kind:'observed'}],
      replacementL:{row:edge.row,id:edge.id,oldEdition:editionKey(old)}},fromWorkId:source.id,mode,feedback:sourceFeedback.get(work.id)||0,persisted:false},match));
  }else if(hold){visualHeldL.push({row:hold.row,reason:hold.why});}
  else {
   const reviewed=VISUAL_RETAINED_L.get(keyL);
   if(reviewed&&old.modeEvidence)old.modeEvidence={...old.modeEvidence,citations:[...(old.modeEvidence.citations||[]).filter(x=>x.facet!=='form'),...reviewed.citations],legacyAuditL:{row:reviewed.row,id:reviewed.id}};
   finalItems.push(old);
  }
 }
}
return json({items:finalItems.map(canonicalPreviewIDH).map(item=>safeFactItemBB(source,azNameItem(source,item),mode)),mode,scope:discovery?'discovery':'featured',
  engine:'mode-evidence-v130-preview',cached:false,
  diagnostics:{...diagnostics,policy:activeMode,strictEvidence:!!motifDetails(source)||['deep','visual'].includes(activeMode),queries:catalogFirst?[]:queries,candidates:ranked.length,pgvectorCandidates:catalog.length,
    catalogFirst,catalogIndexed:indexed,modeWeighting:mode==='deep'?'all':'weighted',
    mediaTypes:[...new Set(finalItems.map(item=>item.mediaType))],...(activeMode==='visual'&&visualHeldK.length?{visualHeldK}:{}),...(activeMode==='visual'&&visualHeldL.length?{visualHeldL}:{}),builtInSafetyNet:true}});
}
