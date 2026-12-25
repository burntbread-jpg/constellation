
$('#graphFilters').onclick=e=>{const button=e.target.closest('[data-graph-filter]');if(!button)return;graphFilter=button.dataset.graphFilter;$$('#graphFilters button').forEach(item=>item.classList.toggle('active',item===button));renderArchive()};
$('#shareTasteReport').onclick=shareTasteReport;
$('#exportArchiveJson').onclick=()=>archiveTool('exportArchiveJson');$('#exportArchiveCsv').onclick=()=>archiveTool('exportArchiveCsv');$('#importArchiveButton').onclick=()=>$('#importArchiveFile').click();$('#importArchiveFile').onchange=e=>archiveTool('importArchiveJson',e.target.files?.[0]);
$('#deleteAccountData').onclick=deleteAllAccountData;
$('#archiveSearch').oninput=e=>{archiveQuery=e.target.value;renderArchiveManager()};$('#archiveTypeFilter').onchange=e=>{archiveType=e.target.value;renderArchiveManager()};$('#archiveStateFilter').onchange=e=>{archiveState=e.target.value;renderArchiveManager()};$('#archiveSort').onchange=e=>{archiveSort=e.target.value;renderArchiveManager()};$('#archiveLibrary').onclick=e=>{const open=e.target.closest('[data-library-open]'),edit=e.target.closest('[data-library-edit]'),remove=e.target.closest('[data-library-delete]');if(edit)return openArchiveEditor(edit.dataset.libraryEdit);if(remove)return deleteArchiveItem(remove.dataset.libraryDelete);if(open)selectWork(open.dataset.libraryOpen)};$('#editArchiveForm').onsubmit=e=>{e.preventDefault();updateArchiveItem()};
function selectConnectionMode(button){if(mode===button.dataset.mode)return;mode=button.dataset.mode;recAbort?.abort();deckCache.clear();saveWorkLocation(false);$$('#modeTabs button').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-selected',String(active))});renderRecs()}
$('#modeTabs').onclick=e=>{const b=e.target.closest('button');if(b)selectConnectionMode(b)};
$('#modeTabs').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=$$('#modeTabs [role="tab"]'),currentIndex=tabs.indexOf(document.activeElement);if(currentIndex<0)return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(currentIndex+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].focus();selectConnectionMode(tabs[next])};
$('#recommendations').onclick=e=>{const feedback=e.target.closest('[data-feedback]');if(feedback){sendRecommendationFeedback(feedback);return}const card=e.target.closest('[data-recommendation]');if(card)void openRecommendation(card)};
$$('[data-work]').forEach(b=>b.onclick=()=>selectWork(b.dataset.work));$$('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));$('#saveBtn').onclick=save;$('#reportMetadataBtn').onclick=()=>openMetadataReport();$('#metadataProvenance').onclick=e=>{const button=e.target.closest('[data-metadata-missing]');if(button)openMetadataReport(button.dataset.metadataMissing)};$('#metadataReportForm').onsubmit=e=>{e.preventDefault();submitMetadataReport()};
$('#saveForm').onsubmit=e=>{e.preventDefault();submitSave()};
const searchCache=new Map();
let partialQuery=null;
function previewFor(query){
  const {key,mediaType}=reviewedQuery(query,new Set(instantReferences.map(w=>referenceKey(w.title))));
  return instantReferences.filter(w=>(!mediaType||mediaType===w.mediaType)&&
    [w.title,w.originalTitle,...(w.aliases||[])].some(t=>key&&reviewedTitleKey(t)===key)).map(localReference);
}
function sameSearchOption(a,b){
  if(a.id===b.id||a.providerId===b.id||b.providerId===a.id)return true;
  if(a.mediaType!==b.mediaType||!a.year||Number(a.year)!==Number(b.year))return false;
  // @internal A remake, a numbered sequel or another writer's book must not inherit this row.
  if(referenceKey(a.title)!==referenceKey(b.title))return false;
  const left=referenceKey(a.creator),right=referenceKey(b.creator);
  return left===right||(!['BOOK','MANGA'].includes(a.mediaType)&&(missingCreator(left)||missingCreator(right)));
}
function mergeSearch(preview,data){
  const items=preview.map(work=>({...data.items.find(item=>sameSearchOption(work,item)),...work}));
  const ids=new Set(items.map(work=>work.id));
  for(const item of data.items){
    if(item?.id&&item.title&&!ids.has(item.id)&&!preview.some(work=>sameSearchOption(work,item))){
      items.push(item);
      ids.add(item.id);
    }
  }
  const sources={...data.sources};
  if(preview.length)sources['검수 카탈로그']='ok';
  return {...data,items:items.slice(0,18),sources};
}
function addSearchOption(work){
  const option=document.createElement('button');
  option.type='button';
  option.className='search-result';
  option.setAttribute('role','option');
  option.dataset.result=work.id;
  option.innerHTML='<span class="result-thumb"></span><span><strong></strong><small></small></span>';
  // @internal A 36 px search thumbnail should never request a full-size TMDB poster.
  const poster=safeUrl(work.posterUrl).replace(/^https:\/\/image\.tmdb\.org\/t\/p\/(original|w\d+)\//,'https://image.tmdb.org/t/p/w92/');
  if(poster)option.firstElementChild.style.backgroundImage='url('+JSON.stringify(poster)+')';
  const label=option.querySelector('strong');
  label.textContent=work.title;
  if(work.source){
    const source=document.createElement('em');
    source.className='provider-pill';
    source.textContent=work.source;
    label.append(source);
  }
  option.querySelector('small').textContent=[work.mediaType,work.year||'연도 미상',work.creator,work.editionLabel].filter(Boolean).join(' · ');
  $('#searchResults').append(option);
}
function paintSearch(data,{pending=false,full=false}={}){
  const list=$('#searchResults'),status=$('#sourceStatus');
  list.querySelector('.search-message')?.remove();
  // @internal The first rows are stable even between pointerdown and click, or while using the keyboard.
  const visible=new Set([...list.querySelectorAll('[data-result]')].map(option=>option.dataset.result));
  for(const work of data.items){
    if(typeof work.id!=='string'||!work.id||['__proto__','constructor','prototype'].includes(work.id))continue;
    works[work.id]=work.searchIdentityVerifiedAE?{...works[work.id],...work}:{...work,...works[work.id]};
    if(!visible.has(work.id))addSearchOption(work);
  }
  partialQuery=data.partial?$('#searchInput').value.trim():null;
  const active=Object.keys(data.sources).filter(key=>data.sources[key]==='ok');
  let message='';
  status.className='source-status';
  if(pending){
    status.classList.add('loading');
    message=data.items.length?'검수한 작품을 먼저 표시했어요. 다른 결과도 찾는 중…'
      :full?'전체 검색처의 응답을 기다리고 있어요…':'영화·책·애니를 함께 찾고 있어요…';
    status.textContent=message;
  }else if(data.partial){
    status.classList.add('partial');
    const note=data.failed?'검색 서비스에 연결하지 못했어요.':'일부 검색처에서 응답하지 않았어요.';
    status.textContent=note+' 검색창에서 Enter로 다시 시도할 수 있어요.';
    message=note+' 다시 검색하기';
  }else{
    status.textContent=active.length?active.join(' · ')+' 검색 완료':'검색 완료';
    if(!data.items.length)message='검색 결과가 없습니다. 다른 제목으로 찾아보세요.';
  }
  if(message){
    const note=document.createElement(data.partial?'button':'div');
    note.className='search-message';
    note.textContent=message;
    if(data.partial){
      note.type='button';
      note.setAttribute('role','option');
      note.classList.add('search-result');
      note.dataset.retrySearch='';
    }else note.setAttribute('role','presentation');
    list.append(note);
  }
}
$('#searchInput').oninput=e=>runSearch(e.target.value);
$('#searchInput').onclick=e=>{
  if($('#searchResults').hidden&&e.target.value.trim())runSearch(e.target.value);
};
$('#searchInput').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&partialQuery===e.target.value.trim()){
    e.preventDefault();runSearch(e.target.value,true);
  }
};
function runSearch(value,full=false){
  const q=value.trim();
  setSearchOpen(false);
  if(!referenceKey(q))return;
  const controller=searchController=new AbortController();
  setSearchOpen(true);
  const cached=!full&&searchCache.get(q);
  if(cached&&Date.now()-cached.at<120000){paintSearch(cached.data);return}
  let preview=previewFor(q),result;
  paintSearch({items:preview,sources:{}},{pending:true,full});
  if(!preview.length)void instantJob.then(()=>{
    if(controller!==searchController||result?.items.length)return;
    preview=previewFor(q);
    if(preview.length)paintSearch({...result,items:preview,sources:{}},{pending:!result,full});
  });
  searchTimer=setTimeout(async()=>{
    const timeout=setTimeout(()=>controller.abort(),full?20000:12000);
    try{
      const r=await fetch('/api/search?q='+encodeURIComponent(q)+(full?'&full=1':''),{signal:controller.signal});
      if(!r.ok)throw new Error('search');
      const data=await r.json();
      if(controller!==searchController)return;
      if(!Array.isArray(data?.items)||data.items.some(item=>!item?.id||!item.title))throw new Error('invalid results');
      const merged=result=mergeSearch(preview,data);
      if(merged.items.length&&!merged.partial&&data.items.length){
        if(searchCache.size>=30)searchCache.delete(searchCache.keys().next().value);
        searchCache.set(q,{at:Date.now(),data:merged});
      }
      paintSearch(merged);
    }catch{
      if(controller!==searchController)return;
      result={items:preview,sources:{},partial:true,failed:true};
      paintSearch(result);
    }finally{clearTimeout(timeout)}
  },full?0:220);
}
$('#searchResults').onclick=e=>{
  const retry=e.target.closest('[data-retry-search]');
  if(retry){
    e.stopPropagation();
    $('#searchInput').focus();
    runSearch($('#searchInput').value,true);
    return;
  }
  const option=e.target.closest('[data-result]');
  if(option)void selectWork(option.dataset.result);
};
$('#searchResults').onkeydown=e=>{
  const items=$$('#searchResults [role="option"]'),index=items.indexOf(document.activeElement);
  if(e.key==='ArrowDown'&&items.length){e.preventDefault();items[(index+1)%items.length].focus()}
  if(e.key==='ArrowUp'&&items.length){e.preventDefault();items[(index-1+items.length)%items.length].focus()}
};
document.addEventListener('click',e=>{const undo=e.target.closest('[data-undo-archive-delete]');if(undo){restoreArchiveItem(pendingArchiveRestore);return}const retry=e.target.closest('[data-retry-archive]');if(retry){retry.disabled=true;retry.textContent='불러오는 중…';loadArchive();return}if(!e.target.closest('.search-wrap'))setSearchOpen(false)});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&String(e.key).toLowerCase()==='k'){e.preventDefault();$('#searchInput').focus()}if(e.key==='Escape')setSearchOpen(false);if(e.key==='ArrowDown'&&document.activeElement===$('#searchInput')){const first=$('#searchResults [role="option"]');if(first){e.preventDefault();first.focus()}}});
$('#metadataReviewBtn').onclick=openMetadataReview;$('#metadataReviewList').onclick=e=>{const button=e.target.closest('[data-review-decision]');if(button)reviewMetadata(button)};$('#metadataChangeList').onclick=e=>{const button=e.target.closest('[data-rollback-change]');if(button)rollbackMetadata(button)};
$('#operationsHealthRefresh').onclick=loadOperationalHealth;
$('#operationsHealthSummary').onclick=e=>{const button=e.target.closest('[data-health-alert-action]');if(button)updateHealthAlertLifecycle(button)};
$('#metadataQualityList').onclick=e=>{const selection=e.target.closest('[data-quality-select]');if(selection){selection.checked?metadataQualitySelected.add(selection.dataset.qualitySelect):metadataQualitySelected.delete(selection.dataset.qualitySelect);paintMetadataQualitySelection();return}const suggestion=e.target.closest('[data-quality-suggest]');if(suggestion){suggestMetadataRepair(suggestion);return}const button=e.target.closest('[data-quality-work]');if(!button)return;$('#metadataReviewDialog').close();showView('discover');selectWork(button.dataset.qualityWork)};
$('#metadataQualitySelectVisible').onclick=()=>{const visible=filteredMetadataQuality().slice(0,10),allSelected=visible.length&&visible.every(item=>metadataQualitySelected.has(item.work.id));for(const item of visible)allSelected?metadataQualitySelected.delete(item.work.id):metadataQualitySelected.add(item.work.id);renderMetadataQuality()};$('#metadataQualityBatch').onclick=batchMetadataRepair;
$('#metadataCandidateList').onclick=e=>{const button=e.target.closest('[data-candidate-use]');if(button)useMetadataCandidate(Number(button.dataset.candidateUse))};
$('#duplicateCandidateList').onclick=e=>{const exception=e.target.closest('[data-identity-exception]');if(exception){addIdentityException(exception);return}const button=e.target.closest('[data-duplicate-preview]');if(button)openDuplicatePreview(button)};
$('#identityExceptionList').onclick=e=>{const button=e.target.closest('[data-identity-exception-remove]');if(button)removeIdentityException(button.dataset.identityExceptionRemove,button)};
$('#duplicatePreviewBody').onchange=e=>{if(e.target.matches('[data-duplicate-confirm]'))$('#duplicatePreviewBody [data-duplicate-merge]').disabled=!e.target.checked};$('#duplicatePreviewBody').onclick=e=>{const button=e.target.closest('[data-duplicate-merge]');if(button)submitDuplicateMerge(button)};
$('#metadataQualitySearch').oninput=renderMetadataQuality;$('#metadataQualityMedia').onchange=renderMetadataQuality;$('#metadataQualityField').onchange=renderMetadataQuality;$('#metadataQualitySort').onchange=renderMetadataQuality;
$('#authButton').onclick=openAuthDialog;
for(const button of $$('[data-google-sign-in]'))button.onclick=()=>startGoogleSignIn(button);
$$('[data-orbit-pick]').forEach(button => {
  button.addEventListener('click', () => {
    const id = button.dataset.orbitPick;
    if (!id) return;
    selectWork(id, {scrollToDetails: false});
    $('#orbitStatus').textContent = `${works[id].title} 선택됨`;
  });
});
$('#archiveCount').textContent='…';
// @internal On a narrow first view, keep the selected artwork and long editorial
// @internal introduction available through the existing native disclosure. Reuse nodes
// @internal (not duplicate IDs or controls), and restore the original desktop positions.
const mobileFirstMediaY=window.matchMedia('(max-width: 800px)');
const mobileFirstOverviewY=$('#mobileWorkOverview'),mobileFirstStageY=$('#nebulaStage'),mobileFirstQuoteY=$('#workQuote');
const stageHomeY=document.createComment('poster stage home'),quoteHomeY=document.createComment('editorial introduction home');
mobileFirstStageY.before(stageHomeY);mobileFirstQuoteY.before(quoteHomeY);
function syncMobileFirstY(){
  if(mobileFirstMediaY.matches){
    mobileFirstOverviewY.append(mobileFirstQuoteY,mobileFirstStageY);
  }else{
    stageHomeY.after(mobileFirstStageY);quoteHomeY.after(mobileFirstQuoteY);
  }
}
syncMobileFirstY();mobileFirstMediaY.addEventListener('change',syncMobileFirstY);
if(!new URLSearchParams(location.search).has('work'))renderWork();
initializeAuth().then(async()=>{
  authResolved=true;
  if(authUser){recTrail.length=0;invalidateRecommendations();}
  await import('/guest-trial.js?v=3').catch(()=>{});
  paintArchiveAuth();
  const archiveJob=authUser||!window.trial?loadArchive():Promise.resolve();
  await archiveJob;navUnhide();navReady=true;await restoreWorkLocation();
  if(authUser&&googleReturn?.action==='archive')showView('archive');
  const work=googleReturn?.work;
  if(authUser&&googleReturn?.action==='save'&&work?.id&&work.title){
    works[work.id]=work.searchIdentityVerifiedAE?{...works[work.id],...work}:{...work,...works[work.id]};
    await selectWork(work.id,{origin:work.fromWorkId?{fromWorkId:work.fromWorkId,sourceMediaType:work.fromMediaType,mode:work.mode}:null});
    await archiveJob;
    if(archiveReady&&!archive.includes(work.id))await openSaveNote(work.id);
  }
  if(canReviewMetadata)void loadMetadataReviewQueue();
});
enableAppShell();
