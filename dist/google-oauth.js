const GOOGLE_VERIFIER_KEY = 'taste-constellation.google-pkce';
const googleCallbackUrl = () => `${location.origin}/?auth=google`;

export async function startGoogleSignIn(config) {
  const verifier = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2,'0')).join('');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replaceAll('=','').replaceAll('+','-').replaceAll('/','_');
  const url = new URL(`${config.supabaseUrl}/auth/v1/authorize`);
  url.search = new URLSearchParams({
    provider:'google', redirect_to:googleCallbackUrl(), code_challenge:challenge, code_challenge_method:'s256', prompt:'select_account'
  });
  sessionStorage.setItem(GOOGLE_VERIFIER_KEY,verifier);
  location.assign(url.href);
}

export async function exchangeGoogleCallback(loadAuthConfig) {
  const url = new URL(location.href);
  if (url.searchParams.get('auth') !== 'google') return;
  const code = url.searchParams.get('code');
  const verifier = sessionStorage.getItem(GOOGLE_VERIFIER_KEY);
  sessionStorage.removeItem(GOOGLE_VERIFIER_KEY);
  for (const key of ['auth','code','error','error_code','error_description']) url.searchParams.delete(key);
  url.hash = '';
  history.replaceState(null,'',url.pathname+url.search);
  if (!code || !verifier) throw new Error('Google 로그인 요청을 다시 시작해 주세요.');
  const config = await loadAuthConfig();
  const response = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=pkce`, {
    method:'POST',headers:{apikey:config.publishableKey,'content-type':'application/json'},
    body:JSON.stringify({auth_code:code,code_verifier:verifier})
  });
  const session = await response.json();
  if (!response.ok || !session.access_token || !session.refresh_token) throw new Error('Google 로그인을 완료하지 못했어요. 다시 시도해 주세요.');
  const {access_token,refresh_token,expires_at,expires_in} = session;
  return {access_token,refresh_token,expires_at:expires_at||Math.floor(Date.now()/1000)+(Number(expires_in)||3600)};
}

export async function updateLoginOptions(loadAuthConfig) {
  const button = document.querySelector('#authGoogle');
  const email = document.querySelector('#authEmailFields');
  const message = document.querySelector('#authMessage');
  try {
    const config = await loadAuthConfig();
    const response = await fetch(`${config.supabaseUrl}/auth/v1/settings`,{headers:{apikey:config.publishableKey},signal:AbortSignal.timeout(4000)});
    const settings = response.ok ? await response.json() : {};
    button.hidden = settings.external?.google !== true;
  } catch {
    button.hidden = true;
  }
  email.hidden = !button.hidden;
  message.textContent = button.hidden ? '이메일로 일회용 인증 코드를 받아 입력해 주세요.' : 'Google 계정으로 로그인해 주세요.';
  if (document.querySelector('#authDialog').open) (button.hidden ? document.querySelector('#authEmail') : button).focus();
}
