function toast(msg){const t=$('#toast');clearTimeout(toastTimer);t.textContent=msg;t.classList.add('show');toastTimer=setTimeout(()=>t.classList.remove('show'),2200)}
function paintPreferenceSignals(){const box=$('#preferenceSignals');if(!box)return;const tags=tasteProfile.learnedTags||[];box.innerHTML=tags.length?`<div class="preference-title"><span>추천에서 학습한 취향</span><small>${Number(tasteProfile.feedbackCount)||0}개의 반응</small></div><div class="preference-tags">${tags.map(item=>`<span class="${item.sentiment==='more'?'more':'less'}">${item.sentiment==='more'?'＋':'−'} #${esc(item.tag)}</span>`).join('')}</div>`:'<p>추천에 반응하면 개인화된 취향 신호가 여기에 쌓입니다.</p>'}
function paintBridgeWork(){const box=$('#bridgeWork');if(!box)return;const items=archive.filter(id=>works[id]);if(!items.length){box.innerHTML='<p>작품을 저장하면 성좌의 핵심 다리를 분석합니다.</p>';return}const ranked=items.map(id=>{const graphLinks=connectionGraph.filter(edge=>edge.fromWorkId===id||edge.id===id).length,vectorLinks=similarityEdges.filter(edge=>edge.sourceId===id||edge.targetId===id).length,profile=bridgeProfile(works[id]);return{id,profile,links:graphLinks+vectorLinks,total:profile.score+(graphLinks+vectorLinks)*4}}).sort((a,b)=>b.total-a.total),best=ranked[0],w=works[best.id];box.innerHTML=`<div class="bridge-work-title"><span>성좌의 핵심 다리</span><strong>${best.profile.score}</strong></div><h4>${esc(w.title)}</h4><p>${esc(best.profile.context)}</p><small>${best.links}개의 성좌 연결 · ${best.profile.awards.length?best.profile.awards.map(esc).join(' · '):'메타데이터 기반 분석'}</small>`}
async function loadTasteProfile(){const owner=authUser;try{const r=await fetch('/api/taste-profile'),data=await r.json();if(owner===authUser&&r.ok){tasteProfile=data;$('#tasteStatement').textContent=data.statement;paintPreferenceSignals()}}catch{}}
async function loadSimilarities(){const owner=authUser;try{const r=await fetch('/api/taste-similarities'),data=await r.json();if(owner===authUser)similarityEdges=r.ok?data.edges||[]:[]}catch{if(owner===authUser)similarityEdges=[]}}
async function loadConnections(){const owner=authUser;try{const r=await fetch('/api/connections'),data=await r.json();if(owner!==authUser)return;connectionGraph=r.ok?(data.items||[]).filter(w=>w.mode!=='archive'):[];connectionGraph.forEach(w=>works[w.id]={...w,...works[w.id]})}catch{if(owner===authUser)connectionGraph=[]}}
let graphTurn=0,graphLoading=false,meaningJob;
function openMeaning(){meaningJob||=import('/archive-meaning.js?v=1').catch(()=>{meaningJob=null});void meaningJob.then(()=>window.archiveMeaning?.sync())}
async function loadConstellationGraph(){const owner=authUser,turn=++graphTurn,key=archive.join('|');graphLoading=true;window.archiveMeaning?.sync();try{const r=await fetch('/api/constellation'),data=await r.json();if(owner!==authUser||turn!==graphTurn||key!==archive.join('|'))return null;if(!r.ok)throw new Error(data.error||'constellation');constellationGraph={...data,archiveKey:key};(data.nodes||[]).forEach(w=>works[w.id]={...w,...works[w.id]});similarityEdges=(data.edges||[]).map(edge=>({sourceId:edge.sourceId,targetId:edge.targetId,similarity:edge.score}));return data}catch{if(owner===authUser&&turn===graphTurn){constellationGraph=null;await loadSimilarities()}return null}finally{if(owner===authUser&&turn===graphTurn){graphLoading=false;window.archiveMeaning?.sync()}}}
// @internal Public metadata can be improved by the reviewed catalog. Only the user's
// @internal archive owns ratings, notes and dates.
const privateArchiveFields=['rating','myComment','aiComment','analysisStatus','analysis','archiveState','savedAt','updatedAt'];
function clearArchiveSession(){
  for(const work of Object.values(works))for(const key of privateArchiveFields)delete work[key];
  archive=[];archiveReady=false;graphTurn++;graphLoading=false;window.archiveMeaning?.reset();archiveError='로그인이 필요합니다.';
  tasteProfile={tags:[],statement:''};similarityEdges=[];connectionGraph=[];constellationGraph=null;
  dismissUndo();archiveRestoreInFlight=false;
  arrival=null;recentTitles=[];recTrail.length=0;hiddenTitles.clear();navReset();invalidateRecommendations();
  observer?.disconnect();clearTimeout(toastTimer);
  $('#toast').textContent='';$('#toast').classList.remove('show');
  $('#archiveCount').textContent='0';$('#archiveSearch').value='';archiveQuery='';window.trial?.resetSummary();
  for(const id of ['#tasteStatement','#connectionDetail','#constellationStats','#dnaBars','#tasteTags','#recommendations','#connectionIntro'])$(id).textContent='';
  $('#constellation').onclick=null;
  for(const id of ['#saveDialog','#editArchiveDialog','#metadataReviewDialog']){
    const dialog=$(id);
    if(dialog?.open)dialog.close();
    dialog?.querySelector('form')?.reset();
  }
  delete $('#saveDialog').dataset.workId;$('#saveDialogTitle').textContent='';$('#saveFeedback').textContent='';
  $('#editArchiveTitle').textContent='저장 작품 수정';
  paintPosterOrbit(works[current],[]);
  renderArchive();paintPreferenceSignals();paintBridgeWork();renderTasteReport();renderArchiveManager();
}

function mergeArchiveWork(w){
  const merged={...w,...works[w.id]};
  for(const key of privateArchiveFields)if(Object.hasOwn(w,key))merged[key]=w[key];
  works[w.id]=merged;
}
async function loadArchive(){const owner=authUser;archiveError='';try{const r=await fetch('/api/archive');if(owner!==authUser)return;if(r.status===401&&!authUser){archiveReady=false;paintArchiveAuth();return}const data=await r.json();if(owner!==authUser)return;if(!r.ok)throw new Error(data.error||'archive');const next=data.items.map(w=>w.id);archive=next;data.items.forEach(mergeArchiveWork);invalidateRecommendations();archiveReady=true;archiveError='';paintArchiveAuth();$('#archiveCount').textContent=archive.length;renderWork();if(!$('#archiveView').hidden){renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager()}await Promise.allSettled([loadTasteProfile(),loadConnections(),loadConstellationGraph()]);if(owner!==authUser)return;if(!$('#archiveView').hidden){renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager()}}catch(error){if(owner!==authUser)return;archiveReady=false;archiveError=error.message||'archive';$('#archiveCount').textContent='!';renderRecs();if(!$('#archiveView').hidden)$('#constellation').innerHTML='<div class="archive-empty">아카이브를 불러오지 못했습니다.<br><button class="archive-retry" data-retry-archive>다시 불러오기</button></div>';toast(error.message==='로그인이 필요합니다.'?'로그인 후 아카이브를 사용할 수 있어요.':'아카이브 연결을 확인해 주세요.')}}
let tasteNoteStyles;
function loadTasteNoteStyles(){
  return tasteNoteStyles ||= new Promise(resolve=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href='/taste-note.css?v=1';
    link.onload=resolve;
    link.onerror=()=>{link.remove();tasteNoteStyles=null;resolve()};
    document.head.append(link);
  });
}
function paintArchiveAuth(){
  const needsLogin=!archiveReady&&!authUser;
  $('#archiveAuthCard').hidden=!needsLogin||window.trial?.active();
  $('#archiveContent').hidden=needsLogin;
  window.trial?.paint();window.archiveMeaning?.sync();
}
async function openSaveNote(id){
  await loadTasteNoteStyles();
  const dialog=$('#saveDialog');
  if(current!==id||dialog.open)return;
  $('#saveForm').reset();dialog.dataset.workId=id;$('#saveFeedback').textContent='';
  $('#saveDialogTitle').textContent=works[id].title;
  dialog.showModal();
}
async function save(){
  if(!authUser&&!window.trial)await import('/guest-trial.js?v=3').catch(()=>{});
  if(window.trial?.active())return window.trial.toggle(current);
  if(!archiveReady){
    if(!authUser){
      const card=$('#saveAuthCard');
      card.hidden=false;
      card.querySelector('button').focus();
    }else toast(archiveError?'아카이브 연결을 확인한 뒤 다시 시도해 주세요.':'아카이브를 불러오는 중입니다.');
    return;
  }
  if(archive.includes(current))return deleteArchiveItem(current);
  return openSaveNote(current);
}
async function submitSave(){
  const button=$('#analyzeSaveBtn'),dialog=$('#saveDialog'),id=dialog.dataset.workId;
  const owner=authUser,feedback=$('#saveFeedback'),recommendationContext=arrival;
  if(button.disabled||!dialog.open)return;
  if(id!==current||!archiveReady){dialog.close();toast('작품을 다시 선택해 주세요.');return}
  button.disabled=true;button.textContent='저장 중…';feedback.textContent='';
  try{
    const body=JSON.stringify({work:{...works[id],id},rating:Number($('#saveForm').elements.rating.value),
      myComment:$('#commentInput').value,...(recommendationContext?{recommendationContext}:{})});
    const r=await fetch('/api/archive',{method:'POST',headers:{'content-type':'application/json'},body}),data=await r.json();
    if(owner!==authUser)return;
    if(r.status===429){
      const delay=Number(r.headers.get('retry-after')||data.retryAfter);
      feedback.textContent=delay>0&&delay<=65?`저장 한도에 도달했어요. ${Math.ceil(delay)}초 후 다시 눌러 주세요.`:'잠시 후 다시 눌러 주세요.';
      return;
    }
    if(!r.ok||data.work?.id!==id)throw new Error(data.error||'저장하지 못했습니다.');
    if(current===id)arrival=null;
    mergeArchiveWork(data.work);
    archive=[id,...archive.filter(key=>key!==id)];
    invalidateRecommendations();archiveReady=true;archiveError='';
    $('#archiveCount').textContent=archive.length;
    await Promise.all([loadTasteProfile(),loadConstellationGraph()]);
    if(owner!==authUser)return;
    if(dialog.dataset.workId===id)dialog.close();
    renderWork();
    if(!$('#archiveView').hidden){renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager()}
    toast('Taste DNA가 성좌에 기록됐어요.');
  }catch(error){
    const message=error.message||'분석하지 못했습니다.';
    if(owner!==authUser)return;
    if(dialog.open&&dialog.dataset.workId===id)feedback.textContent=message;else toast(message);
  }finally{button.disabled=false;button.textContent='성좌에 담기'}
}
function showView(view,{restore=false,render=true}={}){
 const changed=$('#archiveView').hidden===(view==='archive');
 if(changed&&!restore&&navReady){saveWorkLocation(false,{view,keep:true});recAbort?.abort();deckCache.clear();}
 $('#discoverView').hidden=view!=='discover';$('#archiveView').hidden=view!=='archive';$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));if(view==='discover'&&render)renderRecs();if(view==='archive'){
  window.facetAF?.(0);
  openMeaning();
  if(!$('#mapStyles')){
    const link=document.createElement('link');
    link.id='mapStyles';link.rel='stylesheet';link.href='/constellation-map.css?v=1';
    link.onerror=()=>link.remove();
    document.head.append(link);
  }
  paintArchiveAuth();if(authUser&&!archiveReady&&archiveError)loadArchive();else{renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager()}}else window.archiveMeaning?.sync();if(changed||!restore)scrollTo({top:0,behavior:view==='archive'?'instant':'smooth'})}
function constellationLayout(nodes,edges){if(nodes.length===1)return new Map([[nodes[0].id,[50,50]]]);const states=new Map(nodes.map((node,index)=>{const angle=-Math.PI/2+index*(Math.PI*2/nodes.length),radius=nodes.length<5?28:34;return[node.id,{x:50+Math.cos(angle)*radius,y:50+Math.sin(angle)*radius,vx:0,vy:0}]}));for(let step=0;step<64;step++){const list=[...states.entries()];for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i][1],b=list[j][1],dx=a.x-b.x,dy=a.y-b.y,d2=Math.max(9,dx*dx+dy*dy),force=20/d2;a.vx+=dx*force;a.vy+=dy*force;b.vx-=dx*force;b.vy-=dy*force}for(const edge of edges){const a=states.get(edge.sourceId),b=states.get(edge.targetId);if(!a||!b)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),target=18+(1-(Number(edge.score)||0))*28,force=(d-target)*(.004+(Number(edge.score)||0)*.006);a.vx+=dx/d*force;a.vy+=dy/d*force;b.vx-=dx/d*force;b.vy-=dy/d*force}for(const state of states.values()){state.vx+=(50-state.x)*.004;state.vy+=(50-state.y)*.004;state.vx*=.78;state.vy*=.78;state.x=Math.max(10,Math.min(90,state.x+state.vx));state.y=Math.max(13,Math.min(87,state.y+state.vy))}}return new Map([...states].map(([id,state])=>[id,[state.x,state.y]]))}
function showConstellationNode(id){window.archiveMeaning?.node(id)}
function showConstellationEdge(edge){window.archiveMeaning?.edge(edge)}
// @internal Reserve space for the label and the touch target. A force layout alone
// @internal tends to pin many stars to the same corner once the graph gets dense.
function starColumns(width){return Math.max(2,Math.floor(width/99))}
function packedPositions(map,nodes){
  const cols=Math.min(starColumns(map.clientWidth),Math.ceil(Math.sqrt(nodes.length*1.3)));
  const rows=Math.ceil(nodes.length/cols),height=rows*74;
  map.style.setProperty('--field-height',height+'px');
  map.style.setProperty('--star-width',(94/cols)+'%');
  const slots=nodes.map((_,index)=>{
    const row=Math.floor(index/cols),col=index%cols,count=Math.min(cols,nodes.length-row*cols);
    const x=(col+(cols-count)/2+.5)*100/cols;
    const y=(row*74+18+(col%2?5:0))*100/height;
    return [x,y];
  });
  // @internal Keep hubs central. Filter changes do not move a star out from under a finger.
  slots.sort(([x,y],[u,v])=>Math.hypot(x-50,y-50)-Math.hypot(u-50,v-50));
  return new Map(nodes.map((node,index)=>[node.id,slots[index]]));
}
if(typeof ResizeObserver!=='undefined'){
  let previous=0;
  new ResizeObserver(([entry])=>{
    const cols=starColumns(entry.contentRect.width);
    if(entry.contentRect.width&&previous!==cols){
      previous=cols;
      if(entry.target.classList.contains('dense')&&!$('#archiveView').hidden)renderArchive();
    }
  }).observe($('#constellation'));
}
function renderArchive(){if(!archiveReady){$('#constellation').innerHTML=archiveError?`<p class="archive-empty">${archiveError==='로그인이 필요합니다.'?'로그인 후 아카이브를 사용할 수 있어요.':'아카이브를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'}</p>`:'<p class="archive-empty">아카이브를 불러오고 있어요…</p>';return}const fallbackNodes=archive.filter(id=>works[id]).map(id=>({id,...works[id],centrality:0,cluster:0})),nodes=(constellationGraph?.nodes||fallbackNodes).filter(node=>archive.includes(node.id)&&works[node.id]),items=nodes.map(node=>node.id);
  const $map=$('#constellation'),dense=nodes.length>=5;
  $map.classList.toggle('dense',dense);
  if(!items.length){
    $('#constellationStats').textContent='0개 작품 · 0개 연결';$('#constellation').innerHTML='<p class="archive-empty">아직 저장한 작품이 없습니다.<br>탐색에서 첫 작품을 성좌에 담아보세요.</p>';$('#connectionDetail').textContent='작품이 쌓이면 서로 닮은 이유를 연결해 드립니다.';$('#dnaBars').innerHTML='<p class="archive-empty">첫 작품을 저장하면 Taste DNA가 생성됩니다.</p>';return}let edges=(constellationGraph?.edges||similarityEdges.map((edge,index)=>({id:`legacy:${index}`,sourceId:edge.sourceId,targetId:edge.targetId,type:'taste',score:edge.similarity,reason:'Taste DNA가 닮은 작품입니다.',sharedTags:[]}))).filter(edge=>items.includes(edge.sourceId)&&items.includes(edge.targetId));if(graphFilter==='taste')edges=edges.filter(edge=>edge.type==='taste');if(graphFilter==='discovery')edges=edges.filter(edge=>edge.discovery||edge.type==='discovery');const positions=dense?packedPositions($map,nodes):constellationLayout(nodes,edges),positionById=new Map(items.map(id=>[id,positions.get(id)||[50,50]]));let lines=edges.map((edge,index)=>{const a=positionById.get(edge.sourceId),b=positionById.get(edge.targetId),s=Math.max(0,Math.min(1,Number(edge.score)||0)),kind=edge.discovery?'discovery':'taste';return`<line class="constellation-edge ${kind}" data-edge-index="${index}" tabindex="0" role="button" aria-label="${esc(works[edge.sourceId]?.title)} ↔ ${esc(works[edge.targetId]?.title)} 연결" x1="${a[0]}%" y1="${a[1]}%" x2="${b[0]}%" y2="${b[1]}%" stroke-opacity="${(.22+s*.72).toFixed(2)}" stroke-width="${(1+s*2.4).toFixed(2)}"/>`}).join('');const bridge=constellationGraph?.bridge;
  const stars=nodes.map(node=>{
    const p=positionById.get(node.id),w=works[node.id],type=String(w.type||w.mediaType||'OTHER').toLowerCase();
    const size=Math.min(1.45,1+Number(node.centrality||0)*.08);
    return `<button class="star-node ${esc(type)} ${node.id===bridge?'bridge':''}" style="left:${p[0]}%;top:${p[1]}%;--node-scale:${size}" data-node="${esc(node.id)}" title="${esc(w.title)}"><i></i><span>${esc(w.title)}</span></button>`;
  }).join('');
  const field=`<svg aria-label="작품 사이 연결선">${lines}</svg>`+stars;
  $map.innerHTML=dense?`<div class="star-field">${field}</div>`:field;
  $('#connectionDetail').textContent=edges.length?'작품이나 연결선을 눌러보세요.':graphFilter==='discovery'
    ?'저장한 작품 사이에 추천으로 발견한 경로가 아직 없습니다.':'작품을 눌러 감상을 확인하세요.';
  $map.onclick=event=>{
    const node=event.target.closest('[data-node]');
    if(node){
      const id=node.dataset.node;
      $map.querySelectorAll('[data-node]').forEach(b=>b.classList.toggle('picked',b===node));
      $map.querySelectorAll('line').forEach((line,i)=>line.classList.toggle('related',edges[i].sourceId===id||edges[i].targetId===id));
      showConstellationNode(id);
      return;
    }
    const edge=event.target.closest('[data-edge-index]');
    if(edge)showConstellationEdge(edges[Number(edge.dataset.edgeIndex)]);
  };
  $map.onkeydown=e=>{const line=e.target.closest('[data-edge-index]');if(line&&['Enter',' '].includes(e.key)){e.preventDefault();showConstellationEdge(edges[Number(line.dataset.edgeIndex)])}};
  const stats=constellationGraph?.stats;
  $('#constellationStats').textContent=stats?`${items.length}개 작품 · ${edges.length}개 연결 · ${stats.clusters}개 취향 군집`:`${items.length}개 작품 · 연결 분석 중`;
  const dna=tasteProfile.tags||[];$('#dnaBars').innerHTML=dna.length?dna.map(d=>`<div class="dna-row"><div class="dna-label"><span>${esc(d.tag)}</span><span>${Number(d.score)||0}</span></div><div class="dna-track"><i style="width:${Math.max(0,Math.min(100,Number(d.score)||0))}%"></i></div></div>`).join('')+`<small class="dna-engine">Taste DNA · ${edges.length}개의 현재 표시 연결 · ${stats?.discoveryConnections||0}개의 발견 연결</small>`:`<p class="archive-empty">${esc(tasteProfile.statement||'저장한 작품을 분석하고 있어요.')}</p>`}

function tasteReportData(){const nodes=(constellationGraph?.nodes||archive.map(id=>works[id]).filter(Boolean)),edges=constellationGraph?.edges||[],media=new Map;for(const work of nodes){const type=String(work.mediaType||work.type||'OTHER').toUpperCase();media.set(type,(media.get(type)||0)+1)}const mediaItems=[...media.entries()].sort((a,b)=>b[1]-a[1]),topTags=(tasteProfile.tags||[]).slice(0,5),bridge=works[constellationGraph?.bridge]||nodes[0],strongest=[...edges].sort((a,b)=>Number(b.score)-Number(a.score))[0],from=strongest&&works[strongest.sourceId],to=strongest&&works[strongest.targetId],statement=tasteProfile.statement||'작품을 더 저장하면 취향을 설명하는 문장이 만들어집니다.',text=[`나의 취향 성좌 · ${nodes.length}개 작품`,statement,topTags.length?`핵심 취향: ${topTags.map(item=>`#${item.tag}`).join(' ')}`:'',bridge?`핵심 다리 작품: ${bridge.title}`:'',from&&to?`계산상 가까운 연결: ${from.title} ↔ ${to.title} (${Math.round(Number(strongest.score)*100)}%)`:'','취향 성좌에서 만들었습니다.'].filter(Boolean).join('\n');return{nodes,edges,mediaItems,topTags,bridge,strongest,from,to,statement,text}}
function renderTasteReport(){const box=$('#tasteReportBody');if(!box)return;const report=tasteReportData();$('#shareTasteReport').disabled=!report.nodes.length;if(!report.nodes.length){box.innerHTML='<p class="report-empty">작품을 저장하면 취향 리포트가 만들어집니다.</p>';return}const maxMedia=Math.max(1,...report.mediaItems.map(([,count])=>count)),connection=report.from&&report.to?`<div class="report-block report-connection"><span>계산상 가까운 연결</span><strong>${esc(report.from.title)} <i>↔</i> ${esc(report.to.title)}</strong><small>${Math.round(Number(report.strongest.score)*100)}% · 유사도 계산 · 실제 연결 근거와 별도</small></div>`:`<div class="report-block report-connection"><span>계산상 가까운 연결</span><strong>두 번째 작품을 기다리고 있어요</strong><small>작품이 둘 이상이면 연결의 강도를 분석합니다.</small></div>`;box.innerHTML=`<blockquote>${esc(report.statement)}</blockquote><div class="report-grid"><div class="report-block"><span>매체 구성</span><div class="media-mix">${report.mediaItems.map(([type,count])=>`<div><b>${esc(type)}</b><i><em style="width:${count/maxMedia*100}%"></em></i><small>${count}</small></div>`).join('')}</div></div><div class="report-block"><span>핵심 취향</span><div class="report-tags">${report.topTags.map(item=>`<b>#${esc(item.tag)} <small>${Math.round(Number(item.score)||0)}</small></b>`).join('')||'<small>분석 중</small>'}</div></div><div class="report-block"><span>핵심 다리 작품</span><strong>${esc(report.bridge?.title||'분석 중')}</strong><small>${report.bridge?`${Math.round(Number(report.bridge.centrality||0)*100)} 중심도 · ${report.edges.filter(edge=>edge.sourceId===report.bridge.id||edge.targetId===report.bridge.id).length}개 연결`:''}</small></div>${connection}</div>`}
async function shareTasteReport(){const report=tasteReportData();if(!report.nodes.length)return;try{if(navigator.share){await navigator.share({title:'나의 취향 성좌',text:report.text,url:location.origin});return}await navigator.clipboard.writeText(`${report.text}\n${location.origin}`);toast('개인 감상을 제외한 취향 요약을 복사했어요.')}catch(error){if(error.name!=='AbortError')toast('취향 요약을 공유하지 못했습니다.')}}
async function archiveTool(action,file){
  const owner=authUser;
  try{
    const tools=await import('/archive-portability.js?v=1');
    if(owner===authUser)await tools[action](file);
  }catch{toast('백업 도구를 불러오지 못했습니다. 다시 시도해 주세요.')}
}
function archiveBridgeScore(workOrId){const work=typeof workOrId==='object'&&workOrId?workOrId:works[workOrId];return work?bridgeProfile(work).score:0}
function renderArchiveManager(){const box=$('#archiveLibrary');if(!box)return;const query=titleKey(archiveQuery),items=archive.map(id=>works[id]).filter(Boolean).filter(work=>archiveType==='all'||String(work.mediaType||work.type).toUpperCase()===archiveType).filter(work=>archiveState==='all'||(work.archiveState||'completed')===archiveState).filter(work=>!query||titleKey([work.title,work.creator,...(work.analysis?.tags||[]).map(item=>item.tag)].join(' ')).includes(query));items.sort((a,b)=>archiveSort==='rating'?(Number(b.rating)||0)-(Number(a.rating)||0):archiveSort==='bridge'?archiveBridgeScore(b)-archiveBridgeScore(a):archiveSort==='title'?String(a.title).localeCompare(String(b.title),'ko'):archiveSort==='saved'?String(b.savedAt||'').localeCompare(String(a.savedAt||'')):String(b.updatedAt||b.savedAt||'').localeCompare(String(a.updatedAt||a.savedAt||'')));$('#archiveResultCount').textContent=`${items.length}개 작품`;if(!items.length){box.innerHTML='<p class="library-empty">조건에 맞는 저장 작품이 없습니다.</p>';return}box.innerHTML=items.map(work=>{const poster=safeUrl(work.posterUrl),planned=(work.archiveState||'completed')==='planned',state=planned?'보고 싶음':'감상 완료',rating=planned?'미평가':`${'★'.repeat(Number(work.rating)||0)}${'☆'.repeat(5-(Number(work.rating)||0))}`,tags=(work.analysis?.tags||[]).slice(0,3).map(item=>`<span>#${esc(item.tag)}</span>`).join('');return`<article class="library-item"><button class="library-open" data-library-open="${esc(work.id)}">${poster?`<img src="${esc(poster)}" alt="${esc(work.title)} 표지" loading="lazy"/>`:'<span class="library-placeholder">✦</span>'}<span class="library-copy"><small>${esc(work.mediaType||work.type||'OTHER')} · ${esc(work.year||'연도 미상')}</small><strong>${esc(work.title)}</strong><em>${esc(work.creator||'작자 미상')}</em><span class="library-tags">${tags}</span></span></button><div class="library-meta"><span class="archive-state ${planned?'planned':''}">${state}</span><strong>${rating}</strong><small>Bridge ${archiveBridgeScore(work)}</small></div><div class="library-actions"><button data-library-edit="${esc(work.id)}">수정</button><button class="danger" data-library-delete="${esc(work.id)}">삭제</button></div></article>`}).join('')}
let archiveMetadataRepairJob=null;
async function repairArchiveMetadata(){if(archiveMetadataRepairJob)return archiveMetadataRepairJob;const pending=archive.filter(id=>{const work=works[id];return work&&!work.year&&!work._metadataResolved&&!work._metadataResolving});if(!pending.length)return;archiveMetadataRepairJob=(async()=>{let cursor=0;async function worker(){while(cursor<pending.length){const id=pending[cursor++],work=works[id];if(!work)continue;work._metadataResolving=true;try{const matched=await searchMetadata(work);works[id]=matched?{...work,...matched,id,title:work.title||matched.title,creator:work.creator&&work.creator!=='작자 미상'?work.creator:matched.creator,_metadataResolved:true,_metadataResolving:false}:{...work,_metadataResolved:true,_metadataResolving:false}}catch{works[id]={...work,_metadataResolved:true,_metadataResolving:false}}}}await Promise.all(Array.from({length:Math.min(3,pending.length)},worker));renderArchiveManagerBase();$$('#archiveLibrary small').forEach(element=>{element.textContent=element.textContent.replace('연도 미상','연도 확인 필요')});if(current&&pending.includes(current))renderWork()})().finally(()=>{archiveMetadataRepairJob=null});return archiveMetadataRepairJob}
const renderArchiveManagerBase=renderArchiveManager;
renderArchiveManager=function(){renderArchiveManagerBase();$$('#archiveLibrary small').forEach(element=>{element.textContent=element.textContent.replace('연도 미상','연도 확인 중')});repairArchiveMetadata()};
function openArchiveEditor(id){const work=works[id];if(!work)return;$('#editArchiveId').value=id;$('#editArchiveTitle').textContent=`${work.title} 수정`;$('#editArchiveState').value=work.archiveState||'completed';$('#editArchiveRating').value=String(work.rating||5);$('#editArchiveComment').value=work.myComment||'';$('#editArchiveDialog').showModal()}
async function updateArchiveItem(){const owner=authUser,id=$('#editArchiveId').value,button=$('#updateArchiveBtn');button.disabled=true;button.textContent='Taste DNA 다시 계산 중…';try{const r=await fetch(`/api/archive/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({rating:Number($('#editArchiveRating').value),myComment:$('#editArchiveComment').value,archiveState:$('#editArchiveState').value})}),data=await r.json();if(owner!==authUser)return;if(!r.ok)throw new Error(data.error||'update');mergeArchiveWork(data.work);invalidateRecommendations();await Promise.all([loadTasteProfile(),loadConstellationGraph()]);if(owner!==authUser)return;$('#editArchiveDialog').close();renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager();if(current===id)renderWork();toast('아카이브와 Taste DNA를 수정했어요.')}catch(error){if(owner===authUser)toast(error.message||'수정하지 못했습니다.')}finally{button.disabled=false;button.textContent='수정 내용 저장'}}
let undoTimer;
function dismissUndo(){
  clearTimeout(undoTimer);
  pendingArchiveRestore=null;
  $('#archiveUndo')?.remove();
}
function offerUndo(work){
  dismissUndo();
  pendingArchiveRestore=work;
  const box=document.createElement('div');
  box.id='archiveUndo';
  box.className='toast show';
  box.setAttribute('role','status');
  box.style.cssText='pointer-events:auto;bottom:calc(24px + env(safe-area-inset-bottom));width:max-content;max-width:94vw';
  box.innerHTML='삭제했어요. <button id="undoArchiveDelete" data-undo-archive-delete>실행 취소</button> <button aria-label="복원 안내 닫기">닫기</button>';
  box.lastElementChild.onclick=dismissUndo;
  for(const button of box.querySelectorAll('button'))button.style.cssText='min-height:44px;padding:0 10px;color:inherit;font-weight:700;text-decoration:underline';
  document.body.append(box);
  undoTimer=setTimeout(dismissUndo,30000);
}
async function deleteArchiveItem(id){if(archiveRestoreInFlight)return;const owner=authUser,work=works[id]&&{...works[id]};if(!work||!confirm(`“${work.title}”을 내 성좌에서 삭제할까요?`))return;try{const r=await fetch(`/api/archive/${encodeURIComponent(id)}`,{method:'DELETE'}),data=await r.json();if(owner!==authUser)return;if(!r.ok)throw new Error(data.error||'delete');for(const key of privateArchiveFields)delete works[id][key];archive=archive.filter(item=>item!==id);invalidateRecommendations();$('#archiveCount').textContent=archive.length;await Promise.all([loadTasteProfile(),loadConstellationGraph()]);if(owner!==authUser)return;renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager();if(current===id)renderWork();offerUndo(work)}catch(error){if(owner===authUser)toast(error.message||'삭제하지 못했습니다.')}}
async function restoreArchiveItem(work){if(!work||!authUser||archiveRestoreInFlight)return;const owner=authUser;archiveRestoreInFlight=true;clearTimeout(undoTimer);const button=$('[data-undo-archive-delete]');if(button){button.disabled=true;button.textContent='복원 중…'}try{const r=await fetch('/api/archive',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work,rating:work.rating||5,myComment:work.myComment||'',archiveState:work.archiveState||'completed'})}),data=await r.json();if(owner!==authUser)return;if(!r.ok)throw new Error(data.error||'restore');works[work.id]={...work,...data.work};archive=[work.id,...archive.filter(id=>id!==work.id)];invalidateRecommendations();if(pendingArchiveRestore===work)dismissUndo();$('#archiveCount').textContent=archive.length;await Promise.all([loadTasteProfile(),loadConstellationGraph()]);if(owner!==authUser)return;renderArchive();paintBridgeWork();renderTasteReport();renderArchiveManager();if(current===work.id)renderWork();toast('작품을 다시 성좌에 복원했어요.')}catch(error){if(owner===authUser&&pendingArchiveRestore===work){offerUndo(work);$('#archiveUndo').firstChild.textContent='복원 실패. 다시 시도하세요. '}}finally{archiveRestoreInFlight=false}}
async function deleteAllAccountData(){if(!confirm('저장한 작품, 감상, Taste DNA, 추천 반응과 성좌 연결을 모두 삭제합니다. 이 작업은 되돌릴 수 없습니다. 계속할까요?'))return;const phrase=prompt('최종 확인을 위해 DELETE를 입력해 주세요.');if(phrase!=='DELETE'){if(phrase!==null)toast('확인 문구가 일치하지 않아 삭제하지 않았습니다.');return}const button=$('#deleteAccountData');button.disabled=true;button.textContent='삭제하는 중…';try{const response=await fetch('/api/account-data',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({confirmation:phrase})}),data=await response.json();if(!response.ok)throw new Error(data.error||'delete');archive=[];archiveReady=true;invalidateRecommendations();archiveError='';tasteProfile={tags:[],statement:''};similarityEdges=[];connectionGraph=[];constellationGraph={nodes:[],edges:[],bridge:null,associations:[],archiveKey:''};window.archiveMeaning?.sync();$('#archiveCount').textContent='0';renderArchive();paintPreferenceSignals();paintBridgeWork();renderTasteReport();renderArchiveManager();toast('개인 취향 데이터를 모두 삭제했습니다.')}catch(error){toast(error.message||'데이터를 삭제하지 못했습니다.')}finally{button.disabled=false;button.textContent='내 취향 데이터 모두 삭제'}}
