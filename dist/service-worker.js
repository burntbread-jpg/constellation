const CACHE='taste-constellation-shell-v122';
const SHELL=['/','/index.html','/privacy.html','/styles.css?v=3','/live-search.css','/archive.css?v=53','/constellation-map.css?v=1','/archive-portability.js?v=1','/pwa.css?v=45','/accessibility.css?v=45','/metadata.css?v=84','/ai-ab.css?v=1','/poster-nebula.css?v=2','/app.js?v=122','/ai-ab.js?v=7','/taste-note.css?v=1','/search-catalog.json?v=3','/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(()=>caches.match('/index.html')));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy))}
    return response;
  })));
});
