let navigationTurn=0;
function localReference(item){
  const key=[item.title,item.originalTitle].filter(Boolean).map(referenceKey).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0];
  const edition=['MANGA','BOOK'].includes(item.mediaType)?'series':item.year;
  return {...item,id:item.id||['catalog',item.mediaType.toLowerCase(),key,edition].join(':'),source:item.source||'검수 카탈로그'};
}
// A title lookup may return a different edition or a synthetic catalogue ID.
// Keep only public work metadata in this history entry, never archive notes or account data.
function navigationSnapshot(work){
  const fields=['id','externalId','canonicalKey','title','originalTitle','mediaType','type',
    'year','creator','source','posterUrl','description','editorialIntro','tags','recognition'];
  const snapshot=Object.fromEntries(fields.filter(key=>Object.hasOwn(work,key)).map(key=>[key,work[key]]));
  return JSON.stringify(snapshot).length<=32768?snapshot:null;
}
function saveWorkLocation(replace){
  const work=works[current],url=new URL(location.href);
  if(url.searchParams.has('auth'))return;
  const params=new URLSearchParams({work:current,title:work.title,media:cardMedia(work)});
  if(work.year)params.set('year',work.year);
  if(mode!=='deep')params.set('mode',mode);
  const same=url.searchParams.get('work')===current;
  url.search=params;
  const state={recent:recentTitles,origin:arrival,work:navigationSnapshot(work)};
  history[replace||same?'replaceState':'pushState'](state,'',url);
  document.title=work.title+' · 취향 성좌';
}
async function restoreWorkLocation(){
  const turn=++navigationTurn;
  const params=new URLSearchParams(location.search),id=params.get('work')||'evangelion';
  const title=params.get('title'),media=params.get('media'),year=params.get('year');
  const mode=Array.from(document.querySelectorAll('#modeTabs button')).find(b=>b.dataset.mode===params.get('mode'))?.dataset.mode||'deep';
  const state=history.state||{};
  if(!document.querySelector('#archiveView').hidden)showView('discover');
  if(!Object.hasOwn(works,id)&&title&&title.length<=500){
    const saved=state.work;
    if(saved?.id===id&&saved.title===title&&cardMedia(saved)===media&&String(saved.year||'')===(year||'')){
      works[id]=saved;
      return selectWork(id,{restore:{mode,recent:state.recent},origin:state.origin});
    }
    const matches=w=>w.mediaType===media&&referenceKey(w.title)===referenceKey(title)&&(!year||Number(w.year)===Number(year));
    const refs=(await loadWorkReferences()).filter(w=>matches(w)&&w.posterUrl).map(localReference);
    let match=refs.find(w=>w.id===id);
    if(!match){
      try{
        const response=await fetch('/api/search?q='+encodeURIComponent(title));
        const items=(await response.json()).items||[];
        match=items.find(w=>w.id===id&&matches(w));
      }catch{}
    }
    if(turn!==navigationTurn)return;
    if(match)works[match.id]=match;
    else if(refs.length===1&&year){
      const ref=refs[0];works[ref.id]=ref;
      return selectWork(ref.id,{restore:{mode,recent:state.recent},origin:state.origin});
    }
  }
  if(turn!==navigationTurn)return;
  if(!Object.hasOwn(works,id)){
    toast('해당 작품을 찾지 못했습니다. 제목을 다시 검색해 주세요.');
    renderWork();return;
  }
  if(!params.has('work')){
    const home=location.href;
    await selectWork('evangelion',{scrollToDetails:false,restore:{mode:'deep'}});
    if(current==='evangelion'){history.replaceState(null,'',home);document.title='취향 성좌';scrollTo(0,0)}
    return;
  }
  await selectWork(id,{restore:{mode,recent:state.recent},origin:state.origin});
}
window.addEventListener('popstate',restoreWorkLocation);
