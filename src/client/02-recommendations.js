const modePreview=new URLSearchParams(location.search).get('modePreview')==='130'?'v130':undefined;
modePreview&&import('/e.js?v=130.7');
const instantJob=fetch('/search-catalog.json?v=3')
  .then(r=>r.ok?r.json():Promise.reject())
  .then(refs=>instantReferences=Array.isArray(refs)&&refs.length?refs:instantReferences)
  .catch(()=>loadWorkReferences().then(refs=>instantReferences=refs.length?refs.filter(w=>w.posterUrl&&w.year&&!w.directOnly&&w.catalogStatus!=='quarantined'):instantReferences));
let refsJob;
const hiddenTitles = new Set();
let recentTitles=[],cardKey=referenceKey;
const recTrail=[];
function noteDeck(key,items){
  for(const w of items){
    const title=w.title, reason=w.reasonToken||w.curatedReason||w.reason||'';
    if(recTrail.some(e=>e.key===key&&e.title===title&&e.reason===reason))continue;
    recTrail.push({key,title,reason,...(w.continuityReservation?{continuityReservation:w.continuityReservation}:{})});
  }
  if(recTrail.length>90)recTrail.splice(0,recTrail.length-90);
}
let alreadyArchived=()=>false;
function refreshArchiveTitles(){
  alreadyArchived=archiveTitleIndex([...archive.map(id=>works[id]),...(window.trial?.activeWorks()||[])],cardKey).has;
}
function invalidateRecommendations(){
  window.facetAF?.(0);
  recAbort?.abort();
  deckCache.clear();
  refreshArchiveTitles();
}
instantJob.then(refs=>{cardKey=cardTitleKey(refs);refreshArchiveTitles()});
const canSuggest = work => ![works[current].title,...recentTitles].some(t=>cardKey(t)===cardKey(work.title)) && !archive.includes(work.id) && !alreadyArchived(work) && !hiddenTitles.has(cardKey(work.title));
function loadWorkReferences() {
  return refsJob ||= fetch('/work-reference.json?v=17')
    .then(response => response.ok ? response.json() : Promise.reject())
    .then(items => Array.isArray(items) ? items : [])
    .catch(() => { refsJob = null; return []; });
}

// @internal Attribution belongs to the active visit, never to a cached work.
let arrival=null, observationKey='', observer;
const seenCards=new Set(), eventQueue=[];
function flushRecEvents(){
  while(eventQueue.length){
    const events=eventQueue.splice(0,6);
    void nativeFetch('/api/recommendation-events',{method:'POST',keepalive:true,credentials:'omit',
      headers:{'content-type':'application/json',...(checkTraffic?{'x-taste-check':'1'}:{})},body:JSON.stringify({events})}).catch(()=>{});
  }
}
function queueRecEvent(eventType,dimensions){
  if(modePreview||window.trial?.activeWorks().length)return;
  if(!eventQueue.length)setTimeout(flushRecEvents,50);
  eventQueue.push({eventType,...dimensions});
}
window.addEventListener('pagehide',flushRecEvents);
const cardMedia=work=>work.mediaType||work.type||'OTHER';
const dimensionsFor=id=>({mode,sourceMediaType:cardMedia(works[current]),targetMediaType:cardMedia(works[id])});
function markSeen(id){
  if(seenCards.has(id))return;
  seenCards.add(id);
  queueRecEvent('impression',dimensionsFor(id));
}
function observeCards(){
  observer?.disconnect();
  if(!window.IntersectionObserver||document.hidden)return;
  observer=new IntersectionObserver(entries=>{
    for(const {target,intersectionRatio} of entries){
      if(!target.isConnected||document.hidden||intersectionRatio<0.5)continue;
      markSeen(target.dataset.recommendation);
      observer.unobserve(target);
    }
  },{threshold:0.5});
  for(const card of document.querySelectorAll('#recommendations [data-recommendation]'))observer.observe(card);
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)flushRecEvents();
  else observeCards();
});
async function openRecommendation(card){
  const id=card.dataset.recommendation;
  if(!works[id]||current===id||card.disabled)return;
  card.disabled=true;
  const dimensions=dimensionsFor(id);
  markSeen(id);
  queueRecEvent('click',dimensions);
  const origin={mode,sourceMediaType:dimensions.sourceMediaType,fromWorkId:current};
  await selectWork(id,{origin});
  if(current===id&&arrival===origin)queueRecEvent('open',dimensions);
}

let reasonCardJob;
function loadReasonCards(){return reasonCardJob ||= import('/reason-cards.js?v=8').catch(error=>{reasonCardJob=null;throw error})}
async function renderRecs(){
  window.facetAF?.(0);
  const box=$('#recommendations'), selected=current, tabId=mode, key=`${current}:${mode}`;
  observer?.disconnect();
  if(observationKey!==key){observationKey=key;seenCards.clear()}
  const scope=mode==='discovery'?'discovery':'featured';
  const tab=$('#modeTabs [aria-selected="true"]');
  $('#connectionIntro').textContent=tab.dataset.intro;
  box.setAttribute('aria-labelledby',tab.id);
  // @internal Do not contaminate an authenticated first deck with a premature anonymous exposure.
  if(!navReady||!$('#archiveView').hidden||(!authResolved&&(authSession?.access_token||readStoredAuth()?.access_token))||(authUser&&!archiveReady&&!archiveError)){recAbort?.abort();box.setAttribute('aria-busy','true');box.innerHTML='<p class="recommendation-loading">내 취향을 불러오는 중…</p>';return;}
  recAbort?.abort();
  recAbort=new AbortController();const signal=recAbort.signal;
  const cached=deckCache.get(key);
  if(cached?.length&&cached.every(canSuggest)){try{await paintDeck(cached,signal)}catch{if(!signal.aborted)box.textContent='추천 화면을 불러오지 못했습니다. 다시 시도해 주세요.'}finally{if(!signal.aborted)box.setAttribute('aria-busy','false')}return;}
  paintPosterOrbit(works[selected]);
  box.setAttribute('aria-busy','true');
  box.innerHTML='<p class="recommendation-loading">작품을 찾는 중…</p>';
  try {
    const ctx=await navContext(signal);if(!ctx)return;
    const trail=ctx.trail,own=trail.filter(e=>e.key.slice(0,e.key.lastIndexOf(':'))===selected);
    const shown=own.slice(-18).map(e=>e.title);
    // Only actual previously presented decks of this source establish
    // mode history; no synthetic exposure, user account, or fake save.
    const priorModes=[...new Set(own.map(e=>e.key.slice(e.key.lastIndexOf(':')+1)).filter(m=>['discovery','story','mood','idea','visual','deep'].includes(m)))];
    const rest=trail.filter(e=>!own.includes(e)).map(e=>e.title);
    const rs=trail.map(e=>[e.title,e.reason]);
    const response=await fetch('/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json'},signal,
      body:JSON.stringify({modePreview,work:{...works[selected],id:selected},mode:scope==='discovery'?'deep':tabId,scope,recent:ctx.recent,shown,exposed:rest,previousReasons:rs,priorModes,continuityReservations:trail.map(e=>e.continuityReservation).filter(Boolean).slice(-18),...window.trial?.payload()})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error);
    if(signal.aborted || selected!==current || tabId!==mode)return;
    if(window.trial?.active())window.trial.summary(data.trial);
    const items=[];
    for(const item of data.items||[])if(items.length<3&&canSuggest(item)&&!items.some(work=>cardKey(work.title)===cardKey(item.title)))items.push(item);

    if(items.length===3||modePreview&&/^(deep|visual)$/.test(mode))deckCache.set(key,items);
    const persisted=items.filter(item=>item.persisted);
    connectionGraph=[...persisted,...connectionGraph.filter(x=>!persisted.some(y=>y.fromWorkId===x.fromWorkId&&y.id===x.id&&String(y.mode).split(':')[0]===String(x.mode).split(':')[0]))];
    await paintDeck(items,signal);
    if(signal.aborted)return;
    if(!items.length)box.textContent=mode==='visual'?'이 판본은 비교할 화면 구성이나 연출 근거가 아직 부족해요. 다른 탭을 살펴보세요.':'지금 이 관점으로 추천할 근거가 충분한 작품이 없어요.';
  } catch(error) {
    if(!signal.aborted){if(window.trial?.active())window.trial.summary({unavailable:true});let rescue=[];if(!modePreview&&!authUser&&!window.trial?.activeWorks().length&&scope==='featured')try{rescue=(await import('/reason-evidence.js?v=3')).fallbackDeck(selected,tabId,await instantJob,withWorkReference,canSuggest,hasWorkRecognition).filter(w=>!recTrail.some(e=>cardKey(e.title)===cardKey(w.title)))}catch{}if(signal.aborted)return;if(rescue.length)try{await paintDeck(rescue.slice(0,3),signal)}catch{if(!signal.aborted)box.textContent='추천 화면을 불러오지 못했습니다.'}else box.textContent='연결 작품을 불러오지 못했습니다. 다시 시도해 주세요.';}
  } finally {
    if(!signal.aborted)box.setAttribute('aria-busy','false');
  }
}
async function paintDeck(items,signal){
  const {renderRecCard}=await loadReasonCards();if(signal.aborted)return;
  noteDeck(`${current}:${mode}`,items);
  const intro=$('#modeTabs [aria-selected="true"]').dataset.intro;
  $('#connectionIntro').textContent=items.some(w=>w.archiveMatch)
    ?intro+(window.trial?.active()?' · 임시 성좌에서 좋아한 작품의 특징도 반영했어요.':' · 내 성좌에서 별점 4점 이상을 준 작품의 특징도 반영했어요.') : intro;
  // @internal Matches describe this recommendation, never a reusable work.
  items.forEach(({archiveMatch,personalization,continuityReservation,...w})=>works[w.id]={...works[w.id],...w});
  paintPosterOrbit(works[current],items);$('#recommendations').innerHTML=items.length?items.map(renderRecCard).join(''):'<div class="recommendation-loading">이 모드에서 충분히 닮은 작품을 찾지 못했습니다.</div>';observeCards();window.facetAF?.(1)}
async function sendRecommendationFeedback(button){if(window.trial?.feedback(button))return;const value=Number(button.dataset.feedback),card=button.closest('.rec-card');let sharedTags=[];try{sharedTags=JSON.parse(button.dataset.shared||'[]')}catch{}button.disabled=true;try{const r=await fetch('/api/recommendation-feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fromWorkId:button.dataset.from,toWorkId:button.dataset.to,mode:button.dataset.mode,value,sharedTags,discovery:mode==='discovery',sourceMediaType:button.dataset.sourceMedia,targetMediaType:button.dataset.targetMedia})}),data=await r.json();if(!r.ok)throw new Error(data.error||'feedback');if(value===-1){
  hiddenTitles.add(cardKey(works[button.dataset.to].title));
  window.facetAF?.(1);
  const key=`${current}:${mode}`, visible=deckCache.get(key);
  for(const [cachedKey,items] of deckCache){
    if(items.some(item=>!canSuggest(item)))deckCache.delete(cachedKey);
  }
  card.remove();
  paintPosterOrbit(works[current],visible?.filter(canSuggest));
  if(!$('#recommendations .rec-card'))renderRecs();
  toast('추천을 숨겼어요.');
}else{navReset();deckCache.clear();button.classList.add('selected');toast(data.learnedTags?'이 취향의 결을 다음 추천에 반영할게요.':'좋은 연결로 기억했어요.')}}catch(error){button.disabled=false;toast(error.message||'반응을 저장하지 못했습니다.')}}
async function selectWork(id,{scrollToDetails=true,origin=null,restore=null}={}){
  if(!Object.hasOwn(works,id))return;
  const turn=++navigationTurn;
  window.facetAF?.(0);
  setSearchOpen(false);
  recAbort?.abort();deckCache.clear();
  if(restore){recentTitles=[];recTrail.length=0;}
  else if(id!==current)recentTitles=origin||!scrollToDetails?[...recentTitles,works[current].title].slice(-10):[];
  arrival=origin;
  if(id!==current)$('#workDetails').open=true;
  current=id;
  mode=restore?.mode||'deep';
  $$('#modeTabs button').forEach(b=>{
    const active=b.dataset.mode===mode;
    b.classList.toggle('active',active);
    b.setAttribute('aria-selected',String(active));
  });
  const selected=works[id],reviewed=selected.searchIdentityVerifiedAE?selected:withWorkReference(selected,selected.searchOnly?[selected]:instantReferences);
  if(selected.searchIdentityVerifiedAE||reviewed.reviewedPosterUrl)works[id]=reviewed;
  else{
    const refs=await loadWorkReferences();
    if(current!==id||turn!==navigationTurn)return;
    works[id]=withWorkReference(works[id],refs);
  }
  showView(restore?.view||'discover',{restore:true,render:false});
  saveWorkLocation(!!restore);
  renderWork();
  $('#searchInput').value='';
  if(scrollToDetails)$('#workSection').scrollIntoView({
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'
  });
}
