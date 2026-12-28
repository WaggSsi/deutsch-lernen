// Offline cache for the web (PWA) version. Not used inside the native app.
const CACHE='dlsf-30f405cad2';
const FILES=['./', 'LICENSE-fluent-emoji.txt', 'app.js', 'bilder.json', 'brezi.js', 'engine.js', 'firebase-config.js', 'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2', 'fonts/inter-latin-700-normal.woff2', 'fonts/inter-latin-ext-400-normal.woff2', 'fonts/inter-latin-ext-500-normal.woff2', 'fonts/inter-latin-ext-600-normal.woff2', 'fonts/inter-latin-ext-700-normal.woff2', 'fonts/inter-vietnamese-400-normal.woff2', 'fonts/inter-vietnamese-500-normal.woff2', 'fonts/inter-vietnamese-600-normal.woff2', 'fonts/inter-vietnamese-700-normal.woff2', 'fonts/inter.css', 'grammar.json', 'grammatik.js', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'index.html', 'karten.js', 'ki.js', 'lernplan.js', 'lessons.json', 'manifest.webmanifest', 'native.css', 'native.js', 'react-dom.production.min.js', 'react.production.min.js', 'style.css', 'sync.js', 'units.json', 'update.js', 'wortschatz.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  const old=(await caches.keys()).filter(k=>k!==CACHE);
  await Promise.all(old.map(k=>caches.delete(k)));await self.clients.claim();
  if(old.length)await Promise.all((await self.clients.matchAll({type:'window'})).map(tell));
})());});
// Open pages still show the old version. A page that knows this message reloads itself or offers to;
// pages from before that was added do not answer and are reloaded here. The reload is not waited for:
// it is answered by this worker, which has to finish activating first.
const tell=c=>new Promise(ok=>{const m=new MessageChannel(),t=setTimeout(()=>{const u=new URL(c.url);u.search='?neu='+CACHE.slice(5);ok();c.navigate(u.href).catch(()=>{});},1500);m.port1.onmessage=()=>{clearTimeout(t);ok();};c.postMessage('new-version',[m.port2]);});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));});
