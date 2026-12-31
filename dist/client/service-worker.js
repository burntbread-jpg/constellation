const CACHE='taste-constellation-shell-v131.10';
const CACHE_PREFIX='taste-constellation-shell-';
const OFFLINE_DOCUMENTS=new Map([['/','/index.html'],['/index.html','/index.html'],['/privacy.html','/privacy.html']]);
const SHELL=['/','/index.html','/privacy.html','/styles.css?v=3','/live-search.css','/archive.css?v=57','/constellation-map.css?v=1','/archive-portability.js?v=1','/pwa.css?v=45','/accessibility.css?v=45','/metadata.css?v=87','/ai-ab.css?v=1','/poster-nebula.css?v=8','/app.js?v=131.10','/reason-evidence.js?v=3','/reason-cards.js?v=8','/guest-trial.js?v=4','/guest-trial.css?v=1','/archive-meaning.js?v=2','/archive-meaning.css?v=1','/ai-ab.js?v=9','/taste-note.css?v=1','/search-catalog.json?v=3','/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(async()=>{
      const documentPath=OFFLINE_DOCUMENTS.get(url.pathname);
      const cached=documentPath?await (await caches.open(CACHE)).match(documentPath):null;
      return cached||new Response('오프라인 상태입니다. 연결을 확인하고 다시 열어 주세요.',{
        status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}
      });
    }));
    return;
  }
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy))}
    return response;
  })));
});
