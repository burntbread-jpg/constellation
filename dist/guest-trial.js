const TRIAL_MAX_WORKS=20;
const TRIAL_STORAGE_KEY='taste-constellation.guest-trial.v1';
function trialWorkSnapshot(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const str=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
  const id=str(raw.id,240),title=str(raw.title,300),creator=str(raw.creator,300),mediaType=str(raw.mediaType||raw.type||raw.media_type,20).toUpperCase(),year=Number(raw.year||raw.release_year);
  if(!id||/^(?:undefined|null|catalog:(?:undefined|null|unknown))$/i.test(id)||!title||!creator||missingCreator(creator)||!['FILM','TV','ANIME','BOOK','MANGA','GAME'].includes(mediaType)||!Number.isInteger(year)||year<1000||year>2100||raw.catalogStatus==='quarantined')return null;
  const posterUrl=str(raw.posterUrl||raw.poster_url,1200);
  return {id,title,creator,mediaType,year,originalTitle:str(raw.originalTitle||raw.original_title,300),description:str(raw.description||raw.quote,1800),tags:Array.isArray(raw.tags)?raw.tags.filter(x=>typeof x==='string').slice(0,12).map(x=>str(x,80)):[],posterUrl:/^https?:\/\//i.test(posterUrl)?posterUrl:'',source:str(raw.source,100),externalId:str(raw.externalId||raw.external_id,240)};
}
function trialSameEdition(a,b,key=referenceKey){
  if(!a||!b)return false;
  if(a.id&&a.id===b.id)return true;
  if(a.mediaType!==b.mediaType||Number(a.year)!==Number(b.year))return false;
  const aa=[key(a.title),key(a.originalTitle)].filter(Boolean),bb=[key(b.title),key(b.originalTitle)].filter(Boolean);
  return aa.some(x=>bb.includes(x))&&(!['BOOK','MANGA'].includes(a.mediaType)||referenceKey(a.creator)===referenceKey(b.creator));
}
function trialWorkList(raw,key=referenceKey){
  if(!Array.isArray(raw))return [];
  const result=[];
  for(const item of raw.slice(0,TRIAL_MAX_WORKS)){
    const work=trialWorkSnapshot(item);
    if(work&&!result.some(saved=>trialSameEdition(saved,work,key)))result.push(work);
  }
  return result;
}
$('#saveAuthCard').insertAdjacentHTML('beforebegin','<div id="trialSaveHelp" class="trial-save-help" hidden><span id="trialSaveHint">이 브라우저에 저장</span><button type="button" id="trialOpenArchive">임시 성좌 보기 <span id="trialQuickCount">0 / 20개</span></button></div>');
$('#archiveAuthCard').insertAdjacentHTML('beforebegin','<section id="trialArchive" class="trial-panel" aria-labelledby="trialTitle" hidden>\n        <p class="eyebrow">GUEST CONSTELLATION</p>\n        <h1 id="trialTitle">나의 첫 취향 성좌 <span id="trialTitleCount">0 / 20</span></h1>\n        <p id="trialStorageStatus"></p>\n        <details class="trial-analysis"><summary>추천 학습 단서 보기</summary><p class="trial-signals" id="trialSignals" role="status"></p>\n        <p class="trial-instruction">좋아한 작품을 1개, 3개, 5개 담고 연결 추천이 어떻게 달라지는지 경험해 보세요.</p></details>\n        <ul id="trialWorks" class="trial-works"></ul>\n        <div class="trial-actions"><button type="button" id="trialDiscover">다른 작품 찾기</button><button type="button" id="trialLogin" data-google-sign-in="archive">Google로 로그인하여 이어가기</button><p class="auth-message" role="status"></p><button type="button" id="trialClear">임시 성좌 비우기</button></div>\n      </section>\n      <section id="trialTransfer" class="trial-panel trial-transfer" hidden>\n        <details id="trialTransferDetails"><summary>이 브라우저의 임시 성좌 <span id="trialTransferCount">0</span>개 가져오기</summary>\n          <p>임시 목록은 아직 계정에 저장되지 않았어요. 선택한 작품만 감상 완료·별점 5점으로 추가합니다. 기존 기록은 덮어쓰지 않습니다.</p>\n          <div id="trialTransferItems"></div>\n          <div class="trial-actions"><button type="button" id="trialImportBtn" disabled>선택한 작품 가져오기</button><button type="button" id="trialTransferDiscard">브라우저 목록만 비우기</button></div>\n          <p id="trialTransferStatus" role="status"></p>\n        </details>\n      </section>');
const trialStyles=document.createElement('link');trialStyles.rel='stylesheet';trialStyles.href='/guest-trial.css?v=1';document.head.append(trialStyles);
// A browser-owned list separate from the authenticated archive. No account ID,
// rating, notes, or connection history are written to this storage key.
let trialPersistent=true,trialWorks=[],trialSummary=null,trialOwner=null,trialImportBusy=false,trialSelection=new Set(),trialImportMessage='';
function readTrialWorks(){
  try{const raw=localStorage.getItem(TRIAL_STORAGE_KEY);trialPersistent=true;return trialWorkList(JSON.parse(raw||'[]'))}
  catch{trialPersistent=false;return trialWorks}
}
trialWorks=readTrialWorks();
function guestTrialActive(){return !authUser&&!authSession?.access_token}
function activeTrialWorks(){return guestTrialActive()?trialWorks:[]}
function findTrialWork(raw){const w=trialWorkSnapshot(raw);return w&&trialWorks.find(item=>trialSameEdition(item,w,cardKey))}
function saveTrialWorks(next){
  trialWorks=trialWorkList(next,cardKey);
  try{localStorage.setItem(TRIAL_STORAGE_KEY,JSON.stringify(trialWorks));trialPersistent=true}
  catch{trialPersistent=false}
}
function trialChanged(){
  trialSummary=null;recTrail.length=0;recentTitles=[];arrival=null;
  paintTrial();invalidateRecommendations();
  if(guestTrialActive())renderWork();
}
function toggleTrialWork(id){
  if(!guestTrialActive())return;
  const w=trialWorkSnapshot({...works[id],id});
  if(!w){toast('작품의 연도·매체·창작자를 확인한 뒤 임시 성좌에 담아 주세요.');return;}
  if(trialPersistent)trialWorks=readTrialWorks();
  const old=findTrialWork(w);
  if(old){saveTrialWorks(trialWorks.filter(item=>item.id!==old.id));trialChanged();toast('임시 성좌에서 뺐어요.');return;}
  if(trialWorks.length>=TRIAL_MAX_WORKS){toast('임시 성좌에는 20개까지 담을 수 있어요. 작품을 빼고 다시 시도해 주세요.');return;}
  saveTrialWorks([w,...trialWorks]);trialChanged();toast(trialPersistent?'이 브라우저의 임시 성좌에 담았어요.':'이번 화면에 담았어요. 브라우저 저장이 차단되어 있습니다.');
}
function paintTrialSaveButton(){
  const btn=$('#saveBtn'),guest=guestTrialActive(),saved=guest?!!findTrialWork({...works[current],id:current}):archive.includes(current);
  if(!navReady){btn.disabled=true;return}
  btn.classList.toggle('saved',saved);
  btn.disabled=false;
  btn.innerHTML=guest?(saved?'<span>✓</span> 임시 성좌에서 빼기':'<span>＋</span> 좋아한 작품 · 임시 성좌에 담기'):(saved?'<span>✓</span> 내 성좌에서 빼기':'<span>＋</span> 내 성좌에 담기');
  $('#trialSaveHelp').hidden=!guest;
  $('#trialQuickCount').textContent=trialWorks.length+' / '+TRIAL_MAX_WORKS+'개';
  $('#trialSaveHint').textContent=trialPersistent?'로그인 없이 체험 · 이 브라우저에 저장':'브라우저 저장이 차단되어 새로고침하면 사라질 수 있어요.';
}
function updateTrialSummary(summary){
  trialSummary=summary||null;
  if(guestTrialActive())paintTrialSummary();
}
function paintTrialSummary(){
  const target=$('#trialSignals');
  if(!guestTrialActive()||!trialWorks.length){target.textContent='좋아한 작품을 담을수록 추천 순위에 취향이 반영됩니다.';return;}
  if(!trialSummary){target.textContent='추천에서 취향 단서를 계산하는 중이에요.';return;}
  if(trialSummary.unavailable){target.textContent='추천 계산에 연결하지 못했어요. 임시 성좌는 그대로 남아 있어요.';return;}
  target.textContent=trialSummary.signals+'개 작품의 취향 단서'+(trialSummary.count<trialWorks.length?' · 판본 확인 대기 '+(trialWorks.length-trialSummary.count)+'개':'')+(trialSummary.tags?.length?' · '+trialSummary.tags.slice(0,5).map(t=>'#'+t.tag).join(' '):' · 아직 확인된 단서가 충분하지 않아요.');
}
function paintTrial(){
  const guest=guestTrialActive(),owner=authUser?.id||authUser?.email||null,section=$('#trialArchive');
  if(trialOwner!==owner){trialOwner=owner;trialSelection.clear();trialImportMessage='';$('#trialTransferDetails').open=false;}
  section.hidden=!guest;
  $('#trialTransfer').hidden=!owner||!trialWorks.length;
  if(guest){
    $('#archiveCount').textContent=trialWorks.length;
    $('#archiveNavLabel').textContent='임시 성좌';
  }else{
    $('#archiveNavLabel').textContent='내 성좌';
  }
  $('#trialTitleCount').textContent=trialWorks.length+' / '+TRIAL_MAX_WORKS;
  $('#trialStorageStatus').textContent=trialPersistent?'이 브라우저에만 보관됩니다. 추천과 저장 작품의 연결 비교 요청에만 작품 목록을 보내며, 로그인 계정에는 자동으로 옮기지 않습니다.':'브라우저 저장이 차단되어 목록이 새로고침 후 사라질 수 있습니다.';
  $('#trialClear').disabled=!trialWorks.length;
  const rows=trialWorks.map(work=>{
    const detail=work.mediaType+' · '+work.year+' · '+work.creator;
    return '<li class="trial-work"><span class="trial-star" aria-hidden="true">✦</span><button type="button" data-trial-open="'+esc(work.id)+'"><strong>'+esc(work.title)+'</strong><small>'+esc(detail)+'</small></button><button type="button" class="trial-remove" data-trial-remove="'+esc(work.id)+'" aria-label="'+esc(work.title)+' 임시 성좌에서 빼기">빼기</button></li>';
  });
  $('#trialWorks').innerHTML=rows.length?rows.join(''):'<li class="trial-empty">아직 별이 없어요. 탐색에서 정말 좋아한 작품을 하나 담아보세요.</li>';
  paintTrialSummary();
  const selected=trialWorks.filter(w=>trialSelection.has(w.id));
  $('#trialTransferCount').textContent=trialWorks.length;
  $('#trialTransferStatus').textContent=trialImportMessage;
  // The browser list stays intact until its owner explicitly discards it.
  $('#trialTransferItems').innerHTML=trialWorks.map(w=>{
    const already=archive.includes(w.id)||archiveTitleIndex(archive.map(id=>works[id]),cardKey).has(w);
    return '<label class="trial-transfer-row"><input type="checkbox" data-trial-import="'+esc(w.id)+'" '+(already?'disabled':trialImportBusy?'disabled':selected.some(x=>x.id===w.id)?'checked':'')+'><span><strong>'+esc(w.title)+'</strong> · '+esc(w.mediaType)+' · '+w.year+(already?' · 이미 내 성좌에 있음':'')+'</span></label>';
  }).join('');
  updateTrialImportButton();
  paintTrialSaveButton();window.archiveMeaning?.sync();
}
function updateTrialImportButton(){
  const checked=$$('#trialTransferItems input:checked:not(:disabled)');
  const btn=$('#trialImportBtn');
  btn.disabled=trialImportBusy||!authUser||!archiveReady||!checked.length;
  btn.textContent=trialImportBusy?'확인하는 중…':checked.length+'개 작품을 5점으로 가져오기';
}
async function importSelectedTrial(){
  const owner=authUser,epoch=accountEpoch;
  const selected=trialWorks.filter(w=>trialSelection.has(w.id)&&$$('#trialTransferItems input:checked:not(:disabled)').some(input=>input.dataset.trialImport===w.id));
  if(!owner||!archiveReady||trialImportBusy||!selected.length)return;
  if(!confirm(owner.email+' 계정에 선택한 '+selected.length+'개 작품을 감상 완료 · 별점 5점으로 추가할까요? 기존 작품의 감상과 별점은 변경하지 않습니다. 임시 성좌 목록도 그대로 남습니다.'))return;
  trialImportBusy=true;paintTrial();
  try{
    let added=0,existing=0,retry=0,indexPending=false;
    for(let i=0;i<selected.length;i+=3){
      if(owner!==authUser||epoch!==accountEpoch)return;
      const batch=selected.slice(i,i+3);
      try{
        const response=await fetch('/api/archive',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({trialImport:true,confirmation:'IMPORT_LIKED_5',trialWorks:batch})});
        const data=await response.json();
        if(owner!==authUser||epoch!==accountEpoch)return;
        if(!response.ok)throw new Error(data.error||'가져오기에 실패했습니다.');
        added+=Number(data.added)||0;existing+=Number(data.existing)||0;retry+=Number(data.retry)||0;indexPending ||= data.items?.some(item=>item.indexed===false);
        for(const result of data.items||[])if(result.status!=='retry')trialSelection.delete(result.sourceId||result.id);
      }catch{retry+=batch.length;}
      trialImportMessage='추가 '+added+'개 · 기존 유지 '+existing+'개 · 다시 확인 필요 '+retry+'개';
      if(indexPending)trialImportMessage+=' · 일부 취향 색인은 아직 확인되지 않았습니다.';
      $('#trialTransferStatus').textContent=trialImportMessage;
    }
    await loadArchive();
    if(owner===authUser&&epoch===accountEpoch)toast(trialImportMessage);
  }catch(error){if(owner===authUser&&epoch===accountEpoch)trialImportMessage=error.message||'가져오기에 실패했습니다. 임시 작품은 그대로 남아 있어요.'}
  finally{trialImportBusy=false;paintTrial();}
}
$('#trialOpenArchive').onclick=()=>showView('archive');
$('#trialDiscover').onclick=()=>{showView('discover');$('#searchInput').focus()};
$('#trialLogin').onclick=event=>startGoogleSignIn(event.currentTarget);
$('#trialClear').onclick=()=>{if(guestTrialActive()&&trialWorks.length&&confirm('이 브라우저의 임시 성좌만 비울까요? 로그인 계정의 작품에는 영향이 없습니다.')){saveTrialWorks([]);trialChanged();toast('임시 성좌를 비웠어요.')}};
$('#trialTransferDiscard').onclick=()=>{if(authUser&&trialWorks.length&&!trialImportBusy&&confirm('이 브라우저의 임시 목록만 삭제할까요? 내 계정의 작품은 그대로 남습니다.')){saveTrialWorks([]);trialSelection.clear();paintTrial();}};
$('#trialWorks').onclick=event=>{
  if(!guestTrialActive())return;
  const remove=event.target.closest('[data-trial-remove]'),open=event.target.closest('[data-trial-open]');
  if(remove){if(trialPersistent)trialWorks=readTrialWorks();saveTrialWorks(trialWorks.filter(w=>w.id!==remove.dataset.trialRemove));trialChanged();$('#trialDiscover').focus();return;}
  if(open){const work=trialWorks.find(w=>w.id===open.dataset.trialOpen);if(work){works[work.id]={...work,...works[work.id]};void selectWork(work.id);}}
};
$('#trialTransferItems').onchange=event=>{
  const input=event.target.closest('[data-trial-import]');if(!input||input.disabled)return;
  input.checked?trialSelection.add(input.dataset.trialImport):trialSelection.delete(input.dataset.trialImport);updateTrialImportButton();
};
$('#trialImportBtn').onclick=importSelectedTrial;
window.addEventListener('storage',event=>{
  if(event.storageArea===localStorage&&(event.key===TRIAL_STORAGE_KEY||event.key===null)){
    trialWorks=readTrialWorks();trialSelection.clear();if(guestTrialActive())trialChanged();else paintTrial();
  }
});

window.trial={active:guestTrialActive,activeWorks:activeTrialWorks,paint:paintTrial,paintButton:paintTrialSaveButton,toggle:toggleTrialWork,summary:updateTrialSummary,resetSummary:()=>{trialSummary=null},payload:()=>guestTrialActive()?{...(trialWorks.length?{trialWorks}:{}),...(hiddenTitles.size?{trialHidden:[...hiddenTitles].slice(-30)}:{})}:{},feedback:button=>{
 if(!guestTrialActive())return false;
 if(Number(button.dataset.feedback)===-1){hiddenTitles.add(cardKey(works[button.dataset.to].title));navHide();invalidateRecommendations();renderRecs();toast('이번 탐색에서 숨겼어요.');}else toast('좋아한 작품으로 임시 성좌에 담으면 추천에 반영돼요.');
 return true;
}};
paintArchiveAuth();if(guestTrialActive()&&trialWorks.length){recTrail.length=0;invalidateRecommendations();renderWork();}
