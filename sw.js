const C='repeat-player-v32';
const FILES=['./','index.html','jszip.min.js','manifest.json','icon-192.png','icon-512.png','pen.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
// network first (so updates show up), fall back to cache when offline.
// One copy per page: ?v=... is ignored, so an older copy can never come back.
const HOSTS=[self.location.origin,'https://fonts.googleapis.com','https://fonts.gstatic.com'];
self.addEventListener('fetch',e=>{ const u=new URL(e.request.url);
  if(e.request.method!=='GET'||!HOSTS.includes(u.origin)) return; // Drive etc. go straight to the network
  let key=e.request;
  if(u.origin===self.location.origin){u.search='';u.hash='';key=u.href;}
  e.respondWith(fetch(e.request).then(r=>{if(r.ok||r.type==='opaque'){const cp=r.clone();caches.open(C).then(c=>c.put(key,cp));}return r;}).catch(()=>caches.match(key,{ignoreSearch:u.origin===self.location.origin})));});
