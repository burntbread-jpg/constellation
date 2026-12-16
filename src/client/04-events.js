
$('#graphFilters').onclick=e=>{const button=e.target.closest('[data-graph-filter]');if(!button)return;graphFilter=button.dataset.graphFilter;$$('#graphFilters button').forEach(item=>item.classList.toggle('active',item===button));renderArchive()};
$('#shareTasteReport').onclick=shareTasteReport;
$('#exportArchiveJson').onclick=exportArchiveJson;$('#exportArchiveCsv').onclick=exportArchiveCsv;$('#importArchiveButton').onclick=()=>$('#importArchiveFile').click();$('#importArchiveFile').onchange=e=>importArchiveJson(e.target.files?.[0]);
$('#deleteAccountData').onclick=deleteAllAccountData;
$('#archiveSearch').oninput=e=>{archiveQuery=e.target.value;renderArchiveManager()};$('#archiveTypeFilter').onchange=e=>{archiveType=e.target.value;renderArchiveManager()};$('#archiveStateFilter').onchange=e=>{archiveState=e.target.value;renderArchiveManager()};$('#archiveSort').onchange=e=>{archiveSort=e.target.value;renderArchiveManager()};$('#archiveLibrary').onclick=e=>{const open=e.target.closest('[data-library-open]'),edit=e.target.closest('[data-library-edit]'),remove=e.target.closest('[data-library-delete]');if(edit)return openArchiveEditor(edit.dataset.libraryEdit);if(remove)return deleteArchiveItem(remove.dataset.libraryDelete);if(open){showView('discover');selectWork(open.dataset.libraryOpen)}};$('#editArchiveForm').onsubmit=e=>{e.preventDefault();updateArchiveItem()};
function selectConnectionMode(button){mode=button.dataset.mode;saveWorkLocation(true);$$('#modeTabs button').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-selected',String(active))});renderRecs()}
$('#modeTabs').onclick=e=>{const b=e.target.closest('button');if(b)selectConnectionMode(b)};
$('#modeTabs').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=$$('#modeTabs [role="tab"]'),currentIndex=tabs.indexOf(document.activeElement);if(currentIndex<0)return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(currentIndex+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].focus();selectConnectionMode(tabs[next])};
$('#recommendations').onclick=e=>{const feedback=e.target.closest('[data-feedback]');if(feedback){sendRecommendationFeedback(feedback);return}const card=e.target.closest('[data-recommendation]');if(card)void openRecommendation(card)};
$$('[data-work]').forEach(b=>b.onclick=()=>selectWork(b.dataset.work));$$('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));$('#saveBtn').onclick=save;$('#reportMetadataBtn').onclick=()=>openMetadataReport();$('#metadataProvenance').onclick=e=>{const button=e.target.closest('[data-metadata-missing]');if(button)openMetadataReport(button.dataset.metadataMissing)};$('#metadataReportForm').onsubmit=e=>{e.preventDefault();submitMetadataReport()};
$('#saveForm').onsubmit=e=>{e.preventDefault();submitSave()};
const searchCache=new Map();
let partialQuery=null;
function paintSearch(data){
  const focused=document.activeElement?.dataset.result;
  data.items.forEach(w=>works[w.id]={...w,...works[w.id]});$('#searchResults').innerHTML=data.items.map(w=>{const poster=safeUrl(w.posterUrl);return`<button class="search-result" role="option" data-result="${esc(w.id)}"><span class="result-thumb" ${poster?`style="background-image:url('${esc(poster)}')"`:''}></span><span><strong>${esc(w.title)}<em class="provider-pill">${esc(w.source)}</em></strong><small>${esc(w.mediaType)} · ${esc(w.year||'연도 미상')} · ${esc(w.creator)}</small></span></button>`}).join('')||'<div class="search-message">검색 결과가 없습니다. 다른 제목으로 찾아보세요.</div>';
  if(focused)Array.from(document.querySelectorAll('[data-result]')).find(b=>b.dataset.result===focused)?.focus({preventScroll:true});
  partialQuery=data.partial?$('#searchInput').value.trim():null;
  if(data.partial){
    $('#sourceStatus').className='source-status partial';
    $('#sourceStatus').textContent='일부 검색처에서 응답하지 않았어요. 검색창에서 Enter를 누르면 더 오래 기다려요.';
    if(!data.items.length)$('#searchResults').innerHTML='<div class="search-message">아직 결과가 없어요. Enter로 다시 찾아보세요.</div>';
    return;
  }
  const active=Object.entries(data.sources).filter(([,v])=>v==='ok').map(([k])=>k),waiting=Object.entries(data.sources).filter(([,v])=>v==='needs_key').map(([k])=>k);$('#sourceStatus').className='source-status '+(waiting.length?'partial':'');$('#sourceStatus').innerHTML=`<span class="live-dot"></span> ${esc(active.join(' · '))} 실시간 연결${waiting.length?` · ${esc(waiting.join(' · '))} 키 등록 대기`:''}`;
}
$('#searchInput').oninput=e=>runSearch(e);
$('#searchInput').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&partialQuery===e.target.value.trim()){
    e.preventDefault();runSearch(e,true);
  }
};
async function runSearch(e,full=false){
  partialQuery=null;
  const q=e.target.value.trim(),key=referenceKey(q);
  clearTimeout(searchTimer);searchController?.abort();
  if(!key){setSearchOpen(false);return}
  const controller=searchController=new AbortController();
  setSearchOpen(true);
  const cached=!full&&searchCache.get(q);
  if(cached&&Date.now()-cached.at<120000){paintSearch(cached.data);return}
  $('#searchResults').innerHTML='<div class="search-message">영화·책·애니를 함께 찾고 있어요…</div>';
  $('#sourceStatus').className='source-status loading';
  $('#sourceStatus').textContent=full?'전체 검색처의 응답을 기다리고 있어요…':'검색 중…';
  let preview=false,finished=false;
  void loadWorkReferences().then(refs=>{
    if(controller.signal.aborted||finished)return;
    const items=refs.filter(w=>w.posterUrl&&w.year&&[w.title,w.originalTitle,...(w.aliases||[])].some(t=>referenceKey(t)===key)).map(localReference);
    if(items.length){preview=items;paintSearch({items,sources:{'검수 카탈로그':'ok'}})}
  });
  searchTimer=setTimeout(async()=>{
    try{
      const r=await fetch('/api/search?q='+encodeURIComponent(q)+(full?'&full=1':''),{signal:controller.signal});
      if(!r.ok)throw new Error('search');
      const data=await r.json();
      if(controller.signal.aborted)return;
      finished=true;
      if(data.items.length&&!data.partial){
        if(searchCache.size>=30)searchCache.delete(searchCache.keys().next().value);
        searchCache.set(q,{at:Date.now(),data});
      }
      if(!preview||data.items.length)paintSearch(data);
      else if(data.partial)paintSearch({...data,items:preview});
    }catch(err){
      if(controller.signal.aborted||preview)return;
      $('#searchResults').innerHTML='<div class="search-message">검색 서비스에 잠시 연결할 수 없습니다. 다시 시도해 주세요.</div>';
      $('#sourceStatus').className='source-status partial';
    }
  },220);
};
$('#searchResults').onclick=e=>{const b=e.target.closest('[data-result]');if(b){setSearchOpen(false);selectWork(b.dataset.result)}};
$('#searchResults').onkeydown=e=>{const items=$$('#searchResults [data-result]'),index=items.indexOf(document.activeElement);if(e.key==='ArrowDown'&&items.length){e.preventDefault();items[(index+1)%items.length].focus()}if(e.key==='ArrowUp'&&items.length){e.preventDefault();items[(index-1+items.length)%items.length].focus()}};
document.addEventListener('click',e=>{const undo=e.target.closest('[data-undo-archive-delete]');if(undo){restoreArchiveItem(pendingArchiveRestore);return}const retry=e.target.closest('[data-retry-archive]');if(retry){retry.disabled=true;retry.textContent='불러오는 중…';loadArchive();return}if(!e.target.closest('.search-wrap'))setSearchOpen(false)});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&String(e.key).toLowerCase()==='k'){e.preventDefault();$('#searchInput').focus()}if(e.key==='Escape')setSearchOpen(false);if(e.key==='ArrowDown'&&document.activeElement===$('#searchInput')){const first=$('#searchResults [data-result]');if(first){e.preventDefault();first.focus()}}});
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
if(new URLSearchParams(location.search).has('work'))void restoreWorkLocation();else renderWork();
initializeAuth().then(async()=>{
  paintArchiveAuth();
  const archiveJob=loadArchive();
  if(authUser&&googleReturn?.action==='archive')showView('archive');
  const work=googleReturn?.work;
  if(authUser&&googleReturn?.action==='save'&&work?.id&&work.title){
    works[work.id]={...work,...works[work.id]};
    await selectWork(work.id,{origin:work.fromWorkId?{fromWorkId:work.fromWorkId,sourceMediaType:work.fromMediaType,mode:work.mode}:null});
    await archiveJob;
    if(archiveReady&&!archive.includes(work.id))await openSaveNote(work.id);
  }
  if(canReviewMetadata)void loadMetadataReviewQueue();
});
enableAppShell();
