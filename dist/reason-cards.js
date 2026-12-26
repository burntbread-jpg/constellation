export function renderRecCard(w,i){
 const p=modePreview?w.modeEvidence:null,e=w.reasonEvidence,exact=p&&['edition-form-replacement-k','edition-form-replacement-l','edition-pair-contrast'].includes(p.method),form=exact&&p.method!=='edition-pair-contrast',refs=e?.citations||p?.citations||[];
 const [label,tone]=w.curatedReason?['오프라인 탐색 후보 · 근거 미확인','unverified']:({'source-checked':['양쪽 근거 확인','checked'],'reference-edition':['참조 판본 자료 확인 · 선택 인쇄판 미확인','lead'],'identity-review':['정확 판본 검토 중','lead'],'connection-review':['자료 단서 · 연결 검토 중','lead'],'facet-leads':['출처 단서 · 연결 검토 중','lead'],'editorial-hypothesis':['편집 가설 · 적합성/출처 미검증','unverified'],'needs-review':['탐색 후보 · 근거 미확인','unverified']}[e?.status])||(w.exploratory?['연결 근거 부족 · 둘러보기','unverified']:exact?[form?'시각 기법 대조':'판본 대조','checked']:p?.legacyAudit||p?.legacyAuditK||p?.legacyAuditL?['근거 검수 기록 · 해석 검토 중','lead']:refs.length?['출처 단서 · 연결 검토 중','lead']:['연결 근거 미확인','unverified']);
 const reason=w.curatedReason?'오프라인 탐색 후보라 연결 근거를 확인할 수 없어요.':exact&&p.bridge||w.reason||'구체적인 연결 근거가 아직 없어요.';
 const id=esc(w.id),type=esc(w.mediaType||w.type||'OTHER'),n='rec-'+i;
 const ed=s=>{const a=String(s||'').split('|');return a.length>=3?a.slice(2).join('|')+' ('+a[1]+' · '+a[0]+')':s||'출처'};
 const unique=(a,k)=>[...new Map(a.filter(r=>typeof r.source==='string'&&/^https:\/\//i.test(r.source)).map(r=>[[r.edition,r.source,k?r.kind:''].join('|'),r])).values()];
 const link=(r,t)=>'<li><a href="'+esc(r.source)+'" target="_blank" rel="noopener noreferrer">'+esc(ed(r.edition))+' · '+esc(t)+'</a></li>';
 const src=unique(refs,p),links=src.map(r=>link(r,(r.label||'출처')+(p?' ('+(r.kind==='observed'?'자료에 명시':'자료에 근거한 해석')+')':''))).join('');
 const editions=[...new Set(refs.map(r=>r.edition))],facts=exact&&Array.isArray(p.details)?p.details.map((d,j)=>'<p class="rec-fact"><strong>'+esc(ed(editions[j]))+'</strong> '+esc(d)+'</p>').join(''):'';
 const intro=(!isGenericEditorial(w.editorialIntro)&&w.editorialIntro)||String(w.description||'').split(/[.!?。]\s*/)[0].slice(0,120);
 const oldIntro=intro&&intro!==reason?'<p class="rec-intro">'+esc(intro)+'</p>':'',oldTags=[esc(w.recognition?.[0]?.label||''),(w.sharedTags||[]).map(t=>'#'+esc(t)).join(' ')].filter(Boolean).join(' · ');
 const extra=[e?.qualification?.note?esc(e.qualification.note):'',Number.isFinite(w.similarity)?'내부 연결 점수 '+Math.round(w.similarity*100)+'/100 · 작품 평점 아님':'',(w.sharedTags||[]).map(t=>'#'+esc(t)).join(' '),esc(w.recognition?.[0]?.label||''),w.persisted?'발견 경로에 기록됨':'',intro&&intro!==reason?'작품 소개 · '+esc(intro):''].filter(Boolean).map(t=>'<p>'+t+'</p>').join('');
 const details='<details class="rec-details reason-sources" '+(links?(p?'data-facet-sources':'data-reason-sources'):'')+'><summary>연결 근거 · 상세 정보'+(src.length?' <span>출처 '+src.length+'개</span>':'')+'</summary><div class="rec-detail-body">'+(links?'<p>'+(e?.qualification?.label?esc(e.qualification.label):(tone==='checked'?'자료를 확인한 연결 해석':'출처 단서 · 연결 적합성 미검증'))+'</p>'+facts+'<ul>'+links+'</ul>':'<p>직접 확인한 양쪽 출처가 없습니다.</p>')+(extra?'<div class="rec-detail-extra">'+extra+'</div>':'')+'</div></details>';
 const corrections=unique(p?.legacyFactCorrections||[]),corrected=corrections.length?'<details class="rec-details" data-fact-correction-sources><summary>사실 교정 출처 <span>연결 검증과 별도</span></summary><ul>'+corrections.map(r=>link(r,r.anchor)).join('')+'</ul></details>':'';
 const personal=w.archiveMatch?'<p class="rec-personal">'+(window.trial?.active()?'임시 성좌':'내 성좌')+'와 닮은 점 · '+esc(w.archiveMatch.tag)+'</p>':'';
 const attrs=' data-from="'+esc(w.fromWorkId||current)+'" data-to="'+id+'" data-mode="'+esc(w.mode||mode)+'" data-source-media="'+esc(w.fromMediaType||works[w.fromWorkId||current]?.mediaType||works[w.fromWorkId||current]?.type||'OTHER')+'" data-target-media="'+type+'" data-shared="'+esc(JSON.stringify(w.sharedTags||[]))+'"';
 const feedback=modePreview||w.curatedReason?'':'<div class="rec-feedback" aria-label="이 추천이 마음에 드나요?"><span>이 연결은 어때요?</span><button data-feedback="1"'+attrs+' class="'+(w.feedback===1?'selected':'')+'" aria-label="좋은 추천">♥</button><button data-feedback="-1"'+attrs+' aria-label="숨기기 · 관심 없는 추천">숨기기</button></div>';
 return '<article class="rec-card rec-action" data-card-id="'+id+'"><button type="button" class="rec-open" data-recommendation="'+id+'"><span class="rec-kicker"><span class="type">'+type+(w.year?' · '+esc(w.year):'')+'</span><span id="'+n+'s" class="match-score" data-reliability="'+tone+'">'+esc(label)+'</span></span><h4 id="'+n+'t">'+esc(w.title)+'</h4><span class="creator">'+esc(w.creator||'창작자 확인 중')+'</span>'+oldIntro+'<span class="rec-reason-heading">추천 이유 <span id="'+n+'a" class="rec-open-hint">작품 보기 ↗</span></span><p id="'+n+'r" class="reason'+(modePreview?'':' bridge-note')+'">'+esc(reason)+'</p>'+(oldTags?'<small class="rec-overview-tags">'+oldTags+'</small>':'')+personal+'</button>'+details+corrected+feedback+'</article>';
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
  facetLoad||=import('/personal-facet-af.js?v=5').then(m=>facetModule=m).catch(()=>{facetLoad=null;return null;});
  const m=await facetLoad;
  if(turn!==facetVersion||!panel.isConnected||!panel.open)return;
  if(!m){status.textContent='관심 지점을 불러오지 못했어요. 다시 열어 주세요.';return;}
  panel.removeEventListener('toggle',open);m.resetPersonalFacetAF(true,panel);
 }
 panel.addEventListener('toggle',open);
};
