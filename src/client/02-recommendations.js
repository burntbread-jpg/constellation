let workReferencesJob;
function loadWorkReferences() {
  return workReferencesJob ||= fetch('/work-reference.json?v=2')
    .then(response => response.ok ? response.json() : Promise.reject())
    .then(items => Array.isArray(items) ? items : [])
    .catch(() => { workReferencesJob = null; return []; });
}

function reviewedConnections(id, connectionMode, references) {
  const list = recs[id]?.[connectionMode] || recs[id]?.deep || [];
  return list.map(([mediaType,title,creator,reason,originalTitle]) => {
    const key = `static:${mediaType.toLowerCase()}:${encodeURIComponent(title)}`;
    const work = withWorkReference({id:key, title, creator, mediaType, originalTitle, source:'Connection Mode'}, references);
    return {...work, id:work.referenceId || key, curatedReason:reason};
  }).filter(work => work.year && work.posterUrl && work.editorialIntro)
    .sort((a,b) => Number(hasWorkRecognition(b)) - Number(hasWorkRecognition(a)));
}

async function renderRecs(){
  const labels={story:'서사의 뼈대를 따라 연결했어요.',mood:'보고 난 뒤 남는 감정의 온도를 따라갑니다.',idea:'작품이 던지는 질문을 다음 매체로 이어갑니다.',visual:'색, 공간, 이미지의 리듬으로 연결했어요.',deep:'장르는 멀지만 취향의 핵심이 맞닿은 작품들입니다.',discovery:'주요 수상이나 기관 선정 기록 외에도 취향으로 이어지는 작품입니다.'};
  const box=$('#recommendations'), selected=current, selectedMode=mode, key=`${current}:${mode}`;
  const scope=mode==='discovery'?'discovery':'featured';
  $('#connectionIntro').textContent=labels[mode];
  box.setAttribute('aria-labelledby',$('#modeTabs [aria-selected="true"]').id);
  recommendationController?.abort();
  const controller=recommendationController=new AbortController();
  const cached=recommendationCache.get(key);
  if(cached?.length){paintRecommendations(cached);box.setAttribute('aria-busy','false');return;}
  box.setAttribute('aria-busy','true');
  box.innerHTML='<div class="recommendation-loading">Taste DNA로 다른 매체를 탐색하고 있어요…</div>';
  try {
    const curated=scope==='featured'&&recs[selected]?reviewedConnections(selected,selectedMode,await loadWorkReferences()):[];
    if(controller.signal.aborted || selected!==current || selectedMode!==mode)return;
    if(curated.length>=3){paintRecommendations(curated);return;}
    const response=await fetch('/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json'},signal:controller.signal,
      body:JSON.stringify({work:{...works[selected],id:selected},mode:scope==='discovery'?'deep':selectedMode,scope})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error);
    if(controller.signal.aborted || selected!==current || selectedMode!==mode)return;
    const items=[...curated];
    for(const item of data.items||[])if(items.length<3&&!items.some(work=>referenceKey(work.title)===referenceKey(item.title)))items.push(item);
    if(curated.length)items.sort((a,b)=>Number(hasWorkRecognition(b))-Number(hasWorkRecognition(a)));
    if(items.length)recommendationCache.set(key,items);
    const persisted=items.filter(item=>item.persisted);
    connectionGraph=[...persisted,...connectionGraph.filter(x=>!persisted.some(y=>y.fromWorkId===x.fromWorkId&&y.id===x.id&&String(y.mode).split(':')[0]===String(x.mode).split(':')[0]))];
    paintRecommendations(items);
    if(scope==='discovery'&&!items.length)box.textContent='지금은 이 작품에서 더 발견할 연결이 없어요.';
  } catch(error) {
    if(!controller.signal.aborted)box.textContent='지금은 연결 작품을 찾지 못했습니다. 잠시 후 다시 시도해 주세요.';
  } finally {
    if(!controller.signal.aborted)box.setAttribute('aria-busy','false');
  }
}
function paintRecommendations(items){items.forEach(w=>works[w.id]={...works[w.id],...w});$('#recommendations').innerHTML=items.length?items.map(w=>{
  if(w.curatedReason)return`<article class="rec-card rec-action"><button class="rec-open" data-recommendation="${esc(w.id)}"><span class="type">${esc(w.mediaType)}</span><h4>${esc(w.title)}</h4><span class="creator">${esc(w.creator)}</span><p class="reason">“${esc(w.curatedReason)}”</p><small>${esc(w.recognition?.[0]?.label||'')}</small></button></article>`;
  const fallback=String(w.description||'').split(/[.!?。]\s*/)[0].slice(0,120)||'작품의 핵심을 읽고 있습니다.',sourceMedia=w.fromMediaType||works[w.fromWorkId||current]?.mediaType||works[w.fromWorkId||current]?.type||'OTHER',metric=`data-source-media="${esc(sourceMedia)}" data-target-media="${esc(w.mediaType||w.type||'OTHER')}"`;return`<article class="rec-card rec-action" data-card-id="${esc(w.id)}" data-art-title="${esc(w.title)}" data-art-creator="${esc(w.creator)}" data-art-type="${esc(w.mediaType)}" data-art-url="${esc(w.posterUrl||'')}" data-art-original="${esc(w.originalTitle||'')}" data-art-id="${esc(w.externalId||'')}"><button class="rec-open" data-recommendation="${esc(w.id)}"><span class="type">${esc(w.mediaType)}</span><span class="match-score">${Math.round((w.similarity||0)*100)}% DNA</span><h4>${esc(w.title)}</h4><span class="creator">${esc(w.creator)}</span><p class="reason" data-editorial-id="${esc(w.id)}">“${esc(w.editorialIntro||fallback)}”</p><small>${w.recognition?.[0]?esc(w.recognition[0].label)+' · ':''}${(w.sharedTags||[]).map(t=>`#${esc(t)}`).join(' ')}${w.persisted?' · 성좌에 기록됨':' · 무료 메타데이터 연결'}</small></button><div class="rec-feedback" aria-label="이 추천이 마음에 드나요?"><span>이 연결은 어때요?</span><button data-feedback="1" data-from="${esc(w.fromWorkId||current)}" data-to="${esc(w.id)}" data-mode="${esc(w.mode||mode)}" ${metric} data-shared="${esc(JSON.stringify(w.sharedTags||[]))}" class="${w.feedback===1?'selected':''}" aria-label="좋은 추천">♥</button><button data-feedback="-1" data-from="${esc(w.fromWorkId||current)}" data-to="${esc(w.id)}" data-mode="${esc(w.mode||mode)}" ${metric} data-shared="${esc(JSON.stringify(w.sharedTags||[]))}" aria-label="관심 없는 추천">숨기기</button></div></article>`}).join(''):'<div class="recommendation-loading">이 모드에서 충분히 닮은 작품을 찾지 못했습니다.</div>';hydrateRecommendationIntros(items)}
async function hydrateRecommendationIntros(items){await Promise.all(items.map(async w=>{await loadEditorialIntro(w.id,works[w.id]);const text=works[w.id]?.editorialIntro;if(!text)return;const line=[...document.querySelectorAll('[data-editorial-id]')].find(element=>element.dataset.editorialId===w.id);if(line)line.textContent=`“${text}”`}))}
async function sendRecommendationFeedback(button){const value=Number(button.dataset.feedback),card=button.closest('.rec-card');let sharedTags=[];try{sharedTags=JSON.parse(button.dataset.shared||'[]')}catch{}button.disabled=true;try{const r=await fetch('/api/recommendation-feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fromWorkId:button.dataset.from,toWorkId:button.dataset.to,mode:button.dataset.mode,value,sharedTags,sourceMediaType:button.dataset.sourceMedia,targetMediaType:button.dataset.targetMedia})}),data=await r.json();if(!r.ok)throw new Error(data.error||'feedback');if(value===-1){card.remove();for(const [key,items] of recommendationCache){const next=items.filter(item=>item.id!==button.dataset.to);if(next.length)recommendationCache.set(key,next);else recommendationCache.delete(key)}if(!$('#recommendations').children.length)$('#recommendations').innerHTML='<div class="recommendation-loading">이 추천은 숨겼어요. 탭을 다시 누르면 새로운 연결을 찾습니다.</div>';toast('이 작품은 다음 추천에서 제외할게요.')}else{button.classList.add('selected');toast(data.learnedTags?'이 취향의 결을 다음 추천에 반영할게요.':'좋은 연결로 기억했어요.')}}catch(error){button.disabled=false;toast(error.message||'반응을 저장하지 못했습니다.')}}
async function selectWork(id,{scrollToDetails=true}={}){current=id;mode='deep';$$('#modeTabs button').forEach(b=>{const active=b.dataset.mode==='deep';b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active))});works[id]=withWorkReference(works[id],await loadWorkReferences());if(current!==id)return;renderWork();$('#searchResults').hidden=true;$('#searchInput').value='';if(scrollToDetails)$('#workSection').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})}
