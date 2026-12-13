const AUTH_STORAGE_KEY='taste-constellation.supabase-session.v1';
const nativeFetch=window.fetch.bind(window);
let authConfig=null,authSession=null,authUser=null,authReadyPromise=null;
let canReviewMetadata=false;

function readStoredAuth(){try{return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)||'null')}catch{return null}}
function writeStoredAuth(session){authSession=session?.access_token?session:null;if(authSession)localStorage.setItem(AUTH_STORAGE_KEY,JSON.stringify(authSession));else localStorage.removeItem(AUTH_STORAGE_KEY)}
async function startGoogleSignIn(){
  const {startGoogleSignIn} = await import('/google-oauth.js?v=1');
  await startGoogleSignIn(await loadAuthConfig());
}
async function exchangeGoogleCallback(){
  if(new URLSearchParams(location.search).get('auth')!=='google')return;
  const {exchangeGoogleCallback} = await import('/google-oauth.js?v=1');
  writeStoredAuth(await exchangeGoogleCallback(loadAuthConfig));
}
async function loadAuthConfig(){if(authConfig)return authConfig;const response=await nativeFetch('/api/auth-config',{headers:{accept:'application/json'}});if(!response.ok)throw new Error('로그인 설정을 불러오지 못했습니다.');authConfig=await response.json();return authConfig}
async function refreshAuthSession(){if(!authSession?.refresh_token)return null;const config=await loadAuthConfig(),response=await nativeFetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:config.publishableKey,'content-type':'application/json'},body:JSON.stringify({refresh_token:authSession.refresh_token})});if(!response.ok){writeStoredAuth(null);return null}const data=await response.json();writeStoredAuth({...data,expires_at:Math.floor(Date.now()/1000)+(Number(data.expires_in)||3600)});return authSession}
async function validAccessToken(){if(!authSession)return null;if(Number(authSession.expires_at||0)>Math.floor(Date.now()/1000)+30)return authSession.access_token;return(await refreshAuthSession())?.access_token||null}
async function authenticatedFetch(input,init={}){const url=typeof input==='string'?new URL(input,location.origin):new URL(input.url,location.origin);if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return nativeFetch(input,init);const token=await validAccessToken(),headers=new Headers(init.headers||(typeof input!=='string'?input.headers:undefined));if(token)headers.set('authorization',`Bearer ${token}`);return nativeFetch(input,{...init,headers})}
window.fetch=authenticatedFetch;

function renderAuthState(){const button=document.querySelector('#authButton'),label=document.querySelector('#authLabel');if(!button)return;button.hidden=false;button.dataset.signedIn=authUser?'true':'false';label.textContent=authUser?.email||'로그인';button.title=authUser?`${authUser.email} · 로그아웃`:'로그인'}
function renderMetadataAccess(){
  document.querySelector('#metadataReviewBtn').hidden = !authUser || !canReviewMetadata;
}
async function loadAuthUser(){
  const token=await validAccessToken();
  const response=token?await authenticatedFetch('/api/auth-session'):null;
  if(response?.status===401)writeStoredAuth(null);
  const session=response?.ok?await response.json():null;
  authUser=session?.user||null;
  canReviewMetadata=session?.canReview===true;
  renderAuthState();
  renderMetadataAccess();
  return authUser;
}
async function initializeAuth(){if(authReadyPromise)return authReadyPromise;authReadyPromise=(async()=>{authSession=readStoredAuth();await exchangeGoogleCallback().catch(error=>toast(error.message));await loadAuthConfig();await loadAuthUser();return authUser})().catch(error=>{console.error('Auth initialization failed',error);renderAuthState();return null});return authReadyPromise}
async function requestEmailCode(email){
  const config=await loadAuthConfig();
  const url=new URL(`${config.supabaseUrl}/auth/v1/otp`);
  url.searchParams.set('redirect_to',`${location.origin}/`);
  const response=await nativeFetch(url,{method:'POST',headers:{apikey:config.publishableKey,'content-type':'application/json'},body:JSON.stringify({email,create_user:true})});
  if(response.status===429)throw new Error('메일 발송 한도에 도달했어요. 잠시 기다렸다가 다시 요청해 주세요.');
  if(!response.ok)throw new Error('인증 코드를 보내지 못했어요. 이메일 주소를 확인하고 다시 시도해 주세요.');
}
async function verifyEmailCode(email,code){
  const config=await loadAuthConfig();
  const response=await nativeFetch(`${config.supabaseUrl}/auth/v1/verify`,{method:'POST',headers:{apikey:config.publishableKey,'content-type':'application/json'},body:JSON.stringify({email,token:code,type:'email'})});
  const session=await response.json().catch(()=>null);
  if(response.status===429)throw new Error('확인 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.');
  if(!response.ok||!session?.access_token)throw new Error('코드가 맞지 않거나 만료됐어요. 가장 최근 코드로 다시 시도해 주세요.');
  writeStoredAuth({...session,expires_at:session.expires_at||Math.floor(Date.now()/1000)+(Number(session.expires_in)||3600)});
}
async function signOut(){const config=await loadAuthConfig(),token=authSession?.access_token;writeStoredAuth(null);authUser=null;canReviewMetadata=false;renderAuthState();renderMetadataAccess();if(token)await nativeFetch(`${config.supabaseUrl}/auth/v1/logout`,{method:'POST',headers:{apikey:config.publishableKey,authorization:`Bearer ${token}`}}).catch(()=>{});archive=[];recommendationCache.clear();hiddenRecommendations.clear();archiveReady=false;archiveError='로그인이 필요합니다.';document.querySelector('#archiveCount').textContent='0';renderWork();}
function openAuthDialog(){
  if(authUser){if(confirm(`${authUser.email} 계정에서 로그아웃할까요?`))signOut().then(()=>toast('로그아웃했습니다.'));return}
  document.querySelector('#authDialog').showModal();
  void import('/google-oauth.js?v=1').then(module=>module.updateLoginOptions(loadAuthConfig)).catch(()=>{});
}
