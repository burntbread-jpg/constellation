// The recommendation engine and navigation still receive full reasons, citations,
// and reason tokens. The recommendation cards deliberately render none of them.
export function renderRecCard(w,i){
 const p=modePreview?w.modeEvidence:null,e=w.reasonEvidence,exact=p&&['edition-form-replacement-k','edition-form-replacement-l','edition-pair-contrast'].includes(p.method),refs=e?.citations||p?.citations||[];
 const [label,tone]=w.curatedReason?['탐색 후보','unverified']:({'source-checked':['근거 확인','checked'],'reference-edition':['참조 판본','lead'],'identity-review':['판본 검토 중','lead'],'connection-review':['연결 검토 중','lead'],'facet-leads':['연결 검토 중','lead'],'editorial-hypothesis':['탐색 후보','unverified'],'needs-review':['탐색 후보','unverified']}[e?.status])||(w.exploratory?['탐색 후보','unverified']:exact?['검수된 연결','checked']:p?.legacyAudit||p?.legacyAuditK||p?.legacyAuditL||refs.length?['연결 검토 중','lead']:['탐색 후보','unverified']);
 const id=esc(w.id),type=esc(w.mediaType||w.type||'OTHER'),n='rec-'+i;
 const intro=(!isGenericEditorial(w.editorialIntro)&&w.editorialIntro)||String(w.description||'').split(/[.!?。]\s*/)[0].slice(0,120);
 const oldIntro=intro&&![w.reason,w.curatedReason,p?.bridge].filter(Boolean).some(reason=>reason===intro||reason.startsWith(intro))?'<p class="rec-intro">'+esc(intro)+'</p>':'';
 const recognition=w.recognition?.[0]?.label?'<small class="rec-overview-tags">'+esc(w.recognition[0].label)+'</small>':'';
 const attrs=' data-from="'+esc(w.fromWorkId||current)+'" data-to="'+id+'" data-mode="'+esc(w.mode||mode)+'" data-source-media="'+esc(w.fromMediaType||works[w.fromWorkId||current]?.mediaType||works[w.fromWorkId||current]?.type||'OTHER')+'" data-target-media="'+type+'" data-shared="'+esc(JSON.stringify(w.sharedTags||[]))+'"';
 const feedback=modePreview||w.curatedReason?'':'<div class="rec-feedback" aria-label="이 추천이 마음에 드나요?"><span>이 연결은 어때요?</span><button data-feedback="1"'+attrs+' class="'+(w.feedback===1?'selected':'')+'" aria-label="좋은 추천">♥</button><button data-feedback="-1"'+attrs+' aria-label="숨기기 · 관심 없는 추천">숨기기</button></div>';
 return '<article class="rec-card rec-action" data-card-id="'+id+'"><button type="button" class="rec-open" data-recommendation="'+id+'"><span class="rec-kicker"><span class="type">'+type+(w.year?' · '+esc(w.year):'')+'</span><span id="'+n+'s" class="match-score" data-reliability="'+tone+'">'+esc(label)+'</span></span><h4 id="'+n+'t">'+esc(w.title)+'</h4><span class="creator">'+esc(w.creator||'창작자 확인 중')+'</span>'+oldIntro+recognition+'<span id="'+n+'a" class="rec-open-hint">작품 보기 ↗</span></button>'+feedback+'</article>';
}

// The collapsed entry is cheap; the separate module and API load only when opened.
let facetModule,facetLoad,facetVersion=0;
window.facetAF=show=>{
 const turn=++facetVersion;
 facetModule?.resetPersonalFacetAF(false);
 $('#personalFacetAF')?.remove();
 const eligible=show&&!modePreview&&mode!=='discovery'&&$('#archiveView').hidden&&authResolved&&(authUser?archiveReady&&archive.length:window.trial?.activeWorks().length);
 if(!eligible)return;
 const panel=document.createElement('details');panel.id='personalFacetAF';panel.className='trial-panel';panel.style.marginTop='16px';panel.style.minWidth='0';
 const summary=document.createElement('summary');summary.textContent='내가 저장한 작품의 관심 지점으로 다시 찾아보기';panel.append(summary);
 const status=document.createElement('p');status.setAttribute('role','status');panel.append(status);
 $('#recommendations').after(panel);
 async function open(){
  if(!panel.open)return;
  status.textContent='관심 지점을 불러오는 중…';
  facetLoad||=import('/personal-facet-af.js?v=6').then(m=>facetModule=m).catch(()=>{facetLoad=null;return null;});
  const m=await facetLoad;
  if(turn!==facetVersion||!panel.isConnected||!panel.open)return;
  if(!m){status.textContent='관심 지점을 불러오지 못했어요. 다시 열어 주세요.';return;}
  panel.removeEventListener('toggle',open);m.resetPersonalFacetAF(true,panel);
 }
 panel.addEventListener('toggle',open);
};
