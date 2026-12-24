let navigationTurn=0;
function localReference(item){
  item=publicReference(item);
  const key=[item.title,item.originalTitle].filter(Boolean).map(referenceKey).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0];
  const edition=['MANGA','BOOK'].includes(item.mediaType)?'series':item.year;
  return {...item,id:item.id||['catalog',item.mediaType.toLowerCase(),key,edition].join(':'),source:item.source||'검수 카탈로그'};
}
// @internal A title lookup can miss an edition.
// @internal Keep only public work metadata in this history entry, never archive notes or account data.
function navigationSnapshot(work){
  const fields=['id','externalId','canonicalKey','title','originalTitle','mediaType','type',
    'year','creator','editionLabel','source','posterUrl','description','editorialIntro','tags','recognition'];
  const snapshot=Object.fromEntries(fields.filter(key=>Object.hasOwn(work,key)).map(key=>[key,work[key]]));
  return JSON.stringify(snapshot).length<=32768?snapshot:null;
}
function saveWorkLocation(replace){
  const work=works[current],url=new URL(location.href);
  if(url.searchParams.has('auth'))return;
  const params=new URLSearchParams({work:current,title:work.title,media:cardMedia(work)});
  if(work.year)params.set('year',work.year);
  if(mode!=='deep')params.set('mode',mode);
  // @internal Preserve the explicitly requested public preview across every SPA work URL.
  // @internal Do not persist it in shared storage or silently enable it for stable visitors.
  modePreview&&params.set('modePreview','130');
  const same=url.searchParams.get('work')===current;
  url.search=params;
  const state={recent:recentTitles,origin:arrival,work:navigationSnapshot(work)};
  history[replace||same?'replaceState':'pushState'](state,'',url);
  document.title=work.title+' · 취향 성좌';
}
async function restoreWorkLocation(){
  setSearchOpen(false);
  $('#searchInput').value='';
  const turn=++navigationTurn;
  const params=new URLSearchParams(location.search),requestedId=params.get('work')||'evangelion';
  const title=params.get('title'),media=params.get('media'),year=params.get('year');
  const mode=Array.from(document.querySelectorAll('#modeTabs button')).find(b=>b.dataset.mode===params.get('mode'))?.dataset.mode||'deep';
  const state=history.state||{};
  if(!document.querySelector('#archiveView').hidden)showView('discover');
  const matches=w=>(!media||cardMedia(w)===media)&&(!year||Number(w.year)===Number(year))&&
    (!title||[w.title,w.originalTitle,...(w.aliases||[])].some(name=>name&&referenceKey(name)===referenceKey(title)));
  // @internal A link may select an existing entry; only validated records supply a registration key.
  let workId=Object.keys(works).find(key=>key===requestedId);
  if(!workId&&requestedId.length<=500&&(!title||title.length<=500)){
    const saved=state.work;
    if(saved?.id===requestedId&&saved.title===title&&cardMedia(saved)===media&&String(saved.year||'')===(year||'')){
      works[saved.id]=saved;
      return selectWork(saved.id,{restore:{mode,recent:state.recent},origin:state.origin});
    }
    // @internal Fresh links lack history.state. Resolve only an exact ID or a documented provider alias.
    // @internal Never silently replace a missing ID with another work from the same title and year.
    const byIdentity=references=>references.filter(w=>w.posterUrl&&w.catalogStatus!=='quarantined'&&matches(w)).map(localReference)
      .filter(w=>w.id===requestedId||w.providerId===requestedId||(year&&title&&media&&w.legacyId===requestedId));
    let exact=byIdentity(instantReferences);
    if(!exact.length)exact=byIdentity(await instantJob);
    // @internal A previously shared work may have a cover, but still lack a verified credit or review.
    if(!exact.length)exact=byIdentity(await loadWorkReferences());
    if(turn!==navigationTurn)return;
    let match=null;
    if(exact.length===1){
      const record=exact[0];
      match=record.id===requestedId?record:{...record,id:record.providerId};
    }
    if(!match&&title&&media){
      try{
        const response=await fetch('/api/search?q='+encodeURIComponent(title));
        const items=response.ok?(await response.json()).items||[]:[];
        match=items.find(w=>w.id===requestedId&&matches(w));
      }catch{}
    }
    if(turn!==navigationTurn)return;
    if(match){
      workId=match.id;
      works[match.id]=match;
    }
  }
  if(turn!==navigationTurn)return;
  if(!workId||(params.has('work')&&!matches(works[workId]))){
    toast('해당 작품을 찾지 못했습니다. 제목을 다시 검색해 주세요.');
    renderWork();return;
  }
  if(!params.has('work')){
    const home=location.href;
    await selectWork('evangelion',{scrollToDetails:false,restore:{mode:'deep'}});
    if(current==='evangelion'){history.replaceState(null,'',home);document.title='취향 성좌';scrollTo(0,0)}
    return;
  }
  await selectWork(workId,{restore:{mode,recent:state.recent},origin:state.origin});
}
window.addEventListener('popstate',restoreWorkLocation);
