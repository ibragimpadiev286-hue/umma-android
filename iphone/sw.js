'use strict';
const prefix='umma-iphone-v1-';
const cacheName=prefix+'2d15143cf4af575105';
const files=["apple-touch-icon.png", "umma.png", "index.html", "manifest.webmanifest", "flutter_bootstrap.js", "platform.js", "main.dart.js", "canvaskit/canvaskit.js", "canvaskit/canvaskit.wasm", "version.json", "assets/AssetManifest.bin", "assets/AssetManifest.bin.json", "assets/FontManifest.json", "assets/NOTICES", "assets/fonts/MaterialIcons-Regular.otf", "assets/shaders/ink_sparkle.frag", "assets/shaders/stretch_effect.frag", "assets/assets/adhkar_ru.json", "assets/assets/amiri_quran.ttf", "assets/assets/arabic_1825.json", "assets/assets/classical_quotes.json", "assets/assets/index.json", "assets/assets/knowledge.json", "assets/assets/learning_v76.json", "assets/assets/noto_naskh_arabic.ttf", "assets/assets/quran-uthmani.txt", "assets/assets/roboto-bold.ttf", "assets/assets/roboto-medium.ttf", "assets/assets/roboto-regular.ttf", "assets/assets/roboto_license.txt", "assets/assets/schedule.csv", "assets/assets/soft_reminder.wav", "assets/assets/umma.png", "assets/assets/notices/AMIRI_OFL.txt", "assets/assets/notices/NOTO_NASKH_OFL.txt"];
const base=self.registration.scope;
const known=new Set(files.map(path=>new URL(path,base).href));
self.addEventListener('install', event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(cacheName);
   const tasks=files.slice();
   async function load(){
     while(tasks.length){
       const url=new URL(tasks.shift(),base);
       const response=await fetch(url,{cache:'no-cache',credentials:'omit'});
       if(!response.ok || response.redirected) throw Error('Download unavailable');
       await cache.put(url.href,response);
     }
   }
   await Promise.all(Array.from({length:5},load));
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   const keys=await caches.keys();
   await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)));
   await self.clients.claim();
 })());
});
self.addEventListener('message',e=>{
 if(e.data==='cached' && e.ports[0])e.waitUntil((async()=>{
   const cache=await caches.open(cacheName);
   const all=new Set((await cache.keys()).map(x=>x.url));
   e.ports[0].postMessage([...known].every(url=>all.has(url)));
 })());
});
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.method!=='GET'||!r.url.startsWith(base))return;
 const u=new URL(r.url);u.search='';u.hash='';
 let key=u.href===base?base+'index.html':u.href;
 if(!known.has(key))return;
 event.respondWith((async()=>{
   const c=await caches.open(cacheName);
   const hit=await c.match(key);
   if(hit)return hit;
   const response=await fetch(r);
   if(response.ok && response.status===200 && !response.redirected)await c.put(key,response.clone());
   return response;
 })());
});