// Only saved public editions and bilateral source receipts enter this view.
// No account data or returned connection is written to browser storage.
const panel=document.createElement('section');
panel.id='archiveMeaning';panel.className='archive-meaning';panel.hidden=true;panel.setAttribute('aria-labelledby','meaningTitle');
panel.innerHTML='<header class="meaning-heading"><p class="eyebrow">MY CONSTELLATION · ✦</p><h1 id="meaningTitle">내 성좌의 이야기</h1><p>내가 담은 작품끼리, 실제로 확인한 연결 이유를 읽어보세요.<br><small class="meaning-spoilers">작품의 전개 내용이 포함될 수 있어요.</small></p></header><div id="meaningBody" aria-live="polite"></div>';
$('#archiveView').prepend(panel);
const style=document.createElement('link');style.rel='stylesheet';style.href='/archive-meaning.css?v=1';document.head.append(style);
let request=null,guestKey='',activePairs=[],visibleKey='';
const body=panel.querySelector('#meaningBody');
const modes={story:'STORY · 사건과 선택',mood:'MOOD · 정서',idea:'IDEA · 질문'};
const saved=()=>authUser?archive.map(id=>works[id]).filter(Boolean):window.trial?.activeWorks()||[];
const fingerprint=list=>JSON.stringify(list.map(w=>[w.id,w.title,w.year,w.mediaType||w.type,w.creator]));
const associations=(data,list)=>{
 const ids=new Map(list.map(w=>[w.id,w]));
 const seen=new Set();
 return (Array.isArray(data?.associations)?data.associations:[]).filter(a=>{
  if(!a||a.status!=='source-checked'||!modes[a.mode]||a.sourceId===a.targetId||!ids.has(a.sourceId)||!ids.has(a.targetId)||!a.sourceTitle||!a.targetTitle||typeof a.reason!=='string'||!a.reason.trim()||!a.sourceEdition||!a.targetEdition)return false;
  const key=[a.sourceId,a.targetId].sort().join('|');if(seen.has(key))return false;
  const refs=Array.isArray(a.citations)?a.citations.filter(c=>c?.label&&typeof c.source==='string'&&c.source.startsWith('https://')&&safeUrl(c.source)):[];
  if(!refs.some(c=>c.edition===a.sourceEdition)||!refs.some(c=>c.edition===a.targetEdition))return false;
  seen.add(key);return true;
 });
};
function editionLabel(edition){const [media,year,...title]=String(edition||'').split('|');return title.length?[media,year,title.join('|')].filter(Boolean).join(' · '):edition}
function sources(a){
 const items=[...new Map(a.citations.filter(c=>c?.label&&typeof c.source==='string'&&c.source.startsWith('https://')&&safeUrl(c.source)).map(c=>[c.edition+'|'+c.source,c])).values()];
 return '<details class="meaning-sources"><summary>양쪽 작품의 출처 보기 <span>'+items.length+'개</span></summary><ul>'+items.map(c=>'<li><small>'+esc(editionLabel(c.edition))+'</small><a href="'+esc(safeUrl(c.source))+'" target="_blank" rel="noopener noreferrer">'+esc(c.label)+' ↗</a></li>').join('')+'</ul></details>';
}
function workButton(a,side,list){
 const id=a[side+'Id'],title=a[side+'Title'],w=list.find(w=>w.id===id),poster=safeUrl(w?.posterUrl),ed=String(a[side+'Edition']).split('|');
 return '<button type="button" class="meaning-work" data-meaning-work="'+esc(id)+'"><span class="meaning-cover" aria-hidden="true">✦'+(poster?'<img alt="" loading="lazy" src="'+esc(poster)+'"/>':'')+'</span><span><small>'+esc([ed[0],ed[1]].filter(Boolean).join(' · ')||[w?.mediaType,w?.year].filter(Boolean).join(' · '))+'</small><strong>'+esc(title)+'</strong><span class="meaning-open">작품 보기 ↗</span></span></button>';
}
function pairMarkup(a,list){
 return '<article class="meaning-pair"><div class="meaning-meta"><span class="meaning-mode">'+esc(modes[a.mode])+'</span><span class="meaning-verified">양쪽 근거 확인</span></div><div class="meaning-pair-works">'+workButton(a,'source',list)+'<span class="meaning-join" aria-hidden="true">✦</span>'+workButton(a,'target',list)+'</div><p class="meaning-reason">'+esc(a.reason)+'</p>'+sources(a)+'</article>';
}
function notice(text,extra=''){body.innerHTML='<div class="meaning-empty"><span class="meaning-star" aria-hidden="true">✧</span><p>'+esc(text)+'</p>'+extra+'</div>'}
function paint(data,list){
 activePairs=associations(data,list);
 if(activePairs.length){const first=activePairs.slice(0,3),rest=activePairs.slice(3);body.innerHTML=first.map(a=>pairMarkup(a,list)).join('')+(rest.length?'<details class="meaning-more"><summary>연결 더 보기 · '+rest.length+'개</summary><div>'+rest.map(a=>pairMarkup(a,list)).join('')+'</div></details>':'')+(Number(data?.associationSummary?.verifiedConnections)>Number(data?.associations?.length)?'<p class="meaning-limit">확인된 연결 중 일부를 보여드려요.</p>':'');body.querySelectorAll('img').forEach(im=>{im.onerror=()=>im.remove()});return}
 notice('아직 저장한 작품 사이의 구체적인 연결 이유를 확인하지 못했어요. 다른 작품을 더 담으면 연결을 다시 찾아볼게요.','<button type="button" data-meaning-discover>다른 작품 탐색</button>');
}
function reset(){request?.abort();request=null;guestKey='';visibleKey='';activePairs=[];body.textContent='';panel.hidden=true;$('#archiveAnalysisDetails').open=true}
function sync(){
 if($('#archiveView').hidden||!authResolved||(!authUser&&!window.trial?.active())){request?.abort();request=null;guestKey='';visibleKey='';activePairs=[];body.textContent='';panel.hidden=true;return}
 const list=saved(),key=fingerprint(list),owner=authUser,epoch=accountEpoch;
 const identity=(owner?'account:'+epoch:'trial')+key;
 // Legacy visual map leads for signed-in owners; guest associations stay in the trial view.
 const visualMap=$('#archiveAnalysisDetails'),archiveView=$('#archiveView');
 if(owner){if(panel.previousElementSibling!==visualMap)visualMap.after(panel);}else if(panel.parentElement!==archiveView)archiveView.prepend(panel);
 panel.hidden=false;
 panel.querySelector('#meaningTitle').textContent=owner?'내 성좌의 이야기':'나의 첫 성좌 이야기';
 if(identity!==visibleKey){activePairs=[];body.textContent='';visibleKey=identity;$('#connectionDetail').textContent='별이나 연결선을 선택하면 확인된 이유를 볼 수 있어요.'}
 if(owner&&!archiveReady){notice(archiveError?'저장 작품을 불러오지 못했어요. 다시 연결해 주세요.':'내 성좌를 불러오고 있어요…',archiveError?'<button type="button" data-meaning-retry>다시 확인</button>':'');return}
 if(!list.length){request?.abort();request=null;guestKey='';notice('좋아한 작품을 하나 담아 첫 별을 만들어 보세요.','<button type="button" data-meaning-discover>작품 탐색</button>');return}
 if(list.length===1){request?.abort();request=null;guestKey='';notice('첫 별이 생겼어요. 두 번째 작품이 들어오면, 같거나 다른 선택의 이유를 찾아볼게요.','<button type="button" data-meaning-discover>두 번째 작품 찾기</button>');return}
 if(owner){
  if(graphLoading){activePairs=[];notice('저장 작품 사이의 확인된 연결을 찾고 있어요…');return}
  if(constellationGraph?.archiveKey!==archive.join('|')||!Array.isArray(constellationGraph.associations)){activePairs=[];notice('지금 연결 근거를 불러오지 못했어요. 저장 작품은 그대로입니다.','<button type="button" data-meaning-retry>다시 확인</button>');return}
  paint(constellationGraph,list);return
 }
 if(guestKey===key)return;
 request?.abort();const controller=request=new AbortController();guestKey=key;activePairs=[];notice('저장 작품 사이의 확인된 연결을 찾고 있어요…');
 fetch('/api/constellation/associations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({trialWorks:list}),signal:controller.signal}).then(async r=>{
  const data=await r.json();if(controller.signal.aborted||authUser||epoch!==accountEpoch||$('#archiveView').hidden||fingerprint(saved())!==key)return;
  if(!r.ok||!Array.isArray(data.associations))throw Error('unavailable');
  paint(data,list);
 }).catch(()=>{if(!controller.signal.aborted&&!authUser&&epoch===accountEpoch&&fingerprint(saved())===key&&!$('#archiveView').hidden){activePairs=[];notice('지금 연결 근거를 불러오지 못했어요. 임시 성좌는 이 브라우저에 그대로 남아 있어요.','<button type="button" data-meaning-retry>다시 확인</button>')}}).finally(()=>{if(request===controller)request=null});
}
panel.addEventListener('click',event=>{
 const work=event.target.closest('[data-meaning-work]');
 if(work){const w=saved().find(x=>x.id===work.dataset.meaningWork);if(w){works[w.id]={...w,...works[w.id]};void selectWork(w.id)}return}
 if(event.target.closest('[data-meaning-discover]')){showView('discover');$('#searchInput').focus();return}
 if(event.target.closest('[data-meaning-retry]')){if(authUser)void (archiveReady?loadConstellationGraph():loadArchive());else{guestKey='';sync()}}
});
$('#archiveAnalysisDetails').addEventListener('toggle',()=>{if($('#archiveAnalysisDetails').open&&!$('#archiveView').hidden)renderArchive()});
function relation(a){return '<div class="meaning-graph-proof"><div class="edge-detail-head"><strong>'+esc(a.sourceTitle)+'</strong><span>↔</span><strong>'+esc(a.targetTitle)+'</strong></div><small>'+esc(modes[a.mode])+' · 양쪽 근거 확인</small><p>'+esc(a.reason)+'</p>'+sources(a)+'</div>'}
function node(id){const w=works[id];if(!w||!archive.includes(id))return;const a=activePairs.find(x=>x.sourceId===id||x.targetId===id);
 $('#connectionDetail').innerHTML='<strong>'+esc(w.title)+'</strong>'+(a?relation(a):'<p>연결 이유 아직 미검증</p>')+'<div class="archive-review"><strong>'+esc('★'.repeat(Math.max(0,Math.min(5,Number(w.rating)||0))))+'</strong> '+esc(w.myComment||w.aiComment||'')+'</div>';
}
function edge(e){if(!e||!archive.includes(e.sourceId)||!archive.includes(e.targetId))return;const a=activePairs.find(x=>[x.sourceId,x.targetId].includes(e.sourceId)&&[x.sourceId,x.targetId].includes(e.targetId));
 $('#connectionDetail').innerHTML=a?relation(a):'<div class="edge-detail-head"><strong>'+esc(works[e.sourceId]?.title)+'</strong><span>↔</span><strong>'+esc(works[e.targetId]?.title)+'</strong></div><p>연결 이유 아직 미검증</p><small>지도 선은 계산된 연결 신호이며, 현재 불러온 근거에서는 작품 사이의 구체적인 이유를 확인하지 못했어요.</small>';
}
window.archiveMeaning={sync,reset,node,edge};sync();
