# Regenerates www/sw.js with the current file list and a content hash.
# Files are fetched past the HTTP cache: GitHub Pages lets browsers keep them for ten minutes,
# which could put old files into the cache of a new version.
import os, hashlib, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
files = sorted(os.path.relpath(os.path.join(d, f), root) for d, _, fs in os.walk(root) for f in fs)
files = [f for f in files if f != 'sw.js' and not f.startswith('cordova')]
h = hashlib.sha1(b''.join(open(os.path.join(root, f), 'rb').read() for f in files)).hexdigest()[:10]
open(os.path.join(root, 'sw.js'), 'w').write(f"""// Offline cache for the web (PWA) version. Not used inside the native app.
const CACHE='dlsf-{h}';
const FILES={['./'] + files!r};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{{cache:'reload'}})))).then(()=>self.skipWaiting()));}});
self.addEventListener('activate',e=>{{e.waitUntil((async()=>{{
  const old=(await caches.keys()).filter(k=>k!==CACHE);
  await Promise.all(old.map(k=>caches.delete(k)));await self.clients.claim();
  if(old.length)await Promise.all((await self.clients.matchAll({{type:'window'}})).map(tell));
}})());}});
// Open pages still show the old version. A page that knows this message reloads itself or offers to;
// pages from before that was added do not answer and are reloaded here. The reload is not waited for:
// it is answered by this worker, which has to finish activating first.
const tell=c=>new Promise(ok=>{{const m=new MessageChannel(),t=setTimeout(()=>{{const u=new URL(c.url);u.search='?neu='+CACHE.slice(5);ok();c.navigate(u.href).catch(()=>{{}});}},1500);m.port1.onmessage=()=>{{clearTimeout(t);ok();}};c.postMessage('new-version',[m.port2]);}});
self.addEventListener('fetch',e=>{{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request)));}});
""")
print('sw.js', len(files), 'files', h)
