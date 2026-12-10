
$('#graphFilters').onclick=e=>{const button=e.target.closest('[data-graph-filter]');if(!button)return;graphFilter=button.dataset.graphFilter;$$('#graphFilters button').forEach(item=>item.classList.toggle('active',item===button));renderArchive()};
$('#shareTasteReport').onclick=shareTasteReport;
$('#exportArchiveJson').onclick=exportArchiveJson;$('#exportArchiveCsv').onclick=exportArchiveCsv;$('#importArchiveButton').onclick=()=>$('#importArchiveFile').click();$('#importArchiveFile').onchange=e=>importArchiveJson(e.target.files?.[0]);
$('#deleteAccountData').onclick=deleteAllAccountData;
$('#archiveSearch').oninput=e=>{archiveQuery=e.target.value;renderArchiveManager()};$('#archiveTypeFilter').onchange=e=>{archiveType=e.target.value;renderArchiveManager()};$('#archiveStateFilter').onchange=e=>{archiveState=e.target.value;renderArchiveManager()};$('#archiveSort').onchange=e=>{archiveSort=e.target.value;renderArchiveManager()};$('#archiveLibrary').onclick=e=>{const open=e.target.closest('[data-library-open]'),edit=e.target.closest('[data-library-edit]'),remove=e.target.closest('[data-library-delete]');if(edit)return openArchiveEditor(edit.dataset.libraryEdit);if(remove)return deleteArchiveItem(remove.dataset.libraryDelete);if(open){showView('discover');selectWork(open.dataset.libraryOpen)}};$('#editArchiveForm').onsubmit=e=>{e.preventDefault();updateArchiveItem()};
function selectConnectionMode(button){mode=button.dataset.mode;$$('#modeTabs button').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-selected',String(active))});renderRecs()}
$('#modeTabs').onclick=e=>{const b=e.target.closest('button');if(b)selectConnectionMode(b)};
$('#modeTabs').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=$$('#modeTabs [role="tab"]'),currentIndex=tabs.indexOf(document.activeElement);if(currentIndex<0)return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(currentIndex+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].focus();selectConnectionMode(tabs[next])};
$('#recommendations').onclick=e=>{const feedback=e.target.closest('[data-feedback]');if(feedback){sendRecommendationFeedback(feedback);return}const card=e.target.closest('[data-recommendation]');if(card)selectWork(card.dataset.recommendation)};
$$('[data-work]').forEach(b=>b.onclick=()=>selectWork(b.dataset.work));$$('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));$('#saveBtn').onclick=save;$('#reportMetadataBtn').onclick=()=>openMetadataReport();$('#metadataProvenance').onclick=e=>{const button=e.target.closest('[data-metadata-missing]');if(button)openMetadataReport(button.dataset.metadataMissing)};$('#metadataReportForm').onsubmit=e=>{e.preventDefault();submitMetadataReport()};
$('#ratingInput').onclick=e=>{const b=e.target.closest('[data-rating]');if(b){selectedRating=Number(b.dataset.rating);paintRating()}};
$('#saveForm').onsubmit=e=>{e.preventDefault();submitSave()};
$('#searchInput').oninput=e=>{const q=e.target.value.trim();clearTimeout(searchTimer);if(searchController)searchController.abort();if(!referenceKey(q)){setSearchOpen(false);return}setSearchOpen(true);$('#searchResults').innerHTML='<div class="search-message">영화·책·애니를 함께 찾고 있어요…</div>';$('#sourceStatus').className='source-status loading';searchTimer=setTimeout(async()=>{searchController=new AbortController();try{const r=await fetch(`/api/search?q=${encodeURIComponent(q)}`,{signal:searchController.signal});if(!r.ok)throw new Error('search');const data=await r.json();data.items.forEach(w=>works[w.id]={...w,...works[w.id]});$('#searchResults').innerHTML=data.items.map(w=>{const poster=safeUrl(w.posterUrl);return`<button class="search-result" role="option" data-result="${esc(w.id)}"><span class="result-thumb" ${poster?`style="background-image:url('${esc(poster)}')"`:''}></span><span><strong>${esc(w.title)}<em class="provider-pill">${esc(w.source)}</em></strong><small>${esc(w.mediaType)} · ${esc(w.year||'연도 미상')} · ${esc(w.creator)}</small></span></button>`}).join('')||'<div class="search-message">검색 결과가 없습니다. 다른 제목으로 찾아보세요.</div>';const active=Object.entries(data.sources).filter(([,v])=>v==='ok').map(([k])=>k),waiting=Object.entries(data.sources).filter(([,v])=>v==='needs_key').map(([k])=>k);$('#sourceStatus').className='source-status '+(waiting.length?'partial':'');$('#sourceStatus').innerHTML=`<span class="live-dot"></span> ${esc(active.join(' · '))} 실시간 연결${waiting.length?` · ${esc(waiting.join(' · '))} 키 등록 대기`:''}`;}catch(err){if(err.name==='AbortError')return;$('#searchResults').innerHTML='<div class="search-message">검색 서비스에 잠시 연결할 수 없습니다. 다시 시도해 주세요.</div>';$('#sourceStatus').className='source-status partial';}},350)};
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
const authForm=$('#authForm'), authEmail=$('#authEmail'), authCode=$('#authCode');
const authMessage=$('#authMessage'), authSubmit=$('#authSubmit'), authSendCode=$('#authSendCode');
let authBusy=false;
const authGoogle=$('#authGoogle');
authGoogle.onclick=async()=>{
  authGoogle.disabled=true;
  try{await startGoogleSignIn()}
  catch{authMessage.textContent='Google 로그인을 시작하지 못했어요. 다시 시도해 주세요.';authGoogle.disabled=false}
};
window.addEventListener('pageshow',()=>{authGoogle.disabled=false});

function setAuthBusy(busy){
  authBusy=busy;
  authEmail.readOnly=busy;
  authSubmit.disabled=busy;
  authSendCode.disabled=busy;
}
authSendCode.onclick=async()=>{
  if(authBusy||!authEmail.reportValidity())return;
  setAuthBusy(true);
  authMessage.textContent='인증 코드를 보내고 있어요…';
  try{
    await requestEmailCode(authEmail.value.trim());
    authCode.value='';
    authMessage.textContent='가장 최근 메일의 인증 코드를 입력해 주세요.';
    authCode.focus();
  }catch(error){authMessage.textContent=error.message}
  finally{setAuthBusy(false)}
};
authForm.onsubmit=async event=>{
  event.preventDefault();
  if(authBusy)return;
  setAuthBusy(true);
  authMessage.textContent='인증 코드를 확인하고 있어요…';
  try{
    await verifyEmailCode(authEmail.value.trim(),authCode.value.trim());
    location.reload();
  }catch(error){authMessage.textContent=error.message}
  finally{setAuthBusy(false)}
};
$$('[data-orbit-pick]').forEach(button => {
  button.addEventListener('click', () => {
    const id = button.dataset.orbitPick;
    selectWork(id, {scrollToDetails: false});
    $('#orbitStatus').textContent = `${works[id].title} 선택됨`;
  });
});
$('#archiveCount').textContent='…';renderWork();
initializeAuth().then(()=>{
  void loadArchive();
  if(canReviewMetadata)void loadMetadataReviewQueue();
});
enableAppShell();
