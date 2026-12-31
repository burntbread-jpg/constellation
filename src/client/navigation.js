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
// @internal A title lookup can miss an edition.
// @internal Keep only public work metadata in this history entry, never archive notes or account data.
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
// @internal A link may select an existing entry; only validated records supply a registration key.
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
// @internal Fresh links lack history.state. Resolve only an exact ID or a documented provider alias.
// @internal Never silently replace a missing ID with another work from the same title and year.
const byIdentity=references=>references.filter(w=>w.posterUrl&&w.catalogStatus!=='quarantined'&&matches(w)).map(localReference)
.filter(w=>w.id===requestedId||w.providerId===requestedId||(year&&title&&media&&w.legacyId===requestedId));
const recovery=await verifiedSearchEditionsAE();if(turn!==navigationTurn)return;
let exact=recovery.filter(x=>x.record?.searchIdentityVerifiedAE&&x.record.id===requestedId&&matches(x.record)).map(x=>x.record);
if(!exact.length)exact=byIdentity(instantReferences);
if(!exact.length)exact=byIdentity(await instantJob);
// @internal A previously shared work may have a cover, but still lack a verified credit or review.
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
