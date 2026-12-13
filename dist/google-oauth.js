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
