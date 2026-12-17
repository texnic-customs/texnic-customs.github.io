const version='asis-iphone-2.0.0-2';
const shell=['./','./index.html','./style.css','./app.js','./draw.js','./library.js','./display.ttf','./text.ttf','./mark.svg','./icon.png','./app.webmanifest'];
const allowed=new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('asis-iphone-') && name!==version)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  url.search='';
  if(event.request.method!=='GET'||!allowed.has(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    return (await cache.match(url.href))||fetch(event.request);
  })());
});

