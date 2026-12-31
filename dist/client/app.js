let instantReferences = [{"title":"Her","mediaType":"FILM","year":2013,"creator":"스파이크 존즈","posterUrl":"https://image.tmdb.org/t/p/original/tK1ybNdv4A3zuJkpvVKrslvAhEN.jpg","aliases":["그녀"],"editorialIntro":"남의 사랑을 대필하던 남자가 목소리 하나에 자기 연애의 빈칸을 내주는 작품."},{"title":"컨택트","mediaType":"FILM","year":2016,"creator":"드니 빌뇌브","posterUrl":"https://image.tmdb.org/t/p/original/yHEMUTIYZFHN3jjkKmTFrvhj64a.jpg","aliases":["Arrival"],"editorialIntro":"말이 통하지 않는 외계인 앞에서 인류의 첫 무기가 질문이 되는 작품."},{"title":"기생충","mediaType":"FILM","year":2019,"creator":"봉준호","posterUrl":"https://image.tmdb.org/t/p/original/jjHccoFjbqlfr4VGLVLT7yek0Xn.jpg","aliases":["Parasite"],"editorialIntro":"한 집의 잔디를 적신 비가 다른 집의 안방을 삼키는 작품."},{"title":"신세기 에반게리온","mediaType":"ANIME","year":1995,"creator":"안노 히데아키","posterUrl":"https://image.tmdb.org/t/p/original/k3NQ7gVfnNPWbdCgg0x0Tv8CNNN.jpg","aliases":["에반게리온","Neon Genesis Evangelion","新世紀エヴァンゲリオン"],"editorialIntro":"고슴도치의 딜레마를 세계의 종말까지 밀어붙인 작품."}];
const AUTH_STORAGE_KEY='taste-constellation.supabase-session.v1';
const nativeFetch=window.fetch.bind(window);
let authConfig=null,authSession=null,authUser=null,authReadyPromise=null,authResolved=false;
let canReviewMetadata=false, googleReturn=null, refreshJob=null, accountEpoch=0;

function readStoredAuth(){try{return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)||'null')}catch{return null}}
function writeStoredAuth(session){authSession=session?.access_token?session:null;if(authSession)localStorage.setItem(AUTH_STORAGE_KEY,JSON.stringify(authSession));else localStorage.removeItem(AUTH_STORAGE_KEY)}
async function startGoogleSignIn(button){
  const work={...works[current],id:current,fromWorkId:arrival?.fromWorkId,fromMediaType:arrival?.sourceMediaType,mode:arrival?.mode};
  try{
    const {handleGoogleSignIn}=await import('/google-oauth.js?v=3');
    await handleGoogleSignIn(button,loadAuthConfig,work);
  }catch{button.nextElementSibling.textContent='Google 로그인을 불러오지 못했어요. 다시 시도해 주세요.'}
}
async function exchangeGoogleCallback(){
  if(new URLSearchParams(location.search).get('auth')!=='google')return;
  const {exchangeGoogleCallback} = await import('/google-oauth.js?v=3');
  const {session,returnContext}=await exchangeGoogleCallback(loadAuthConfig);
  writeStoredAuth({...session,family:crypto.randomUUID()});
  googleReturn=returnContext;
}
async function loadAuthConfig(){if(authConfig)return authConfig;const response=await nativeFetch('/api/auth-config',{headers:{accept:'application/json'}});if(!response.ok)throw new Error('로그인 설정을 불러오지 못했습니다.');authConfig=await response.json();return authConfig}
function sameAuthFamily(a,b){return Boolean(a?.family&&a.family===b?.family)}
function syncStoredAuth(){
  const stored=readStoredAuth();
  if(stored?.access_token===authSession?.access_token)return;
  if(sameAuthFamily(stored,authSession)){authSession=stored;return;}
  clearLocalAccount();
  history.replaceState(null,'');
  location.reload();
}
window.addEventListener('storage',event=>{
  if(event.storageArea===localStorage&&(event.key===AUTH_STORAGE_KEY||event.key===null))syncStoredAuth();
});
window.addEventListener('pageshow',event=>{if(event.persisted)syncStoredAuth()});
async function refreshAuthSession(){
  const prior=authSession;
  if(!prior?.refresh_token)return null;
  if(refreshJob?.session===prior)return refreshJob.promise;
  const promise=(async()=>{
    const config=await loadAuthConfig();
    if(authSession!==prior)return sameAuthFamily(authSession,prior)?authSession:null;
    const response=await nativeFetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:config.publishableKey,'content-type':'application/json'},body:JSON.stringify({refresh_token:prior.refresh_token})});
    const data=response.ok?await response.json():null;
    if(authSession!==prior)return sameAuthFamily(authSession,prior)?authSession:null;
    if(readStoredAuth()?.access_token!==prior.access_token){
      syncStoredAuth();
      return sameAuthFamily(authSession,prior)?authSession:null;
    }
    if(!data?.access_token){
      writeStoredAuth(null);
      if(authUser){clearLocalAccount();renderWork();}
      return null;
    }
    const {access_token,refresh_token,expires_at,expires_in}=data;
    writeStoredAuth({access_token,refresh_token,expires_at:expires_at||Math.floor(Date.now()/1000)+(Number(expires_in)||3600),family:prior.family||crypto.randomUUID()});
    return authSession;
  })().finally(()=>{if(refreshJob?.session===prior)refreshJob=null});
  refreshJob={session:prior,promise};
  return promise;
}
async function validAccessToken(){if(!authSession)return null;if(Number(authSession.expires_at||0)>Math.floor(Date.now()/1000)+30)return authSession.access_token;return(await refreshAuthSession())?.access_token||null}
async function authenticatedFetch(input,init={}){const url=typeof input==='string'?new URL(input,location.origin):new URL(input.url,location.origin);if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return nativeFetch(input,init);const epoch=accountEpoch,token=await validAccessToken();if(epoch!==accountEpoch)throw new DOMException('Account changed','AbortError');const headers=new Headers(init.headers||(typeof input!=='string'?input.headers:undefined));if(checkTraffic)headers.set('x-taste-check','1');if(token)headers.set('authorization',`Bearer ${token}`);return nativeFetch(input,{...init,headers})}
const checkTraffic=(()=>{
  const flag=new URLSearchParams(location.search).get('check');
  try{
    if(flag==='1')sessionStorage.setItem('taste-check','1');
    if(flag==='0')sessionStorage.removeItem('taste-check');
    return navigator.webdriver||sessionStorage.getItem('taste-check')==='1';
  }catch{return navigator.webdriver||flag==='1'}
})();
window.fetch=authenticatedFetch;

function renderAuthState(){const button=document.querySelector('#authButton'),label=document.querySelector('#authLabel');if(!button)return;button.hidden=false;button.dataset.signedIn=authUser?'true':'false';label.textContent=authUser?.email||'로그인';button.title=authUser?`${authUser.email} · 로그아웃`:'로그인'}
function renderMetadataAccess(){
  document.querySelector('#metadataReviewBtn').hidden = !authUser || !canReviewMetadata;
}
async function loadAuthUser(){
  const epoch=accountEpoch,token=await validAccessToken();
  const response=token?await authenticatedFetch('/api/auth-session'):null;
  const session=response?.ok?await response.json():null;
  if(epoch!==accountEpoch)return null;
  if(response?.status===401)writeStoredAuth(null);
  authUser=session?.user||null;
  canReviewMetadata=session?.canReview===true;
  renderAuthState();
  renderMetadataAccess();
  return authUser;
}
async function initializeAuth(){if(authReadyPromise)return authReadyPromise;authReadyPromise=(async()=>{authSession=readStoredAuth();await exchangeGoogleCallback().catch(error=>toast(error.message));await loadAuthUser();return authUser})().catch(error=>{console.error('Auth initialization failed',error);renderAuthState();return null});return authReadyPromise}
function clearLocalAccount(){
  ++accountEpoch;
  authSession=null;authUser=null;canReviewMetadata=false;googleReturn=null;
  clearArchiveSession();
  renderAuthState();renderMetadataAccess();paintArchiveAuth();
}
async function signOut(){
  const token=authSession?.access_token;
  writeStoredAuth(null);
  clearLocalAccount();
  renderWork();
  if(token)try{
    const config=await loadAuthConfig();
    await nativeFetch(`${config.supabaseUrl}/auth/v1/logout`,{method:'POST',keepalive:true,headers:{apikey:config.publishableKey,authorization:`Bearer ${token}`}});
  }catch{}
}
function openAuthDialog(){
  if(authUser){if(confirm(`${authUser.email} 계정에서 로그아웃할까요?`))signOut().then(()=>toast('로그아웃했습니다.'));return}
  if(!$('#authGoogle').disabled)$('#authMessage').textContent='';
  $('#authDialog').showModal();
}
function isGenericEditorial(text) {
  return /^(사람에게 다가갈수록 가시|위로 올라가고 싶은 욕망을|몸이 없는 관계 앞에서|잃어버린 것을 붙잡으려는|어른이 된다는 일을 가족|몸과 이름을 모두 바꿀|한 사람의 고독을 세계가|정의를 지키려는 선택이|기억이 만든 현실을|사랑이 끝난 뒤에도 관계|끝을 피할 수 없는 존재|진보라는 이름이 자연과)|(?:모습을 드러내는 순간까지 따라가는|한 장면 안에서 충돌시키는|앞에서 마지막 선택을 기다리는) 작품\.$/u.test(text);
}

function referenceKey(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function cardTitleKey(refs){
  const names=new Map();
  for(const w of refs)for(const a of [w.title,...w.aliases||[]]){
    const k=referenceKey(a),t=referenceKey(w.cardFamily||w.title);
    if(k)names.set(k,names.has(k)&&names.get(k)!==t?k:t);
  }
  return s=>{const k=referenceKey(s);return names.get(k)||k};
}

function archiveTitleIndex(rows,key){
  const index=new Map();
  const labels=w=>[key(w.title),key(w.originalTitle||w.original_title)].filter(Boolean);
  function add(row){
    if(!row)return;
    for(const label of labels(row)){
      if(!index.has(label))index.set(label,[]);
      index.get(label).push(row);
    }
  }
  rows.forEach(add);
  const has=work=>labels(work).some(label=>index.get(label)?.some(saved=>{
    const media=saved.mediaType||saved.media_type||saved.type;
    if(media&&media!=='OTHER'&&media!==(work.mediaType||work.type))return false;
    if(media==='BOOK'||media==='MANGA'){
      return missingCreator(saved.creator)||missingCreator(work.creator)||referenceKey(saved.creator)===referenceKey(work.creator);
    }
    const year=Number(saved.year||saved.release_year);
    return !year||!work.year||year===Number(work.year);
  }));
  return {add,has};
}

function missingCreator(value) {
  return /^(?:작자미상|미상|정보없음|제작진정보없음|영화|tv시리즈|일본애니메이션|애니메이션|도서|위키백과작품정보|wikipedia작품정보|wikidata작품정보)?$/u.test(referenceKey(value));
}

function publicReference(work) {
  return work.providerOnly ? {...work,legacyId:work.id,id:work.providerId} : work;
}

function verifiedCover(item,work){
  if(!work.posterUrl&&item.id==='tmdb:movie:814681'&&Number(work.year)===2021)
    return 'https://jimff.org/db/9904_db/FILM_PHOTO//mm_348319e202464c.jpg';
  if(item.id==='tmdb:tv:84196'&&Number(work.year)===1997)
    return 'https://image.tmdb.org/t/p/original/rTel6bl56y8aJ48Hg7V4nihn2fA.jpg';
  if(item.id==='googlebooks:rpXAjwEACAAJ'&&work.id===item.id)
    return 'https://m.media-amazon.com/images/P/3770493826.01.L.jpg';
  if(item.id==='wikidata:Q13511909'&&Number(work.year)===2013)
    return 'https://d1admssb6xldlj.cloudfront.net/images/series/kv/arise_1_new.jpg';
  if((!item.id||item.id.startsWith('catalog:'))&&item.title==='눈길'&&item.mediaType==='BOOK'&&item.year===1977&&
     Number(work.year)===1977&&work.creator==='이청준'&&!work.posterUrl&&!/^(googlebooks|openlibrary):/.test(work.id||''))
    return 'https://image.yes24.com/goods/8153479/XL';
  return '';
}
function withWorkReference(work, references) {
  const media = work.mediaType || work.type;
  const titles = [work.title, work.originalTitle].map(referenceKey).filter(Boolean);
  const year = Number(work.year);
  const creator = referenceKey(work.creator);
  const matched = references.filter(item => item.catalogStatus!=='quarantined' && (!item.directOnly||item.id===work.id) &&
    (item.mediaType === media || (media === 'OTHER' && item.mediaType === 'GAME')) &&
    (year === item.year || ((!year || media==='BOOK' || media==='MANGA') && !missingCreator(creator) && creator === referenceKey(item.creator))) &&
    (!['BOOK','MANGA'].includes(media) || missingCreator(creator) || missingCreator(item.creator) ||
      creator === referenceKey(item.creator) || (work.id && (item.id===work.id || item.providerId===work.id))) &&
    [item.title, ...(item.aliases || [])].some(title => titles.includes(referenceKey(title))));
  const item = matched.find(ref => work.id && (ref.id===work.id || ref.providerId===work.id)) ||
    (matched.length===1 && matched[0]);
  if (!item) return work;
  if(missingCreator(creator)&&!missingCreator(item.creator))work={...work,creator:item.creator};
  if(item.editorialIntro&&(item.edited||!work.editorialIntro||isGenericEditorial(work.editorialIntro))){
    work={...work,editorialIntro:item.editorialIntro,...(item.edited?{quote:null}:{})};
  }
  const supplement=!item.posterUrl&&verifiedCover(item,work);
  if(supplement)return {...work,posterUrl:supplement,reviewedPosterUrl:supplement};
  if(!item.posterUrl || (item.searchOnly && item.id && (media==='BOOK'||media==='MANGA') &&
    work.id && ![item.id,item.providerId].includes(work.id)))return work;
  return {
    ...work,
    mediaType: item.mediaType,
    type: item.mediaType,
    year: work.year || item.year,
    posterUrl: item.posterUrl || work.posterUrl,
    reviewedPosterUrl: item.posterUrl,
    canonicalKey: work.canonicalKey || item.canonicalKey,
    description: work.description || item.description,
    editorialIntro: work.editorialIntro || item.editorialIntro,
    tags: work.tags?.length ? work.tags : item.tags,
    recognition: item.recognition,
    referenceCountries: item.countries,
    evidenceUrl: item.evidenceUrl,
    referenceId: publicReference(item).id,
    referenceSource: item.source
  };
}

function hasWorkRecognition(work) {
  return Boolean(work.recognition?.length || work.wikidata?.awards?.some(award =>
    award.canonical || award.tier === 'top' || work.wikidata.catalogVersion === 2));
}

const searchMediaLabels = {영화:'FILM', 소설:'BOOK', 책:'BOOK', 애니:'ANIME', 애니메이션:'ANIME', 만화:'MANGA'};
const seasonSuffix = /(?:시즌\s*(\d+)|(\d+)\s*기|season\s*(\d+)|第\s*(\d+)\s*期)$/iu;
function reviewedTitleKey(title) {
  return referenceKey(String(title || '').trim().replace(seasonSuffix, (_, ko, term, en, ja) => '시즌' + (ko || term || en || ja)));
}

function reviewedQuery(query, exactCatalogTitles) {
  const qualifier = !exactCatalogTitles.has(referenceKey(query)) &&
    query.match(/(?:\s+|\s*\()(영화|소설|책|애니메이션|애니|만화)\)?$/u);
  const q = qualifier ? query.slice(0, qualifier.index).trim() : query;
  const mediaType = qualifier ? searchMediaLabels[qualifier[1]] : null;
  const key = reviewedTitleKey(q);
  return {q, mediaType, key};
}
const works={
 __proto__:null,
 evangelion:{externalId:'30',title:'신세기 에반게리온',creator:'안노 히데아키',type:'ANIME',year:'1995',award:'🏆 Seiun',quote:'“고슴도치의 딜레마를 세계의 종말까지 밀어붙인 작품.”',tags:['고독','자아정체성','부모와 자식','종말'],score:94,posterUrl:'https://image.tmdb.org/t/p/w500/k3NQ7gVfnNPWbdCgg0x0Tv8CNNN.jpg',artwork:{source:'TMDB',kind:'official-poster',selection:'공식 대표 포스터'},poster:'poster-eva',posterText:'NEON<br>GENESIS<br><b>EVANGELION</b>'},
 parasite:{externalId:'496243',title:'기생충',creator:'봉준호',type:'FILM',year:'2019',award:'🏆 Cannes · Oscar',quote:'“한 집의 잔디를 적신 비가 다른 집의 안방을 삼키는 작품.”',tags:['계급','공간','상승 욕망','침입'],score:91,posterUrl:'https://image.tmdb.org/t/p/w500/jjHccoFjbqlfr4VGLVLT7yek0Xn.jpg',poster:'poster-parasite',posterText:'PARA<br><b>SITE</b>'},
 her:{externalId:'152601',title:'Her',creator:'스파이크 존즈',type:'FILM',year:'2013',award:'🏆 Academy',quote:'“남의 사랑을 대필하던 남자가 목소리 하나에 자기 연애의 빈칸을 내주는 작품.”',tags:['외로움','인간과 비인간','친밀감','상실'],score:88,posterUrl:'https://image.tmdb.org/t/p/w500/tK1ybNdv4A3zuJkpvVKrslvAhEN.jpg',poster:'poster-her',posterText:'A SPIKE JONZE<br><b>HER</b>'}
};
let current='evangelion', mode='deep';
let searchTimer=0, searchController=null, recAbort=null, deckCache=new Map, culturalContextCache=new Map, publisherCache=new Map, editorialCache=new Map, artworkCache=new Map, metadataProvenanceCache=new Map;
let archive=[], archiveReady=false, archiveError='', tasteProfile={tags:[],statement:''}, similarityEdges=[], connectionGraph=[], constellationGraph=null, graphFilter='all', archiveQuery='', archiveType='all', archiveState='all', archiveSort='updated', toastTimer=0, pendingArchiveRestore=null, archiveRestoreInFlight=false;
let installPrompt=null;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=value=>String(value??'').replace(/[&<>'"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
const attr=value=>encodeURIComponent(String(value??''));
const safeUrl=value=>{if(!value)return'';try{const u=new URL(String(value),location.origin);return u.protocol==='http:'||u.protocol==='https:'?u.href:''}catch{return''}};
function setSearchOpen(open){
  $('#searchResults').hidden=!open;
  $('#searchInput').setAttribute('aria-expanded',String(open));
  if(!open&&searchController){
    clearTimeout(searchTimer);
    searchController.abort();
    searchController=null;
    partialQuery=null;
    $('#searchResults').replaceChildren();
    $('#sourceStatus').className='source-status';
    $('#sourceStatus').textContent='검수한 작품은 바로 표시하고 다른 결과를 이어서 찾아요.';
  }
}
function updateConnectionStatus(){const status=$('#connectionStatus');if(!status)return;status.hidden=navigator.onLine;document.documentElement.classList.toggle('is-offline',!navigator.onLine)}
async function installApp(){if(!installPrompt){toast('공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하세요.');return}const prompt=installPrompt;installPrompt=null;$('#installApp').hidden=true;await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted')toast('취향 성좌를 홈 화면에 설치했어요.')}
function enableAppShell(){const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,isIos=/iphone|ipad|ipod/i.test(navigator.userAgent);updateConnectionStatus();if(isIos&&!standalone)$('#installApp').hidden=false;addEventListener('online',()=>{updateConnectionStatus();toast('연결이 복구됐어요.')});addEventListener('offline',updateConnectionStatus);addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('#installApp').hidden=false});addEventListener('appinstalled',()=>{installPrompt=null;$('#installApp').hidden=true});$('#installApp').onclick=installApp;if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/service-worker.js').catch(()=>{}))}
const AWARD_CONTEXT={'신세기에반게리온':['Seiun Award','Animation Kobe Award','Nihon SF Taisho','Japan Media Arts Festival Excellence Award'],'기생충':['Cannes Palme d’Or','Academy Best Picture'],'her':['Academy'],'듄':['Hugo','Nebula'],'dune':['Hugo','Nebula'],'어둠의왼손':['Hugo','Nebula'],'thelefthandofdarkness':['Hugo','Nebula'],'한밤의아이들':['Booker'],'midnightschildren':['Booker']};
const NAMU_DOCUMENTS={'신세기에반게리온':'신세기 에반게리온'};
const titleKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
function bridgeProfile(w){const tags=(w.analysis?.tags?.map(item=>item.tag)||w.tags||[]).map(String),text=[w.title,w.originalTitle,w.description,...tags].join(' ').toLowerCase(),has=words=>words.some(word=>text.includes(word)),type=w.type||w.mediaType||'OTHER',axes={Cinema:type==='FILM'||type==='TV'?94:42+(has(['시각','공간','도시','visual','cinema'])?30:0),Literature:type==='BOOK'?94:44+(has(['서사','기억','성장','story','문학'])?28:0),Anime:type==='ANIME'?94:38+(has(['정체성','기술','신체','꿈','anime'])?30:0),Philosophy:40+(has(['정체성','존재','인간','기억','철학','identity','existence'])?42:0)},wikiAwards=(w.wikidata?.awards||[]).map(item=>item.label).filter(Boolean),awards=wikiAwards.length?wikiAwards:(AWARD_CONTEXT[titleKey(w.title)]||String(w.award||'').replace(/^🏆\s*/,'').split(' · ').filter(Boolean)),countries=[...new Set([...(w.wikidata?.countries||[]).map(item=>item.label).filter(Boolean),...(w.referenceCountries||[])])],scriptBridge=/[가-힣ぁ-んァ-ン一-龯]/.test(String(w.originalTitle||''))&&/[a-z]/i.test(String(w.title||'')),culture=Math.min(96,48+(scriptBridge?24:0)+(w.source&&w.source!=='Taste Constellation'?10:0)+(awards.length?8:0)+(countries.length?8:0)),values=[...Object.values(axes),culture],score=Math.min(98,Math.round(values.reduce((a,b)=>a+b,0)/values.length+Math.min(8,awards.length*3))),top=Object.entries(axes).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([name])=>name),origin=countries.length?`${countries.join('·')} 문화권에서 출발해 `:'',context=scriptBridge?`${origin}${top.join('와 ')}를 잇고, 서로 다른 언어권을 건너는 작품입니다.`:`${origin}${top.join('와 ')} 사이에서 취향의 통로가 되는 작품입니다.`;return{score,axes,culture,awards,countries,context}}
function paintBridgeContext(w) {
  const profile = bridgeProfile(w);
  const evidence = (w.recognition || []).filter(item => safeUrl(item.url));
  const curated = AWARD_CONTEXT[titleKey(w.title)] || [];
  const awards = [...new Set([...profile.awards, ...curated])]
    .filter(name => !evidence.some(item => item.kind === 'award' && item.label === name));
  const namuUrl = `https://namu.wiki/w/${encodeURIComponent(NAMU_DOCUMENTS[titleKey(w.title)] || w.title || '')}`;
  $('#bridgeScore').textContent = profile.score;
  $('#bridgeMeter').style.width = profile.score + '%';
  $('#bridgeAxes').innerHTML = Object.entries(profile.axes).map(([name,value]) =>
    `<span><b>${esc(name)}</b><i style="width:${value}%"></i><em>${value}</em></span>`).join('');
  const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  const rows = [
    ...awards.map(name => `<span>🏆 ${esc(name)}</span>`),
    ...evidence.map(item => link(safeUrl(item.url), `${item.kind === 'award' ? '🏆' : '✦'} ${item.label} ↗`)),
    ...profile.countries.map(name => `<span>🌐 ${esc(name)}</span>`)
  ];
  const sourceUrl = safeUrl(w.evidenceUrl);
  if (sourceUrl) rows.push(link(sourceUrl,'작품 정보 출처 ↗'));
  else if (rows.length) rows.push(link(namuUrl,'나무위키 작품 정보 ↗'));
  $('#awardContext').innerHTML = rows.join('') || (w.contextUnavailable
    ? '<button type="button" id="contextRetry">수상·국가 정보 다시 불러오기</button>'
    : '<small>확인된 주요 수상·국가 정보가 없습니다.</small>');
  const retry=$('#contextRetry');
  if(retry)retry.onclick=()=>{retry.disabled=true;retry.textContent='확인 중…';loadCulturalContext(current,w)};
}
async function loadCulturalContext(id,w){if(w.searchIdentityVerifiedAE||w.mediaType==='GAME'&&w.evidenceUrl||w.wikidata?.matched&&w.wikidata.catalogVersion===2)return;if(culturalContextCache.has(id)){await culturalContextCache.get(id);return}const params=new URLSearchParams({title:w.title||'',originalTitle:w.originalTitle||'',year:w.year||'',mediaType:w.type||w.mediaType||'OTHER'}),job=fetch(`/api/cultural-context?${params}`).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'Wikidata');if(works[id]){
    delete works[id].contextUnavailable;
    if(data.matched)works[id].wikidata=data;
    if(current===id)paintBridgeContext(works[id]);
    if(data.matched&&archive.includes(id))paintBridgeWork();
  }
  return data}).catch(()=>{
    culturalContextCache.delete(id);
    if(works[id]){works[id].contextUnavailable=true;if(current===id)paintBridgeContext(works[id])}
    return null});culturalContextCache.set(id,job);await job}
function paintPublishers(w){const box=$('#publisherContext'),type=w.type||w.mediaType||'OTHER';if(type!=='BOOK'){box.hidden=true;box.innerHTML='';return}const publishers=(w.publishers||[]).map(item=>typeof item==='string'?item:item.name).filter(Boolean);box.hidden=false;box.innerHTML=publishers.length?`<strong>한국어판 출판사</strong><div>${publishers.map(name=>`<span>▣ ${esc(name)}</span>`).join('')}</div><small>Google Books·Open Library에서 확인된 판본</small>`:(w.searchIdentityVerifiedAE?'<small>판본 출판사 미표기</small>':'<small>한국어판 출판사 정보를 확인하고 있습니다.</small>')}
async function loadBookPublishers(id,w){const type=w.type||w.mediaType||'OTHER';if(type!=='BOOK'||w.searchIdentityVerifiedAE||w._publishersLoaded)return;if(publisherCache.has(id)){await publisherCache.get(id);return}const params=new URLSearchParams({title:w.title||'',creator:w.creator||''}),job=fetch(`/api/book-publishers?${params}`).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'publishers');works[id].publishers=data.publishers||[];works[id]._publishersLoaded=true;if(current===id)paintPublishers(works[id]);return data}).catch(()=>{works[id]._publishersLoaded=true;if(current===id)paintPublishers(works[id]);return null});publisherCache.set(id,job);await job}
async function loadEditorialIntro(id,w){if(w.quote||(w.editorialIntro&&!isGenericEditorial(w.editorialIntro)))return;if(editorialCache.has(id)){await editorialCache.get(id);return}const job=fetch('/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{...w,id}})}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'editorial');if(data.text&&data.engine!=='metadata-editorial-v2'&&!isGenericEditorial(data.text)){works[id].editorialIntro=data.text;if(current===id&&!works[id].quote){const quote=$('#workQuote');quote.textContent=`“${data.text}”`;quote.hidden=false;quote.dataset.editorialEngine=data.engine||''}}return data}).catch(()=>null);editorialCache.set(id,job);await job}
const compatibleMedia=(wanted,item)=>item.mediaType===wanted||(wanted==='BOOK'&&item.mediaType==='MANGA')||(wanted==='MANGA'&&item.mediaType==='BOOK')||(wanted==='ANIME'&&item.mediaType==='TV');
function bestMetadataMatch(items,w){const normalized=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,''),titles=[w.title,w.originalTitle].map(normalized).filter(Boolean),creator=normalized(w.creator),wantedYear=Number(w.year)||0,compatible=(items||[]).filter(item=>compatibleMedia(w.mediaType||w.type||'OTHER',item)),ranked=compatible.map(item=>{const aliases=[item.title,item.originalTitle,...(item.identityAliases||[])].map(normalized).filter(Boolean),itemCreator=normalized(item.creator),exact=titles.some(value=>aliases.includes(value)),creatorMatch=creator&&itemCreator&&(creator.includes(itemCreator)||itemCreator.includes(creator)),itemYear=Number(item.year)||0,yearDistance=wantedYear&&itemYear?Math.abs(wantedYear-itemYear):null,yearScore=yearDistance===0?35:yearDistance===1?12:yearDistance===null?0:-Math.min(120,yearDistance*18);return{item,score:(exact?100:0)+(creatorMatch?25:0)+yearScore+(item.posterUrl?4:0),yearDistance}}).filter(match=>!(wantedYear&&match.yearDistance!==null&&match.yearDistance>1&&!creator)).sort((a,b)=>b.score-a.score)[0];return ranked&&ranked.score>=20?ranked.item:null}

function openMetadataReport(issueType='poster'){const w=works[current],allowed=['poster','year','creator','title','media_type','other'],selected=allowed.includes(issueType)?issueType:'poster';$('#metadataReportTitle').textContent=`${w.title} 정보 오류 신고`;$('#metadataIssueType').value=selected;$('#metadataSuggestedValue').value='';$('#metadataEvidenceType').value='';$('#metadataSourceUrl').value='';$('#metadataReportNote').value='';$('#metadataReportDialog').showModal();loadMyMetadataReports()}
async function submitMetadataReport(){const button=$('#submitMetadataReport');button.disabled=true;button.textContent='접수 중…';try{const r=await fetch('/api/metadata-reports',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{...works[current],id:current},issueType:$('#metadataIssueType').value,suggestedValue:$('#metadataSuggestedValue').value,evidenceType:$('#metadataEvidenceType').value,sourceUrl:$('#metadataSourceUrl').value,note:$('#metadataReportNote').value})}),data=await r.json();if(!r.ok)throw new Error(data.error||'신고를 접수하지 못했습니다.');$('#metadataSuggestedValue').value='';$('#metadataEvidenceType').value='';$('#metadataSourceUrl').value='';$('#metadataReportNote').value='';await loadMyMetadataReports();toast(data.duplicate?'이미 같은 제안이 검토 대기 중이에요.':data.updated?'기존 대기 제안을 새 내용으로 갱신했어요.':'정보 수정 제안을 접수했어요. 검토 후 반영됩니다.')}catch(error){toast(error.message)}finally{button.disabled=false;button.textContent='수정 제안 보내기'}}

const metadataIssueLabels={poster:'포스터·표지',year:'발표 연도',creator:'창작자',title:'작품 제목',media_type:'매체 구분',other:'기타'};
const metadataStatusLabels={pending:'검토 대기',accepted:'승인·반영',rejected:'반려'};
const metadataEvidenceLabels={official:'제작사·작가 공식 자료',publisher:'출판사',award_body:'시상 기관',authority_database:'공공·전문 데이터베이스',reference:'언론·참고 자료',other:'기타'};
const metadataSourceLink=item=>safeUrl(item.source_url)?`<a class="metadata-source-link" href="${esc(safeUrl(item.source_url))}" target="_blank" rel="noopener noreferrer nofollow">${esc(metadataEvidenceLabels[item.evidence_type]||'근거 출처')} ↗</a>`:'';
async function loadMyMetadataReports(){const list=$('#myMetadataReports');list.innerHTML='<p class="review-empty">처리 내역을 불러오고 있어요.</p>';try{const r=await fetch('/api/my-metadata-reports'),data=await r.json();if(r.status===401){list.innerHTML='<p class="review-empty">로그인하면 내가 보낸 수정 제안과 처리 결과를 확인할 수 있어요.</p>';return}if(!r.ok)throw new Error(data.error||'처리 내역을 불러오지 못했습니다.');list.innerHTML=data.items.length?data.items.map(item=>`<article class="my-metadata-report"><header><strong>${esc(item.work_title)}</strong><span class="report-status ${esc(item.status)}">${esc(metadataStatusLabels[item.status]||item.status)}</span></header><p>${esc(metadataIssueLabels[item.issue_type]||item.issue_type)} · ${new Date(item.created_at).toLocaleDateString('ko-KR')}</p><dl><dt>제안</dt><dd>${esc(item.suggested_value||item.note||'직접 확인 요청')}</dd>${item.source_url?`<dt>근거</dt><dd>${metadataSourceLink(item)}</dd>`:''}${item.resolution_note?`<dt>검수 답변</dt><dd>${esc(item.resolution_note)}</dd>`:''}</dl></article>`).join(''):'<p class="review-empty">아직 보낸 수정 제안이 없습니다.</p>'}catch(error){list.innerHTML=`<p class="review-empty">${esc(error.message)}</p>`}}
async function loadMetadataReviewQueue(open=false){try{const r=await fetch('/api/metadata-reports'),data=await r.json();if(r.status===403||r.status===401)return;if(!r.ok)throw new Error(data.error||'검수 목록을 불러오지 못했습니다.');$('#metadataReviewCount').textContent=data.count||0;$('#metadataReviewList').innerHTML=data.items.length?data.items.map(item=>`<article class="metadata-review-item" data-report-id="${item.id}"><header><strong>${esc(item.work_title)}</strong><span>${esc(metadataIssueLabels[item.issue_type]||item.issue_type)}</span></header>${item.related_count>1?`<p class="metadata-review-group ${item.alternative_count>1?'has-conflict':''}">같은 작품·항목 ${item.related_count}건 · ${item.alternative_count>1?`서로 다른 제안 ${item.alternative_count}종`:'동일 제안'}</p>`:''}<dl><dt>현재</dt><dd>${esc(item.current_value||'정보 없음')}</dd><dt>제안</dt><dd>${esc(item.suggested_value||'직접 확인 필요')}</dd>${item.source_url?`<dt>근거</dt><dd>${metadataSourceLink(item)}</dd>`:''}</dl>${item.note?`<p>${esc(item.note)}</p>`:''}<label>검수 메모<input data-resolution-note maxlength="2000" placeholder="승인·반려 근거(선택)" /></label><div><button type="button" data-review-decision="rejected">반려</button><button type="button" data-review-decision="accepted">승인·반영</button></div></article>`).join(''):'<p class="review-empty">대기 중인 수정 제안이 없습니다.</p>';if(open)$('#metadataReviewDialog').showModal()}catch(error){if(open)toast(error.message)}}
let operationsHealthTimer=null;
async function loadOperationalHealth(){await loadAiEditorialAbModule();return loadReviewHealth()}
async function updateHealthAlertLifecycle(button){await loadAiEditorialAbModule();return saveReviewHealthAction(button)}


let aiEditorialAbModule;
function loadAiEditorialAbModule(){if(typeof loadAiEditorialAb==='function')return Promise.resolve();if(aiEditorialAbModule)return aiEditorialAbModule;aiEditorialAbModule=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/ai-ab.js?v=9';script.onload=resolve;script.onerror=()=>{aiEditorialAbModule=null;script.remove();reject(new Error('A/B 검수 화면을 불러오지 못했습니다.'))};document.head.append(script)});return aiEditorialAbModule}
function scheduleOperationalHealth(){clearInterval(operationsHealthTimer);operationsHealthTimer=setInterval(()=>{const dialog=$('#metadataReviewDialog');if(dialog?.open)loadOperationalHealth();else{clearInterval(operationsHealthTimer);operationsHealthTimer=null}},60000)}
const metadataQualityLabels={year:'연도',creator:'창작자',poster:'이미지',intro:'소개',media_type:'매체',source:'출처'};
let metadataQualityItems=[],metadataCandidateContext=null,metadataQualitySelected=new Set;
function filteredMetadataQuality(){const query=$('#metadataQualitySearch').value.trim().toLocaleLowerCase(),media=$('#metadataQualityMedia').value,field=$('#metadataQualityField').value,sort=$('#metadataQualitySort').value,items=metadataQualityItems.filter(item=>(!query||String(item.work.title||'').toLocaleLowerCase().includes(query))&&(media==='all'||item.work.mediaType===media)&&(field==='all'||item.missing.includes(field)));return[...items].sort(sort==='title'?(a,b)=>String(a.work.title).localeCompare(String(b.work.title),'ko'):sort==='missing'?(a,b)=>b.missing.length-a.missing.length||a.score-b.score:(a,b)=>a.score-b.score||b.missing.length-a.missing.length)}
function paintMetadataQualitySelection(){const count=metadataQualitySelected.size;$('#metadataQualitySelected').textContent=`${count}개 선택`;$('#metadataQualityBatch').disabled=!count}
function renderMetadataQuality(){const list=$('#metadataQualityList'),items=filteredMetadataQuality();list.innerHTML=items.length?items.map(item=>`<article><label class="metadata-quality-check"><input type="checkbox" data-quality-select="${esc(item.work.id)}" ${metadataQualitySelected.has(item.work.id)?'checked':''}/><span class="sr-only">${esc(item.work.title)} 선택</span></label><button type="button" class="metadata-quality-open" data-quality-work="${esc(item.work.id)}"><span><strong>${esc(item.work.title)}</strong><small>${esc(item.work.mediaType)} · ${esc(item.score)}%</small></span><em>${item.missing.map(value=>esc(metadataQualityLabels[value]||value)).join(' · ')}</em></button><div>${item.missing.map(value=>`<button type="button" data-quality-suggest="${esc(value)}" data-quality-id="${esc(item.work.id)}">✦ ${esc(metadataQualityLabels[value]||value)} 후보 찾기</button>`).join('')}</div></article>`).join(''):'<p class="review-empty">조건에 맞는 보완 대상이 없습니다.</p>';paintMetadataQualitySelection()}
async function loadMetadataQuality(){const summary=$('#metadataQualitySummary'),list=$('#metadataQualityList');summary.innerHTML='<p class="review-empty">정보 완성도를 계산하고 있어요.</p>';list.innerHTML='';try{const r=await fetch('/api/metadata-quality'),data=await r.json();if(r.status===401||r.status===403)return;if(!r.ok)throw new Error(data.error||'품질 현황을 불러오지 못했습니다.');const catalog=data.catalog?` · 정규 카탈로그 ${esc(data.catalog.ready)}/${esc(data.catalog.reviewed)} (${esc(data.catalog.coverage)}%) · 격리 ${esc(data.catalog.quarantined)}`:'';summary.innerHTML=`<strong>평균 ${esc(data.average)}%</strong><span>전체 ${esc(data.total)} · 보완 필요 ${esc(data.incomplete)} · 완료 ${esc(data.complete)}${catalog}</span>`;metadataQualityItems=data.items||[];for(const item of metadataQualityItems)works[item.work.id]={...item.work,...works[item.work.id]};renderMetadataQuality()}catch(error){metadataQualityItems=[];summary.innerHTML=`<p class="review-empty">${esc(error.message)}</p>`}}
function metadataCandidateValue(item,field){return field==='year'?item.year:field==='creator'?item.creator:field==='poster'?item.posterUrl:field==='media_type'?item.mediaType:field==='intro'?item.description:item.source}
function metadataCandidateUrl(i){const u=safeUrl(i.wikipediaUrl),n=String(i.externalId||'').replace(/^\/+/,'');if(u)return u;const has=s=>String(i.source||'').includes(s),digits=/^\d+$/.test(n);if(has('AniList')&&digits)return'https://anilist.co/'+((i.mediaType||i.type)==='MANGA'?'manga/':'anime/')+n;if(has('TMDB')&&digits)return'https://www.themoviedb.org/'+(i.mediaType==='TV'?'tv/':'movie/')+n;if(has('Open Library')&&n)return'https://openlibrary.org/'+n;if(has('Google Books')&&n)return'https://books.google.com/books?id='+encodeURIComponent(n);return''}
function scoreMetadataCandidate(item,w){const wantedTitles=[w.title,w.originalTitle].map(titleKey).filter(Boolean),candidateTitles=[item.title,item.originalTitle,...(item.identityAliases||[])].map(titleKey).filter(Boolean),exact=wantedTitles.some(value=>candidateTitles.includes(value)),partial=!exact&&wantedTitles.some(value=>candidateTitles.some(candidate=>value.length>2&&candidate.length>2&&(value.includes(candidate)||candidate.includes(value)))),wantedMedia=w.mediaType||w.type||'OTHER',mediaExact=item.mediaType===wantedMedia,mediaCompatible=mediaExact||compatibleMedia(wantedMedia,item),creatorA=titleKey(w.creator),creatorB=titleKey(item.creator),creatorMatch=Boolean(creatorA&&creatorB&&!/정보없음|작자미상|제작진정보없음/.test(creatorA+creatorB)&&(creatorA.includes(creatorB)||creatorB.includes(creatorA))),yearA=Number(w.year)||0,yearB=Number(item.year)||0,yearMatch=Boolean(yearA&&yearB&&yearA===yearB),yearNear=Boolean(yearA&&yearB&&Math.abs(yearA-yearB)===1),score=(exact?50:partial?28:0)+(mediaExact?20:mediaCompatible?12:0)+(creatorMatch?20:0)+(yearMatch?10:yearNear?5:!yearA&&yearB?4:0),checks=[['제목',exact?'일치':partial?'유사':'다름',exact||partial],['매체',mediaExact?'일치':mediaCompatible?'호환':'다름',mediaCompatible],['창작자',creatorMatch?'일치':creatorA&&creatorB?'다름':'비교 불가',creatorMatch],['연도',yearMatch?'일치':yearNear?'1년 차이':yearA&&yearB?'다름':'비교 불가',yearMatch||yearNear]];return{score,checks}}
function renderMetadataCandidates(){const {work,field,candidates}=metadataCandidateContext,label=metadataQualityLabels[field]||field;$('#metadataCandidateTitle').textContent=`${work.title} · ${label} 후보 비교`;$('#metadataCandidateCurrent').innerHTML=`<strong>현재 작품</strong><span>${esc(work.title)} · ${esc(work.mediaType||work.type||'OTHER')} · ${esc(work.year||'연도 없음')} · ${esc(work.creator||'창작자 없음')}</span>`;$('#metadataCandidateList').innerHTML=candidates.map((candidate,index)=>{const value=metadataCandidateValue(candidate,field),url=metadataCandidateUrl(candidate),poster=field==='poster'&&safeUrl(value),assessment=scoreMetadataCandidate(candidate,work),tier=assessment.score>=80?'high':assessment.score>=55?'medium':'low';return`<article class="metadata-candidate ${tier}"><header><div>${poster?`<img src="${esc(safeUrl(value))}" alt="" loading="lazy" />`:''}<span><strong>${esc(candidate.title||work.title)}</strong><small>${esc(candidate.source||'무료 데이터')} · ${esc(candidate.mediaType||'매체 미상')} · ${esc(candidate.year||'연도 미상')}</small></span></div><em>${assessment.score}점</em></header><p class="metadata-candidate-value"><b>${esc(label)}</b>${esc(value)}</p><div class="metadata-candidate-checks">${assessment.checks.map(([name,status,ok])=>`<span class="${ok?'match':'mismatch'}">${esc(name)} · ${esc(status)}</span>`).join('')}</div><footer>${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer nofollow">원문 확인 ↗</a>`:'<small>직접 연결 가능한 원문 없음</small>'}<button type="button" data-candidate-use="${index}">이 후보로 제안</button></footer></article>`}).join('')}
function useMetadataCandidate(index){const context=metadataCandidateContext,candidate=context?.candidates?.[index];if(!candidate)return;const {work,field}=context,value=metadataCandidateValue(candidate,field),assessment=scoreMetadataCandidate(candidate,work),source=candidate.source||'무료 메타데이터',url=metadataCandidateUrl(candidate);$('#metadataCandidateDialog').close();showView('discover');selectWork(work.id);const issue={year:'year',creator:'creator',poster:'poster',media_type:'media_type',intro:'other',source:'other'}[field]||'other';openMetadataReport(issue);$('#metadataSuggestedValue').value=String(value);$('#metadataEvidenceType').value='authority_database';$('#metadataSourceUrl').value=url;$('#metadataReportNote').value=`${source} 후보 · 작품 일치 참고 점수 ${assessment.score}점. 제목·매체·창작자·연도를 비교했으며 원문을 확인한 뒤 승인해 주세요.`}
async function suggestMetadataRepair(button){const id=button.dataset.qualityId,field=button.dataset.qualitySuggest,w=works[id];if(!w)return;const original=button.textContent;button.disabled=true;button.textContent='후보 비교 중…';try{const searchJob=fetch(`/api/search?q=${encodeURIComponent(w.originalTitle||w.title||'')}`).then(async r=>{const data=await r.json();if(!r.ok)throw new Error('무료 데이터 검색에 연결하지 못했습니다.');return data.items||[]}),artworkJob=field==='poster'?fetch(`/api/artwork?${new URLSearchParams({title:w.title||'',originalTitle:w.originalTitle||'',creator:w.creator||'',mediaType:w.mediaType||w.type||'OTHER',externalId:w.externalId||''})}`).then(r=>r.json()).catch(()=>null):Promise.resolve(null),[items,artwork]=await Promise.all([searchJob,artworkJob]),mediaType=w.mediaType||w.type||'OTHER',candidates=[...items];if(artwork?.posterUrl)candidates.unshift({...w,mediaType,posterUrl:artwork.posterUrl,source:artwork.source||'공식 이미지 제공처'});for(const url of artwork?.alternatives||[])candidates.push({...w,mediaType,posterUrl:url,source:artwork.source||'공식 이미지 제공처'});const seen=new Set,ranked=candidates.filter(item=>{const value=metadataCandidateValue(item,field),key=`${item.source}|${value}`;if(value===null||value===undefined||String(value).trim()===''||seen.has(key))return false;seen.add(key);return true}).map(item=>({item,assessment:scoreMetadataCandidate(item,w)})).filter(({assessment})=>assessment.score>=28).sort((a,b)=>b.assessment.score-a.assessment.score).slice(0,6).map(({item})=>item);if(!ranked.length)throw new Error(`${metadataQualityLabels[field]||field}의 동일 작품 후보를 찾지 못했습니다.`);metadataCandidateContext={work:{...w,id},field,candidates:ranked};$('#metadataReviewDialog').close();renderMetadataCandidates();$('#metadataCandidateDialog').showModal()}catch(error){toast(error.message)}finally{button.disabled=false;button.textContent=original}}
async function reviewMetadata(button){const item=button.closest('[data-report-id]'),decision=button.dataset.reviewDecision,note=item.querySelector('[data-resolution-note]').value;button.disabled=true;try{const r=await fetch(`/api/metadata-reports/${item.dataset.reportId}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({decision,resolutionNote:note})}),data=await r.json();if(!r.ok)throw new Error(data.error||'검수 결과를 저장하지 못했습니다.');await loadMetadataReviewQueue();toast(decision==='accepted'?`작품 정보를 반영했어요.${data.relatedResolved?` 관련 제안 ${data.relatedResolved}건도 함께 정리했습니다.`:''}`:'수정 제안을 반려했어요.')}catch(error){toast(error.message)}finally{button.disabled=false}}
const metadataFieldLabels={poster_url:'포스터·표지',release_year:'발표 연도',creator:'창작자',title:'작품 제목',media_type:'매체 구분'};
function metadataCompleteness(w){const text=value=>String(value||'').trim(),creator=text(w.creator),media=text(w.type||w.mediaType).toUpperCase(),checks=[{label:'발표 연도',issue:'year',ok:/^(18|19|20|21)\d{2}$/.test(text(w.year))},{label:'창작자',issue:'creator',ok:!missingCreator(creator)},{label:'포스터·표지',issue:'poster',ok:Boolean(safeUrl(w.posterUrl)||w.poster)},{label:'작품 소개',issue:'other',ok:Boolean(text(w.quote||w.editorialIntro||w.aiComment||w.description).length>=12)},{label:'매체 구분',issue:'media_type',ok:Boolean(media&&media!=='OTHER')},{label:'정보 출처',issue:'other',ok:Boolean(text(w.source||w.artwork?.source)||(w.wikidata?.matched===true))}],missing=checks.filter(item=>!item.ok);return{score:Math.round((checks.length-missing.length)/checks.length*100),missing}}
function paintMetadataProvenance(w){const box=$('#metadataProvenance'),items=[...(Array.isArray(w._metadataProvenance)?w._metadataProvenance:[]),...(w.searchIdentityVerifiedAE?[{field:'정확한 판본',sourceUrl:w.evidenceUrl}]:[])],confidence=w._metadataConfidence,quality=metadataCompleteness(w);if(!box)return;const tierLabels={high:'높음',medium:'보통',basic:'기본'},score=Math.max(0,Math.min(100,Number(confidence?.score)||0)),missing=quality.missing.length?`<div class="metadata-missing">${quality.missing.map(item=>`<button type="button" data-metadata-missing="${esc(item.issue)}">＋ ${esc(item.label)} 보완</button>`).join('')}</div><small>비어 있거나 확인이 필요한 항목을 선택하면 수정 제안으로 이어집니다.</small>`:'<small class="metadata-complete">기본 작품 정보가 모두 채워졌습니다.</small>',verified=items.length?`<section class="metadata-verification"><header><strong>✓ 검증된 작품 정보</strong>${confidence?`<em class="${esc(confidence.tier)}">근거 신뢰도 ${esc(tierLabels[confidence.tier]||'기본')} · ${score}</em>`:''}</header>${confidence?`<i class="metadata-confidence"><b style="width:${score}%"></b></i>`:''}<div>${items.map(item=>{const label=metadataFieldLabels[item.field]||item.field,type=metadataEvidenceLabels[item.evidenceType]||'검증 자료',url=safeUrl(item.sourceUrl);return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer nofollow" title="근거 신뢰도 ${esc(item.confidence||0)}">${esc(label)} · ${esc(type)} ↗</a>`:`<span title="근거 신뢰도 ${esc(item.confidence||0)}">${esc(label)} · ${esc(type)}</span>`}).join('')}</div><small>출처 권위와 원문 연결 여부를 기준으로 계산하며, 작품의 가치 평가는 아닙니다.</small></section>`:'<section class="metadata-verification empty"><small>공개 검수를 마친 근거 출처는 아직 없습니다.</small></section>';box.hidden=false;box.innerHTML=`<header class="metadata-quality-header"><strong>작품 정보 상태</strong><em>완성도 ${quality.score}%</em></header><i class="metadata-completeness"><b style="width:${quality.score}%"></b></i>${missing}${verified}`}
async function loadMetadataProvenance(id,w){paintMetadataProvenance(w);if(w._metadataProvenanceLoaded)return;if(metadataProvenanceCache.has(id)){await metadataProvenanceCache.get(id);return}const job=fetch(`/api/metadata-provenance?workId=${encodeURIComponent(id)}`).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||'provenance');works[id]._metadataProvenance=Array.isArray(data.items)?data.items:[];works[id]._metadataConfidence=data.confidence||null;works[id]._metadataProvenanceLoaded=true;if(current===id)paintMetadataProvenance(works[id]);return data}).catch(()=>{works[id]._metadataProvenance=[];works[id]._metadataConfidence=null;works[id]._metadataProvenanceLoaded=true;if(current===id)paintMetadataProvenance(works[id]);return null});metadataProvenanceCache.set(id,job);await job}
const metadataValue=value=>value===null||value===undefined||value===''?'정보 없음':String(value);
async function loadMetadataChangeHistory(){try{const r=await fetch('/api/metadata-changes'),data=await r.json();if(r.status===403||r.status===401)return;if(!r.ok)throw new Error(data.error||'변경 이력을 불러오지 못했습니다.');$('#metadataChangeList').innerHTML=data.items.length?data.items.map(item=>`<article class="metadata-review-item metadata-change-item" data-change-id="${item.id}"><header><strong>${esc(item.work_title)}</strong><span>${esc(metadataFieldLabels[item.field_name]||item.field_name)}</span></header><dl><dt>변경 전</dt><dd>${esc(metadataValue(item.previous_value))}</dd><dt>변경 후</dt><dd>${esc(metadataValue(item.new_value))}</dd>${item.source_url?`<dt>근거</dt><dd>${metadataSourceLink(item)}</dd>`:''}</dl><p>${new Date(item.changed_at).toLocaleString('ko-KR')} · ${item.status==='rolled_back'?'되돌림 완료':'반영됨'}</p>${item.status==='applied'?`<label>되돌림 메모<input data-rollback-note maxlength="2000" placeholder="되돌리는 이유(선택)" /></label><div><button type="button" data-rollback-change>이 변경 되돌리기</button></div>`:''}</article>`).join(''):'<p class="review-empty">아직 반영된 변경 이력이 없습니다.</p>'}catch(error){$('#metadataChangeList').innerHTML=`<p class="review-empty">${esc(error.message)}</p>`}}
async function rollbackMetadata(button){const item=button.closest('[data-change-id]'),note=item.querySelector('[data-rollback-note]').value;if(!confirm('이 변경 전 값으로 복구할까요? 공용 작품 정보와 저장된 성좌에 함께 반영됩니다.'))return;button.disabled=true;try{const r=await fetch(`/api/metadata-changes/${item.dataset.changeId}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({note})}),data=await r.json();if(!r.ok)throw new Error(data.error||'변경을 되돌리지 못했습니다.');await Promise.all([loadMetadataChangeHistory(),loadMetadataReviewQueue()]);toast('작품 정보를 변경 전 값으로 복구했어요.')}catch(error){toast(error.message)}finally{button.disabled=false}}
let operationalStylesReady;
function loadOperationalStyles() {
  if (operationalStylesReady) return operationalStylesReady;
  const stylesheet = document.createElement('link');
  stylesheet.id = 'metadataOperationsStyles';
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/metadata-operations.css?v=3';
  operationalStylesReady = new Promise(resolve=>{
    stylesheet.onload=resolve;
    stylesheet.onerror=()=>{stylesheet.remove();operationalStylesReady=null;resolve()};
    document.head.append(stylesheet);
  });
  return operationalStylesReady;
}
async function openMetadataReview(){const dialog=$('#metadataReviewDialog');await Promise.race([loadOperationalStyles(),new Promise(resolve=>setTimeout(resolve,1500))]);if(!canReviewMetadata||dialog.open)return;dialog.showModal();try{await loadAiEditorialAbModule()}catch(error){toast(error.message);return}if(!canReviewMetadata||!dialog.open)return;await loadAiEditorialAb();void Promise.allSettled([loadOperationalHealth(),loadRecommendationMetrics(),loadAiAssistStatus(),loadMetadataReviewQueue(),loadMetadataChangeHistory(),loadMetadataQuality(),loadDuplicateCandidates(),loadIdentityExceptions(),loadDuplicateMergeHistory()]);scheduleOperationalHealth()}
async function searchMetadata(w){const queries=[w.originalTitle,w.title].filter((value,index,list)=>value&&list.indexOf(value)===index),responses=await Promise.allSettled(queries.map(query=>fetch(`/api/search?q=${encodeURIComponent(query)}`).then(async response=>{const data=await response.json();if(!response.ok)throw new Error('metadata');return data.items||[]}))),items=responses.flatMap(result=>result.status==='fulfilled'?result.value:[]);return bestMetadataMatch(items,w)}
async function resolveWorkMetadata(id,w){if(w.searchIdentityVerifiedAE||w.year||w._metadataResolving||w._metadataResolved)return;w._metadataResolving=true;try{const matched=await searchMetadata(w);works[id]=matched?{...w,...matched,id,title:w.title||matched.title,creator:w.creator&&w.creator!=='작자 미상'?w.creator:matched.creator,_metadataResolved:true,_metadataResolving:false}:{...w,_metadataResolved:true,_metadataResolving:false};if(current===id)renderWork()}catch{works[id]={...w,_metadataResolved:true,_metadataResolving:false};if(current===id)$('#workYear').textContent='연도 정보 확인 불가'}}
async function loadArtwork(id,w){if(w.searchIdentityVerifiedAE||w.reviewedPosterUrl && w.posterUrl === w.reviewedPosterUrl || w._artworkLoaded || w.mediaType==='GAME'&&w.posterUrl)return;if(artworkCache.has(id)){await artworkCache.get(id);return}const params=new URLSearchParams({title:w.title||'',originalTitle:w.originalTitle||'',creator:w.creator||'',mediaType:w.type||w.mediaType||'OTHER',year:w.year||'',externalId:w.id?.match(/^tmdb:(?:movie|tv):(\d+)$/)?.[1]||(/^wiki/i.test(w.id)?'':w.externalId||'')}),job=fetch(`/api/artwork?${params}`).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'artwork');works[id]._artworkLoaded=true;if(data.posterUrl && !works[id].reviewedPosterUrl){works[id].posterUrl=data.posterUrl;works[id].artwork={source:data.source,kind:data.kind,selection:data.selection,publisher:data.publisher||null,isbn:data.isbn||null,alternatives:data.alternatives||[]};if(current===id)paintPoster(works[id])}return data}).catch(()=>{works[id]._artworkLoaded=true;return null});artworkCache.set(id,job);await job}
function paintPosterOrbit(work, items = []) {
  const seen = new Set([referenceKey(work.title)]);
  const picks = items.filter(pick => {
    const key = referenceKey(pick.title);
    if (pick.id === current || seen.has(key) || !safeUrl(pick.posterUrl)) return false;
    seen.add(key);
    return true;
  });
  $$('[data-orbit-pick]').forEach((button, index) => {
    const pick = picks[index];
    button.hidden = !pick;
    button.dataset.orbitPick = pick?.id || '';
    if (!pick) return;
    const image = button.querySelector('img');
    const poster = safeUrl(pick.posterUrl);
    button.querySelector('.orbit-title').textContent = pick.title;
    image.onerror = () => {
      image.hidden = true;
      if (works[current] === work && button.dataset.orbitPick === pick.id) {
        paintPosterOrbit(work, picks.filter(candidate => candidate.posterUrl !== pick.posterUrl));
      }
    };
    if (image.getAttribute('src') !== poster) {
      image.hidden = false;
      image.src = poster;
    }
    button.hidden = image.hidden;
  });
}
let detailArt={},artJob;
function paintDetailPoster(w, poster, base) {
  const image = $('#detailPoster');
  image.alt = `${w.title} 대표 이미지`;
  if (poster && !image.hidden && image.getAttribute('src') === poster) return;
  for(const key of ['backgroundSize','backgroundRepeat','backgroundPosition'])$('#workPoster').style[key]='';
  image.hidden = !poster;
  image.onerror = () => {
    if (poster!==base) {
      delete detailArt[base];
      if (works[current]?.posterUrl===base) paintPoster(works[current]);
      return;
    }
    image.hidden = true;
    const frame=$('#workPoster');
    frame.classList.add('type-cover');
    frame.style.backgroundImage='';
    frame.querySelector('span').textContent=w.title;
    frame.setAttribute('aria-label',w.title+' 이미지 준비 중');
    if (w.reviewedPosterUrl && w.posterUrl === w.reviewedPosterUrl && works[current] === w) {
      w.reviewedPosterUrl = null;
      loadArtwork(current, w);
    }
  };
  image.onload=()=>{
    if(poster!==base&&image.naturalWidth<190)return image.onerror();
    const frame=$('#workPoster');
    const scale=Math.min(window.devicePixelRatio||1,3);
    if(image.naturalWidth<400||image.naturalHeight<600){
      const width=Math.max(106,Math.floor(Math.min(image.naturalWidth,image.naturalHeight*2/3)/scale));
      frame.style.backgroundSize='100% 100%, min(100%, '+width+'px) auto';
      frame.style.backgroundRepeat='no-repeat';
      frame.style.backgroundPosition='center';
    }
  };
  if (poster) image.src = poster;
  else image.removeAttribute('src');
}
function paintPoster(w){
  const cover=w.searchIdentityVerifiedAE?'':verifiedCover({...w,mediaType:w.mediaType||w.type},w);
  if(!w.posterUrl&&cover)w.posterUrl=w.reviewedPosterUrl=cover;
  const p=$('#workPoster'),base=safeUrl(w.posterUrl),poster=safeUrl(detailArt[base])||base;
  if (base&&!navigator.connection?.saveData) artJob||=fetch('/detail-posters.json?v=4')
    .then(r=>r.ok?r.json():{}).then(map=>{
      detailArt=map||{};
      const work=works[current];
      if (detailArt[work?.posterUrl]) paintPoster(work);
    }).catch(()=>{});
  paintDetailPoster(w,poster,base);
  p.className='poster '+(poster?'poster-live':(w.poster||'type-cover'));p.style.backgroundImage=poster?`linear-gradient(0deg,rgba(8,10,14,.36),rgba(8,10,14,.02)),url("${poster}")`:'';p.innerHTML=poster?`<span></span><i>${esc(w.year||'')}</i>`:`<span>${esc(w.posterText||w.title)}</span><i>${esc(w.year||'')}</i>`;p.title=w.artwork?.selection||'';p.setAttribute('aria-label',poster?`${w.title} 대표 이미지. ${w.artwork?.selection||'공식 데이터 제공처 이미지'}`:`${w.title} 이미지 준비 중`)}
function renderWork(){if(!navReady)return;$('#saveBtn').disabled=false;$('#saveAuthCard').hidden=true;const w=works[current];paintPoster(w);$('#workType').textContent=w.type||w.mediaType;$('#workYear').textContent=w.year||(w.searchIdentityVerifiedAE?'연도 미상':'연도 확인 중');paintBridgeContext(w);paintPublishers(w);paintMetadataProvenance(w);const source=$('#workSource');source.textContent=w.source||'';source.hidden=!w.source;$('#workTitle').textContent=w.title;$('#workCreator').textContent=[w.creator,w.editionLabel].filter(Boolean).join(' · ');const intro=w.quote||(!isGenericEditorial(w.editorialIntro)&&w.editorialIntro),quote=$('#workQuote');quote.textContent=intro?`“${intro.replace(/^[“"]|[”"]$/g,'')}”`:w.description?'줄거리 · '+w.description.slice(0,180):'';quote.hidden=!quote.textContent;delete quote.dataset.editorialEngine;const dna=w.analysis?.tags?.map(t=>t.tag)||w.tags||[];$('#tasteTags').innerHTML=(dna.length?dna:['Taste DNA 분석 전']).map(t=>`<span class="tag">#${esc(t)}</span>`).join('');$('#saveBtn').classList.toggle('saved',archive.includes(current));$('#saveBtn').innerHTML=archive.includes(current)?'<span>✓</span> 내 성좌에서 빼기':'<span>＋</span> 내 성좌에 담기';window.trial?.paintButton();renderRecs();loadArtwork(current,w);loadCulturalContext(current,w);loadBookPublishers(current,w);loadMetadataProvenance(current,w);loadEditorialIntro(current,w);resolveWorkMetadata(current,w)}
async function batchMetadataRepair(){const button=$('#metadataQualityBatch'),selected=metadataQualityItems.filter(item=>metadataQualitySelected.has(item.work.id)).slice(0,10);if(!selected.length)return;if(!confirm(`선택한 ${selected.length}개 작품의 누락 정보를 조사해 검수 대기에 등록할까요? 작품 정보는 자동 변경되지 않습니다.`))return;button.disabled=true;button.textContent='무료 데이터 조사 중…';let submitted=0,skipped=0;try{for(const entry of selected){const w=entry.work,r=await fetch(`/api/search?q=${encodeURIComponent(w.originalTitle||w.title||'')}`),data=await r.json();if(!r.ok){skipped++;continue}const best=(data.items||[]).map(item=>({item,assessment:scoreMetadataCandidate(item,w)})).sort((a,b)=>b.assessment.score-a.assessment.score)[0];if(!best||best.assessment.score<55){skipped++;continue}let usedOther=false;for(const field of entry.missing){if(submitted>=20)break;const issue={year:'year',creator:'creator',poster:'poster',media_type:'media_type',intro:'other',source:'other'}[field]||'other';if(issue==='other'&&usedOther)continue;const value=metadataCandidateValue(best.item,field);if(value===null||value===undefined||String(value).trim()==='')continue;if(issue==='other')usedOther=true;const response=await fetch('/api/metadata-reports',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{...w,id:w.id},issueType:issue,suggestedValue:String(value),evidenceType:'authority_database',sourceUrl:metadataCandidateUrl(best.item),note:`${best.item.source||'무료 메타데이터'} 일괄 보강 후보 · 작품 일치 참고 점수 ${best.assessment.score}점. 원문 확인 후 승인해 주세요.`})});if(response.ok)submitted++;else skipped++}}metadataQualitySelected.clear();renderMetadataQuality();await loadMetadataReviewQueue();toast(`${submitted}건을 검수 대기에 등록했어요.${skipped?` ${skipped}건은 근거 부족으로 건너뛰었습니다.`:''}`)}catch{toast('일괄 보강 중 일부 데이터를 불러오지 못했습니다.')}finally{button.textContent='선택 작품 일괄 보강';paintMetadataQualitySelection()}}
const modePreview=new URLSearchParams(location.search).get('modePreview')==='130'?'v130':undefined;
modePreview&&import('/e.js?v=130.7');
const instantJob=fetch('/search-catalog.json?v=3')
.then(r=>r.ok?r.json():Promise.reject())
.then(refs=>instantReferences=Array.isArray(refs)&&refs.length?refs:instantReferences)
.catch(()=>loadWorkReferences().then(refs=>instantReferences=refs.length?refs.filter(w=>w.posterUrl&&w.year&&!w.directOnly&&w.catalogStatus!=='quarantined'):instantReferences));
let refsJob;
const hiddenTitles = new Set();
let recentTitles=[],cardKey=referenceKey;
const recTrail=[];
function noteDeck(key,items){
for(const w of items){
const title=w.title, reason=w.reasonToken||w.curatedReason||w.reason||'';
if(recTrail.some(e=>e.key===key&&e.title===title&&e.reason===reason))continue;
recTrail.push({key,title,reason,...(w.continuityReservation?{continuityReservation:w.continuityReservation}:{})});
}
if(recTrail.length>90)recTrail.splice(0,recTrail.length-90);
}
let alreadyArchived=()=>false;
function refreshArchiveTitles(){
alreadyArchived=archiveTitleIndex([...archive.map(id=>works[id]),...(window.trial?.activeWorks()||[])],cardKey).has;
}
function invalidateRecommendations(){
window.facetAF?.(0);
recAbort?.abort();
deckCache.clear();
refreshArchiveTitles();
}
instantJob.then(refs=>{cardKey=cardTitleKey(refs);refreshArchiveTitles()});
const canSuggest = work => ![works[current].title,...recentTitles].some(t=>cardKey(t)===cardKey(work.title)) && !archive.includes(work.id) && !alreadyArchived(work) && !hiddenTitles.has(cardKey(work.title));
function loadWorkReferences() {
return refsJob ||= fetch('/work-reference.json?v=17')
.then(response => response.ok ? response.json() : Promise.reject())
.then(items => Array.isArray(items) ? items : [])
.catch(() => { refsJob = null; return []; });
}

let arrival=null, observationKey='', observer;
const seenCards=new Set(), eventQueue=[];
function flushRecEvents(){
while(eventQueue.length){
const events=eventQueue.splice(0,6);
void nativeFetch('/api/recommendation-events',{method:'POST',keepalive:true,credentials:'omit',
headers:{'content-type':'application/json',...(checkTraffic?{'x-taste-check':'1'}:{})},body:JSON.stringify({events})}).catch(()=>{});
}
}
function queueRecEvent(eventType,dimensions){
if(modePreview||window.trial?.activeWorks().length)return;
if(!eventQueue.length)setTimeout(flushRecEvents,50);
eventQueue.push({eventType,...dimensions});
}
window.addEventListener('pagehide',flushRecEvents);
const cardMedia=work=>work.mediaType||work.type||'OTHER';
const dimensionsFor=id=>({mode,sourceMediaType:cardMedia(works[current]),targetMediaType:cardMedia(works[id])});
function markSeen(id){
if(seenCards.has(id))return;
seenCards.add(id);
queueRecEvent('impression',dimensionsFor(id));
}
function observeCards(){
observer?.disconnect();
if(!window.IntersectionObserver||document.hidden)return;
observer=new IntersectionObserver(entries=>{
for(const {target,intersectionRatio} of entries){
if(!target.isConnected||document.hidden||intersectionRatio<0.5)continue;
markSeen(target.dataset.recommendation);
observer.unobserve(target);
}
},{threshold:0.5});
for(const card of document.querySelectorAll('#recommendations [data-recommendation]'))observer.observe(card);
}
document.addEventListener('visibilitychange',()=>{
if(document.hidden)flushRecEvents();
else observeCards();
});
async function openRecommendation(card){
const id=card.dataset.recommendation;
if(!works[id]||current===id||card.disabled)return;
card.disabled=true;
const dimensions=dimensionsFor(id);
markSeen(id);
queueRecEvent('click',dimensions);
const origin={mode,sourceMediaType:dimensions.sourceMediaType,fromWorkId:current};
await selectWork(id,{origin});
if(current===id&&arrival===origin)queueRecEvent('open',dimensions);
}

let reasonCardJob;
function loadReasonCards(){return reasonCardJob ||= import('/reason-cards.js?v=8').catch(error=>{reasonCardJob=null;throw error})}
async function renderRecs(){
window.facetAF?.(0);
const box=$('#recommendations'), selected=current, tabId=mode, key=`${current}:${mode}`;
observer?.disconnect();
if(observationKey!==key){observationKey=key;seenCards.clear()}
const scope=mode==='discovery'?'discovery':'featured';
const tab=$('#modeTabs [aria-selected="true"]');
$('#connectionIntro').textContent=tab.dataset.intro;
box.setAttribute('aria-labelledby',tab.id);
if(!navReady||!$('#archiveView').hidden||(!authResolved&&(authSession?.access_token||readStoredAuth()?.access_token))||(authUser&&!archiveReady&&!archiveError)){recAbort?.abort();box.setAttribute('aria-busy','true');box.innerHTML='<p class="recommendation-loading">내 취향을 불러오는 중…</p>';return;}
recAbort?.abort();
recAbort=new AbortController();const signal=recAbort.signal;
const cached=deckCache.get(key);
if(cached?.length&&cached.every(canSuggest)){try{await paintDeck(cached,signal)}catch{if(!signal.aborted)box.textContent='추천 화면을 불러오지 못했습니다. 다시 시도해 주세요.'}finally{if(!signal.aborted)box.setAttribute('aria-busy','false')}return;}
paintPosterOrbit(works[selected]);
box.setAttribute('aria-busy','true');
box.innerHTML='<p class="recommendation-loading">작품을 찾는 중…</p>';
try {
const ctx=await navContext(signal);if(!ctx)return;
const trail=ctx.trail,own=trail.filter(e=>e.key.slice(0,e.key.lastIndexOf(':'))===selected);
const shown=own.slice(-18).map(e=>e.title);
// Only actual previously presented decks of this source establish
// mode history; no synthetic exposure, user account, or fake save.
const priorModes=[...new Set(own.map(e=>e.key.slice(e.key.lastIndexOf(':')+1)).filter(m=>['discovery','story','mood','idea','visual','deep'].includes(m)))];
const rest=trail.filter(e=>!own.includes(e)).map(e=>e.title);
const rs=trail.map(e=>[e.title,e.reason]);
const response=await fetch('/api/recommendations',{
method:'POST',headers:{'content-type':'application/json'},signal,
body:JSON.stringify({modePreview,work:{...works[selected],id:selected},mode:scope==='discovery'?'deep':tabId,scope,recent:ctx.recent,shown,exposed:rest,previousReasons:rs,priorModes,continuityReservations:trail.map(e=>e.continuityReservation).filter(Boolean).slice(-18),...window.trial?.payload()})
});
const data=await response.json();
if(!response.ok)throw new Error(data.error);
if(signal.aborted || selected!==current || tabId!==mode)return;
if(window.trial?.active())window.trial.summary(data.trial);
const items=[];
for(const item of data.items||[])if(items.length<3&&canSuggest(item)&&!items.some(work=>cardKey(work.title)===cardKey(item.title)))items.push(item);

if(items.length===3||modePreview&&/^(deep|visual)$/.test(mode))deckCache.set(key,items);
const persisted=items.filter(item=>item.persisted);
connectionGraph=[...persisted,...connectionGraph.filter(x=>!persisted.some(y=>y.fromWorkId===x.fromWorkId&&y.id===x.id&&String(y.mode).split(':')[0]===String(x.mode).split(':')[0]))];
await paintDeck(items,signal);
if(signal.aborted)return;
if(!items.length)box.textContent=mode==='visual'?'이 판본은 비교할 화면 구성이나 연출 근거가 아직 부족해요. 다른 탭을 살펴보세요.':'지금 이 관점으로 추천할 근거가 충분한 작품이 없어요.';
} catch(error) {
if(!signal.aborted){if(window.trial?.active())window.trial.summary({unavailable:true});let rescue=[];if(!modePreview&&!authUser&&!window.trial?.activeWorks().length&&scope==='featured')try{rescue=(await import('/reason-evidence.js?v=3')).fallbackDeck(selected,tabId,await instantJob,withWorkReference,canSuggest,hasWorkRecognition).filter(w=>!recTrail.some(e=>cardKey(e.title)===cardKey(w.title)))}catch{}if(signal.aborted)return;if(rescue.length)try{await paintDeck(rescue.slice(0,3),signal)}catch{if(!signal.aborted)box.textContent='추천 화면을 불러오지 못했습니다.'}else box.textContent='연결 작품을 불러오지 못했습니다. 다시 시도해 주세요.';}
} finally {
if(!signal.aborted)box.setAttribute('aria-busy','false');
}
}
async function paintDeck(items,signal){
const {renderRecCard}=await loadReasonCards();if(signal.aborted)return;
noteDeck(`${current}:${mode}`,items);
const intro=$('#modeTabs [aria-selected="true"]').dataset.intro;
$('#connectionIntro').textContent=items.some(w=>w.archiveMatch)
?intro+(window.trial?.active()?' · 임시 성좌에서 좋아한 작품의 특징도 반영했어요.':' · 내 성좌에서 별점 4점 이상을 준 작품의 특징도 반영했어요.') : intro;
items.forEach(({archiveMatch,personalization,continuityReservation,...w})=>works[w.id]={...works[w.id],...w});
paintPosterOrbit(works[current],items);$('#recommendations').innerHTML=items.length?items.map(renderRecCard).join(''):'<div class="recommendation-loading">이 모드에서 충분히 닮은 작품을 찾지 못했습니다.</div>';observeCards();window.facetAF?.(1)}
async function sendRecommendationFeedback(button){if(window.trial?.feedback(button))return;const value=Number(button.dataset.feedback),card=button.closest('.rec-card');let sharedTags=[];try{sharedTags=JSON.parse(button.dataset.shared||'[]')}catch{}button.disabled=true;try{const r=await fetch('/api/recommendation-feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fromWorkId:button.dataset.from,toWorkId:button.dataset.to,mode:button.dataset.mode,value,sharedTags,discovery:mode==='discovery',sourceMediaType:button.dataset.sourceMedia,targetMediaType:button.dataset.targetMedia})}),data=await r.json();if(!r.ok)throw new Error(data.error||'feedback');if(value===-1){
hiddenTitles.add(cardKey(works[button.dataset.to].title));
window.facetAF?.(1);
const key=`${current}:${mode}`, visible=deckCache.get(key);
for(const [cachedKey,items] of deckCache){
if(items.some(item=>!canSuggest(item)))deckCache.delete(cachedKey);
}
card.remove();
paintPosterOrbit(works[current],visible?.filter(canSuggest));
if(!$('#recommendations .rec-card'))renderRecs();
toast('추천을 숨겼어요.');
}else{navReset();deckCache.clear();button.classList.add('selected');toast(data.learnedTags?'이 취향의 결을 다음 추천에 반영할게요.':'좋은 연결로 기억했어요.')}}catch(error){button.disabled=false;toast(error.message||'반응을 저장하지 못했습니다.')}}
async function selectWork(id,{scrollToDetails=true,origin=null,restore=null}={}){
if(!Object.hasOwn(works,id))return;
const turn=++navigationTurn;
window.facetAF?.(0);
setSearchOpen(false);
recAbort?.abort();deckCache.clear();
if(restore){recentTitles=[];recTrail.length=0;}
else if(id!==current)recentTitles=origin||!scrollToDetails?[...recentTitles,works[current].title].slice(-10):[];
arrival=origin;
if(id!==current)$('#workDetails').open=true;
current=id;
mode=restore?.mode||'deep';
$$('#modeTabs button').forEach(b=>{
const active=b.dataset.mode===mode;
b.classList.toggle('active',active);
b.setAttribute('aria-selected',String(active));
});
const selected=works[id],reviewed=selected.searchIdentityVerifiedAE?selected:withWorkReference(selected,selected.searchOnly?[selected]:instantReferences);
if(selected.searchIdentityVerifiedAE||reviewed.reviewedPosterUrl)works[id]=reviewed;
else{
const refs=await loadWorkReferences();
if(current!==id||turn!==navigationTurn)return;
works[id]=withWorkReference(works[id],refs);
}
showView(restore?.view||'discover',{restore:true,render:false});
saveWorkLocation(!!restore);
renderWork();
$('#searchInput').value='';
if(scrollToDetails)$('#workSection').scrollIntoView({
behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'
});
}
function toast(msg){const t=$('#toast');clearTimeout(toastTimer);t.textContent=msg;t.classList.add('show');toastTimer=setTimeout(()=>t.classList.remove('show'),2200)}
function paintPreferenceSignals(){const box=$('#preferenceSignals');if(!box)return;const tags=tasteProfile.learnedTags||[];box.innerHTML=tags.length?`<div class="preference-title"><span>추천에서 학습한 취향</span><small>${Number(tasteProfile.feedbackCount)||0}개의 반응</small></div><div class="preference-tags">${tags.map(item=>`<span class="${item.sentiment==='more'?'more':'less'}">${item.sentiment==='more'?'＋':'−'} #${esc(item.tag)}</span>`).join('')}</div>`:'<p>추천에 반응하면 개인화된 취향 신호가 여기에 쌓입니다.</p>'}
function paintBridgeWork(){const box=$('#bridgeWork');if(!box)return;const items=archive.filter(id=>works[id]);if(!items.length){box.innerHTML='<p>작품을 저장하면 성좌의 핵심 다리를 분석합니다.</p>';return}const ranked=items.map(id=>{const graphLinks=connectionGraph.filter(edge=>edge.fromWorkId===id||edge.id===id).length,vectorLinks=similarityEdges.filter(edge=>edge.sourceId===id||edge.targetId===id).length,profile=bridgeProfile(works[id]);return{id,profile,links:graphLinks+vectorLinks,total:profile.score+(graphLinks+vectorLinks)*4}}).sort((a,b)=>b.total-a.total),best=ranked[0],w=works[best.id];box.innerHTML=`<div class="bridge-work-title"><span>성좌의 핵심 다리</span><strong>${best.profile.score}</strong></div><h4>${esc(w.title)}</h4><p>${esc(best.profile.context)}</p><small>${best.links}개의 성좌 연결 · ${best.profile.awards.length?best.profile.awards.map(esc).join(' · '):'메타데이터 기반 분석'}</small>`}
async function loadTasteProfile(){const owner=authUser;try{const r=await fetch('/api/taste-profile'),data=await r.json();if(owner===authUser&&r.ok){tasteProfile=data;$('#tasteStatement').textContent=data.statement;paintPreferenceSignals()}}catch{}}
async function loadSimilarities(){const owner=authUser;try{const r=await fetch('/api/taste-similarities'),data=await r.json();if(owner===authUser)similarityEdges=r.ok?data.edges||[]:[]}catch{if(owner===authUser)similarityEdges=[]}}
async function loadConnections(){const owner=authUser;try{const r=await fetch('/api/connections'),data=await r.json();if(owner!==authUser)return;connectionGraph=r.ok?(data.items||[]).filter(w=>w.mode!=='archive'):[];connectionGraph.forEach(w=>works[w.id]={...w,...works[w.id]})}catch{if(owner===authUser)connectionGraph=[]}}
let graphTurn=0,graphLoading=false,meaningJob;
function openMeaning(){meaningJob||=import('/archive-meaning.js?v=2').catch(()=>{meaningJob=null});void meaningJob.then(()=>window.archiveMeaning?.sync())}
async function loadConstellationGraph(){const owner=authUser,turn=++graphTurn,key=archive.join('|');graphLoading=true;window.archiveMeaning?.sync();try{const r=await fetch('/api/constellation'),data=await r.json();if(owner!==authUser||turn!==graphTurn||key!==archive.join('|'))return null;if(!r.ok)throw new Error(data.error||'constellation');constellationGraph={...data,archiveKey:key};(data.nodes||[]).forEach(w=>works[w.id]={...w,...works[w.id]});similarityEdges=(data.edges||[]).map(edge=>({sourceId:edge.sourceId,targetId:edge.targetId,similarity:edge.score}));return data}catch{if(owner===authUser&&turn===graphTurn){constellationGraph=null;await loadSimilarities()}return null}finally{if(owner===authUser&&turn===graphTurn){graphLoading=false;window.archiveMeaning?.sync()}}}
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
  if(!authUser&&!window.trial)await import('/guest-trial.js?v=4').catch(()=>{});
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
let navigationTurn=0,navReady=false;
const navContexts=new Map(),navStorage='taste-nav-v1';
let exactSearchEditionJobAE;
const verifiedSearchEditionsAE=()=>exactSearchEditionJobAE||=(Promise.all(['/search-editions-AE.json?v=1','/search-editions-CL.json?v=1'].map(url=>fetch(url).then(r=>r.ok?r.json():[]).catch(()=>[]))).then(([ae,cl])=>{const ids=new Set(cl.map(x=>x.record?.id));return [...ae.filter(x=>!ids.has(x.record?.id)),...cl]}));
let navSalt;
function navSession(){
if(!navSalt){try{navSalt=sessionStorage.getItem(navStorage)||crypto.randomUUID();sessionStorage.setItem(navStorage,navSalt)}catch{navSalt=crypto.randomUUID()}}
return navSalt;
}
function navReset(){navSalt=null;navContexts.clear();try{sessionStorage.removeItem(navStorage);sessionStorage.removeItem(navStorage+'-hidden')}catch{}}
function navHide(){try{sessionStorage.setItem(navStorage+'-hidden',JSON.stringify([...hiddenTitles].slice(-30)))}catch{}}
function navUnhide(){if(!authUser)try{for(const t of JSON.parse(sessionStorage.getItem(navStorage+'-hidden')||'[]').slice(-30))if(typeof t==='string'&&t.length<=240)hiddenTitles.add(t)}catch{}}
const routeKey=u=>u.pathname+u.search, navState=()=>history.state?.v===1&&history.state.path===routeKey(new URL(location.href))?history.state:null;
const navStrings=(a,n,m=240)=>Array.isArray(a)?a.slice(-n).filter(t=>typeof t==='string'&&t.length<=m):[];
function publicContinuityReservationR6(v){const core=['receipt','source','mode','target','targetTitle','displaced','displacedTitle','displacedToken'],modern=['sourceEdition','sourceCreator','targetToken'];if(!v||typeof v!=='object'||!core.every(k=>typeof v[k]==='string'&&v[k].length>0&&v[k].length<=240)||!['discovery','story','mood','idea','visual','deep'].includes(v.mode)||!/^rk1:[0-9a-f]+:[0-9a-f]+:[0-9]+$/.test(v.displacedToken))return null;const hasModern=modern.some(k=>Object.hasOwn(v,k));if(hasModern&&(!modern.every(k=>typeof v[k]==='string'&&v[k].length>0&&v[k].length<=240)||!/^rk1:[0-9a-f]+:[0-9a-f]+:[0-9]+$/.test(v.targetToken)))return null;if(!hasModern&&!v.receipt.startsWith('R5-development-only:'))return null;return Object.fromEntries([...core,...(hasModern?modern:[])].map(k=>[k,v[k]]));}
function publicTrail(a,opaque=false){return Array.isArray(a)?a.slice(-90).filter(e=>e&&typeof e.key==='string'&&e.key.length<=520&&typeof e.title==='string'&&e.title.length<=240).map(e=>({key:e.key,title:e.title,reason:typeof e.reason==='string'&&e.reason.length<=500&&(!opaque||modePreview||/^rk1:[0-9a-f]+:[0-9a-f]+:[0-9]+$/.test(e.reason))?e.reason:'',...(publicContinuityReservationR6(e.continuityReservation)?{continuityReservation:publicContinuityReservationR6(e.continuityReservation)}:{})})):[]}
async function navScope(){
const saved=archive.map(id=>[id,works[id]?.rating,works[id]?.archiveState]).sort(),trial=(window.trial?.activeWorks()||[]).map(w=>w.id).sort();
const key=JSON.stringify([navSession(),authUser?.id||authUser?.email||'guest',saved,trial,[...hiddenTitles].sort()]);
const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function navContext(signal){
const state=navState(),scope=await navScope();if(signal.aborted||state?.entry!==navState()?.entry)return false;
const old=navContexts.get(state?.entry)||state?.context,modeKey='mode:'+current+':'+mode,prior=navContexts.get(modeKey);
if(old?.scope===scope){recentTitles=navStrings(old.recent,10);recTrail.splice(0,recTrail.length,...publicTrail(old.trail));}
else if(old){recentTitles=[];recTrail.length=0;}
const ctx=!old&&prior?.scope===scope&&JSON.stringify(prior.recent)===JSON.stringify(recentTitles)?prior:{scope,recent:navStrings(recentTitles,10),trail:publicTrail(recTrail)};
if(state){navContexts.set(state.entry,ctx);navContexts.set(modeKey,ctx);while(navContexts.size>48)navContexts.delete(navContexts.keys().next().value);history.replaceState({...state,context:{...ctx,trail:publicTrail(ctx.trail,true)}},'');}
return ctx;
}
function localReference(item){
item=publicReference(item);
const key=[item.title,item.originalTitle].filter(Boolean).map(referenceKey).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0];
const edition=['MANGA','BOOK'].includes(item.mediaType)?'series':item.year;
return {...item,id:item.id||['catalog',item.mediaType.toLowerCase(),key,edition].join(':'),source:item.source||'검수 카탈로그'};
}
function navigationSnapshot(work){
const fields=['id','externalId','canonicalKey','title','originalTitle','mediaType','type',
'year','creator','editionLabel','source','posterUrl','reviewedPosterUrl','description','editorialIntro','tags','recognition','searchIdentityVerifiedAE','searchOnly','directOnly','evidenceUrl'];
const snapshot=Object.fromEntries(fields.filter(key=>Object.hasOwn(work,key)).map(key=>[key,work[key]]));
return JSON.stringify(snapshot).length<=32768?snapshot:null;
}
function saveWorkLocation(replace,{view=$('#archiveView').hidden?'discover':'archive',keep=false}={}){
const work=works[current],url=new URL(location.href),old=navState();if(url.searchParams.has('auth'))return;
if(!replace){const params=new URLSearchParams({work:current,title:work.title,media:cardMedia(work)});if(work.year)params.set('year',work.year);if(work.searchIdentityVerifiedAE&&work.editionLabel)params.set('edition',work.editionLabel);if(mode!=='deep')params.set('mode',mode);if(view==='archive')params.set('view','archive');if(modePreview)params.set('modePreview','130');url.search=params;}
const same=routeKey(url)===routeKey(new URL(location.href)),previous=replace||same||keep?old:null;
const state={v:1,path:routeKey(url),entry:(replace||same)&&old?.entry||crypto.randomUUID(),work:navigationSnapshot(work),origin:arrival,context:previous?.context||null};
if(keep&&old&&navContexts.has(old.entry))navContexts.set(state.entry,navContexts.get(old.entry));
history[replace||same?'replaceState':'pushState'](state,'',url);
document.title=view==='archive'?'내 성좌 · 취향 성좌':url.searchParams.has('work')?work.title+' · 취향 성좌':'취향 성좌';
}
// These are exact editions with reviewed covers and three real CO opening cards.
// Select the medium before the work; never learn from or score this random draw.
const homeEditions=new Set([
'FILM|2016|컨택트','FILM|1984|아마데우스','FILM|2019|작은 아씨들','FILM|1997|가타카','FILM|2022|에브리씽 에브리웨어 올 앳 원스',
'BOOK|2005|나를 보내지 마','BOOK|1949|1984','BOOK|1847|제인 에어','BOOK|1969|어둠의 왼손',
'MANGA|2001|강철의 연금술사','MANGA|1990|슬램덩크','MANGA|2003|플루토','MANGA|1982|바람계곡의 나우시카','MANGA|2000|NANA',
'ANIME|2001|센과 치히로의 행방불명','ANIME|2006|시간을 달리는 소녀','ANIME|2014|핑퐁','ANIME|1995|신세기 에반게리온','ANIME|2023|장송의 프리렌'
]);
const homeKey=w=>w&&[cardMedia(w),w.year,w.title].join('|');
const homeStorage='taste-home-edition-v1';
function homeRead(tab){try{return (tab?sessionStorage:localStorage).getItem(homeStorage)}catch{return null}}
function homeWrite(tab,value){try{(tab?sessionStorage:localStorage).setItem(homeStorage,value)}catch{}}
function chooseHomeEdition(refs,previous,session,last,random=Math.random){
const pool=refs.filter(w=>homeEditions.has(homeKey(w))&&w.posterUrl&&w.creator&&!w.directOnly&&!w.searchOnly&&!w.adult&&w.catalogStatus!=='quarantined'&&!hiddenTitles.has(cardKey(w.title)));
const existing=[previous,session].map(k=>pool.find(w=>homeKey(w)===k)).find(Boolean);
if(existing)return existing;
let choices=pool.filter(w=>!alreadyArchived(w));if(!choices.length)choices=pool;
if(choices.length>1)choices=choices.filter(w=>homeKey(w)!==last);
const groups=new Map();for(const w of choices){if(!groups.has(w.mediaType))groups.set(w.mediaType,[]);groups.get(w.mediaType).push(w)}
const pick=a=>a[Math.floor(random()*a.length)];return groups.size?pick(pick([...groups.values()])):null;
}
async function restoreWorkLocation(){
setSearchOpen(false);
$('#searchInput').value='';
const turn=++navigationTurn;recAbort?.abort();deckCache.clear();
const params=new URLSearchParams(location.search),requestedId=params.get('work');
const title=params.get('title'),media=params.get('media'),year=params.get('year'),edition=params.get('edition');
const mode=Array.from(document.querySelectorAll('#modeTabs button')).find(b=>b.dataset.mode===params.get('mode'))?.dataset.mode||'deep';
const state=navState()||{},view=params.get('view')==='archive'?'archive':'discover',trusted=state.context?.scope===await navScope();if(turn!==navigationTurn)return;
if(!params.has('work')){
const refs=await instantJob;if(turn!==navigationTurn)return;
const previous=homeKey(state.work),session=homeRead(true),chosen=chooseHomeEdition(refs,previous,session,homeRead(false));
if(!chosen){if(view==='archive')showView(view,{restore:true});else{$('#workTitle').textContent='작품을 검색해 시작해 보세요.';$('#saveBtn').disabled=true;}return;}
const key=homeKey(chosen),known=['evangelion','parasite','her'].find(id=>homeKey(works[id])===key);
const seed=localReference(chosen),id=known||seed.id;works[id]={...seed,...works[id],id};
homeWrite(true,key);if(key!==previous&&key!==session)homeWrite(false,key);
await selectWork(id,{scrollToDetails:false,restore:{mode,view},origin:trusted?state.origin:null});if(!new URLSearchParams(location.search).has('work'))scrollTo(0,0);return;
}
const matches=w=>(!media||cardMedia(w)===media)&&(!year||Number(w.year)===Number(year))&&
(!title||[w.title,w.originalTitle,...(w.aliases||[])].some(name=>name&&referenceKey(name)===referenceKey(title)))&&(!edition||w.editionLabel===edition);
let workId=Object.keys(works).find(key=>key===requestedId);
// Refresh only independently corrected exact IDs, including pre-CL shared
// links and same-session snapshots. Never replace another similarly named edition.
if(['wikidata:Q18685033','local:isbn:9781682334508','wikidata:Q13511909','tmdb:movie:947','tmdb:tv:27660'].includes(requestedId)){
 const rec=await verifiedSearchEditionsAE();if(turn!==navigationTurn)return;
 const current=rec.filter(x=>x.record?.searchIdentityVerifiedAE&&x.record.id===requestedId&&matches(x.record));
 if(current.length===1){works[requestedId]={...works[requestedId],...current[0].record};workId=requestedId;}
}
if(workId&&edition&&!matches(works[workId]))workId=null;
if(!workId&&requestedId.length<=500&&(!title||title.length<=500)){
const saved=trusted&&state.work;
if(saved?.id===requestedId&&saved.title===title&&cardMedia(saved)===media&&String(saved.year||'')===(year||'')){
works[saved.id]=saved;
return selectWork(saved.id,{scrollToDetails:view==='discover',restore:{mode,view},origin:trusted?state.origin:null});
}
const byIdentity=references=>references.filter(w=>w.posterUrl&&w.catalogStatus!=='quarantined'&&matches(w)).map(localReference)
.filter(w=>w.id===requestedId||w.providerId===requestedId||(year&&title&&media&&w.legacyId===requestedId));
const recovery=await verifiedSearchEditionsAE();if(turn!==navigationTurn)return;
let exact=recovery.filter(x=>x.record?.searchIdentityVerifiedAE&&x.record.id===requestedId&&matches(x.record)).map(x=>x.record);
if(!exact.length)exact=byIdentity(instantReferences);
if(!exact.length)exact=byIdentity(await instantJob);
if(!exact.length)exact=byIdentity(await loadWorkReferences());
if(turn!==navigationTurn)return;
let match=null;
if(exact.length===1){
const record=exact[0];
match=record.id===requestedId?record:{...record,id:record.providerId};
}
if(!match&&title&&media)try{match=await (await import('/navigation-aliases-av1.js?v=1')).resolveAV1(requestedId,title,media,year,edition,{matches,localReference,referenceKey,loadWorkReferences});}catch{}
if(turn!==navigationTurn)return;
if(match){
workId=match.id;
works[match.id]={...works[match.id],...match};
}
}
if(turn!==navigationTurn)return;
if(!workId||(params.has('work')&&!matches(works[workId]))){
toast('해당 작품을 찾지 못했습니다. 제목을 다시 검색해 주세요.');
if(view==='archive')showView(view,{restore:true});else if($('#discoverView').hidden)showView('discover',{restore:true});else renderWork();return;
}
await selectWork(workId,{scrollToDetails:view==='discover',restore:{mode,view},origin:trusted?state.origin:null});
}
window.addEventListener('popstate',()=>{if(navReady)void restoreWorkLocation()});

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
// Legacy-design CH: the poster nebula and editorial quotation stay in their original hero/work positions at every viewport.
// Restore the intended route before painting a work, including on authenticated startup.
initializeAuth().then(async()=>{
authResolved=true;
if(authUser){recTrail.length=0;invalidateRecommendations();}
await import('/guest-trial.js?v=4').catch(()=>{});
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
