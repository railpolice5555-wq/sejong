/* 설치한 앱이 빨리 열리도록 게임 파일을 담아 둔다. 새 파일이 있으면 늘 새것을 먼저 쓴다 */
const C="gj-1",KEEP=/^\/(three|i|r|s)\//,NO=/^\/(api|admin|ws|privacy|sw\.js)/;
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin||NO.test(u.pathname)||e.request.headers.has("range"))return;const key=u.origin+u.pathname;
 const net=()=>fetch(e.request).then(r=>{if(r.status===200){const c=r.clone();e.waitUntil(caches.open(C).then(a=>a.put(key,c)).catch(()=>{}));}return r;});
 e.respondWith(KEEP.test(u.pathname)?caches.match(key).then(r=>r||net()):net().catch(()=>caches.match(key).then(r=>r||Promise.reject(Error("offline")))));});
