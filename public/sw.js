const CACHE='aramnaplo-v2';
const ASSETS=['./','./index.html','./energy.js','./app.js','./common.css','./power.css','./logo.svg','./ejszaka.svg','./manifest.json','./icon-180.png','./icon-192.png','./icon-512.png','./manrope.woff2','./manrope-ext.woff2'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const id of await caches.keys())if(id.startsWith('aramnaplo-')&&id!==CACHE)await caches.delete(id);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const u=new URL(event.request.url);
  if(event.request.method!=='GET'||u.origin!==self.location.origin)return;
  const asset=ASSETS.find(path=>new URL(path,self.registration.scope).pathname===u.pathname);
  if(!asset)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(asset);
    // Minden kiadás teljes csomag. Csak az erőforrások kerülnek a gyorsítótárba.
    return cached||fetch(event.request);
  })());
});
