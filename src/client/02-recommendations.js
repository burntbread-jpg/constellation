const modePreview=new URLSearchParams(location.search).get('modePreview')==='130'?'v130':undefined;
modePreview&&import('/e.js?v=130.1');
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
    const title=w.title, reason=w.curatedReason||w.reason||'';
    if(recTrail.some(e=>e.key===key&&e.title===title&&e.reason===reason))continue;
    recTrail.push({key,title,reason});
  }
  if(recTrail.length>90)recTrail.splice(0,recTrail.length-90);
}
let alreadyArchived=()=>false;
function refreshArchiveTitles(){
  alreadyArchived=archiveTitleIndex(archive.map(id=>works[id]),cardKey).has;
}
function invalidateRecommendations(){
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

function guestDeck(id, connectionMode, references) {
  const list = recs[id]?.[connectionMode] || recs[id]?.deep || [];
  const reviewed=references.filter(ref=>!ref.searchOnly);
  return list.map(([mediaType,title,creator,reason,originalTitle]) => {
    const key = `static:${mediaType.toLowerCase()}:${encodeURIComponent(title)}`;
    const work = withWorkReference({id:key, title, creator, mediaType, originalTitle, source:'Connection Mode'}, reviewed);
    return {...work, id:work.referenceId || key, curatedReason:reason};
  }).filter(work => work.year && work.posterUrl && work.editorialIntro && canSuggest(work))
    .sort((a,b) => Number(hasWorkRecognition(b)) - Number(hasWorkRecognition(a)));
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
  if(modePreview)return;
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
async function renderRecs(){
  const box=$('#recommendations'), selected=current, tabId=mode, key=`${current}:${mode}`;
  observer?.disconnect();
  if(observationKey!==key){observationKey=key;seenCards.clear()}
  const scope=mode==='discovery'?'discovery':'featured';
  const tab=$('#modeTabs [aria-selected="true"]');
  $('#connectionIntro').textContent=tab.dataset.intro;
  box.setAttribute('aria-labelledby',tab.id);
  recAbort?.abort();
  recAbort=new AbortController();const signal=recAbort.signal;
  const cached=deckCache.get(key);
  if(cached?.length&&cached.every(canSuggest)){paintDeck(cached);box.setAttribute('aria-busy','false');return;}
  paintPosterOrbit(works[selected]);
  box.setAttribute('aria-busy','true');
  box.innerHTML='<p class="recommendation-loading">작품을 찾는 중…</p>';
  let rescue=[];
  try {
    const own=recTrail.filter(e=>e.key.slice(0,e.key.lastIndexOf(':'))===selected);
    const shown=own.slice(-18).map(e=>e.title);
    const rest=recTrail.filter(e=>!own.includes(e)).map(e=>e.title);
    const rs=recTrail.map(e=>[e.title,e.reason]);
    if(!modePreview&&!authUser&&scope==='featured'&&recs[selected]){rescue=guestDeck(selected,mode,await instantJob).filter(w=>!recTrail.some(e=>cardKey(e.title)===cardKey(w.title)));if(signal.aborted)return;if(!recTrail.length&&rescue.length>=3){deckCache.set(key,rescue);paintDeck(rescue);return}}
    const response=await fetch('/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json'},signal,
      body:JSON.stringify({modePreview,work:{...works[selected],id:selected},mode:scope==='discovery'?'deep':tabId,scope,recent:recentTitles,shown,exposed:rest,previousReasons:rs})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error);
    if(signal.aborted || selected!==current || tabId!==mode)return;
    const items=[];
    for(const item of data.items||[])if(items.length<3&&canSuggest(item)&&!items.some(work=>cardKey(work.title)===cardKey(item.title)))items.push(item);

    if(items.length===3||modePreview&&/^(deep|visual)$/.test(mode))deckCache.set(key,items);
    const persisted=items.filter(item=>item.persisted);
    connectionGraph=[...persisted,...connectionGraph.filter(x=>!persisted.some(y=>y.fromWorkId===x.fromWorkId&&y.id===x.id&&String(y.mode).split(':')[0]===String(x.mode).split(':')[0]))];
    paintDeck(items);
    if(!items.length)box.textContent=mode==='visual'?'이 판본은 비교할 화면 구성이나 연출 근거가 아직 부족해요. 다른 탭을 살펴보세요.':'지금 이 관점으로 추천할 근거가 충분한 작품이 없어요.';
  } catch(error) {
    if(!signal.aborted&&rescue.length)paintDeck(rescue.slice(0,3));
    else if(!signal.aborted)box.textContent='연결 작품을 불러오지 못했습니다. 다시 시도해 주세요.';
  } finally {
    if(!signal.aborted)box.setAttribute('aria-busy','false');
  }
}
function paintDeck(items){
  noteDeck(`${current}:${mode}`,items);
  const intro=$('#modeTabs [aria-selected="true"]').dataset.intro;
  $('#connectionIntro').textContent=items.some(w=>w.archiveMatch)
    ?intro+' · 내 성좌에서 별점 4점 이상을 준 작품의 특징도 반영했어요.' : intro;
  // @internal Matches describe this recommendation, never a reusable work.
  items.forEach(({archiveMatch,personalization,...w})=>works[w.id]={...works[w.id],...w});
  paintPosterOrbit(works[current],items);$('#recommendations').innerHTML=items.length?items.map(w=>{
  if(w.curatedReason)return`<article class="rec-card rec-action"><button class="rec-open" data-recommendation="${esc(w.id)}"><span class="type">${esc(w.mediaType)}</span><h4>${esc(w.title)}</h4><span class="creator">${esc(w.creator)}</span><p class="reason">“${esc(w.editorialIntro||w.curatedReason)}”</p><small>${esc(w.recognition?.[0]?.label||'')}</small></button></article>`;
  const fallback=String(w.description||'').split(/[.!?。]\s*/)[0].slice(0,120),intro=isGenericEditorial(w.editorialIntro)?'':w.editorialIntro,sourceMedia=w.fromMediaType||works[w.fromWorkId||current]?.mediaType||works[w.fromWorkId||current]?.type||'OTHER',metric=`data-source-media="${esc(sourceMedia)}" data-target-media="${esc(w.mediaType||w.type||'OTHER')}"`;return`<article class="rec-card rec-action" data-card-id="${esc(w.id)}"><button class="rec-open" data-recommendation="${esc(w.id)}"><span class="type">${esc(w.mediaType)}</span>${w.exploratory?'<span class="match-score">연결 근거 부족 · 둘러보기</span>':Number.isFinite(w.similarity)?`<span class="match-score" title="기준 작품과의 연결 점수">작품 연결 ${Math.round(w.similarity*100)}/100</span>`:''}<h4>${esc(w.title)}</h4><span class="creator">${esc(w.creator)}</span><p class="reason">${intro?`“${esc(intro)}”`:esc(fallback)}</p>${w.connectionBasis&&!w.exploratory?`<p class="bridge-note">${esc(w.reason)}</p>`:''}<small>${w.recognition?.[0]?esc(w.recognition[0].label)+' · ':''}${(w.sharedTags||[]).map(t=>`#${esc(t)}`).join(' ')}${w.archiveMatch?' · 내 성좌와 닮은 점: '+esc(w.archiveMatch.tag):w.persisted?' · 성좌에 기록됨':''}</small></button><div ${modePreview?'style="display:none"':''} class="rec-feedback" aria-label="이 추천이 마음에 드나요?"><span>이 연결은 어때요?</span><button data-feedback="1" data-from="${esc(w.fromWorkId||current)}" data-to="${esc(w.id)}" data-mode="${esc(w.mode||mode)}" ${metric} data-shared="${esc(JSON.stringify(w.sharedTags||[]))}" class="${w.feedback===1?'selected':''}" aria-label="좋은 추천">♥</button><button data-feedback="-1" data-from="${esc(w.fromWorkId||current)}" data-to="${esc(w.id)}" data-mode="${esc(w.mode||mode)}" ${metric} data-shared="${esc(JSON.stringify(w.sharedTags||[]))}" aria-label="관심 없는 추천">숨기기</button></div></article>`}).join(''):'<div class="recommendation-loading">이 모드에서 충분히 닮은 작품을 찾지 못했습니다.</div>';observeCards()}
async function sendRecommendationFeedback(button){const value=Number(button.dataset.feedback),card=button.closest('.rec-card');let sharedTags=[];try{sharedTags=JSON.parse(button.dataset.shared||'[]')}catch{}button.disabled=true;try{const r=await fetch('/api/recommendation-feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fromWorkId:button.dataset.from,toWorkId:button.dataset.to,mode:button.dataset.mode,value,sharedTags,discovery:mode==='discovery',sourceMediaType:button.dataset.sourceMedia,targetMediaType:button.dataset.targetMedia})}),data=await r.json();if(!r.ok)throw new Error(data.error||'feedback');if(value===-1){
  hiddenTitles.add(cardKey(works[button.dataset.to].title));
  const key=`${current}:${mode}`, visible=deckCache.get(key);
  for(const [cachedKey,items] of deckCache){
    if(items.some(item=>!canSuggest(item)))deckCache.delete(cachedKey);
  }
  card.remove();
  paintPosterOrbit(works[current],visible?.filter(canSuggest));
  if(!$('#recommendations .rec-card'))renderRecs();
  toast('추천을 숨겼어요.');
}else{deckCache.clear();button.classList.add('selected');toast(data.learnedTags?'이 취향의 결을 다음 추천에 반영할게요.':'좋은 연결로 기억했어요.')}}catch(error){button.disabled=false;toast(error.message||'반응을 저장하지 못했습니다.')}}
async function selectWork(id,{scrollToDetails=true,origin=null,restore=null}={}){
  if(!Object.hasOwn(works,id))return;
  const turn=++navigationTurn;
  setSearchOpen(false);
  if(restore)recentTitles=restore.recent||[];
  else if(id!==current)recentTitles=origin||!scrollToDetails?[...recentTitles,works[current].title].slice(-10):[];
  arrival=origin;
  current=id;
  mode=restore?.mode||'deep';
  $$('#modeTabs button').forEach(b=>{
    const active=b.dataset.mode===mode;
    b.classList.toggle('active',active);
    b.setAttribute('aria-selected',String(active));
  });
  const selected=works[id],reviewed=withWorkReference(selected,selected.searchOnly?[selected]:instantReferences);
  if(reviewed.reviewedPosterUrl)works[id]=reviewed;
  else{
    const refs=await loadWorkReferences();
    if(current!==id||turn!==navigationTurn)return;
    works[id]=withWorkReference(works[id],refs);
  }
  renderWork();
  saveWorkLocation(!!restore);
  $('#searchInput').value='';
  if(scrollToDetails)$('#workSection').scrollIntoView({
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'
  });
}
