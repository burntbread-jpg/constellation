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
// @internal A shared storage change across accounts must discard the old in-memory deck
// @internal and archive. Rotating credentials within the same login is not a switch.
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
    // @internal A refresh started before logout must not revive or overwrite that login.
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
  // @internal The remote revoke may be slow or unavailable; local privacy does not wait.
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
