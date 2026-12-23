# Regenerates www/sw.js with the current file list and a content hash.
import os, hashlib, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
files = sorted(os.path.relpath(os.path.join(d, f), root) for d, _, fs in os.walk(root) for f in fs)
files = [f for f in files if f != 'sw.js' and not f.startswith('cordova')]
h = hashlib.sha1(b''.join(open(os.path.join(root, f), 'rb').read() for f in files)).hexdigest()[:10]
open(os.path.join(root, 'sw.js'), 'w').write(f"""// Offline cache for the web (PWA) version. Not used inside the native app.
const CACHE='dlsf-{h}';
const FILES={['./'] + files!r};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));}});
self.addEventListener('fetch',e=>{{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request)));}});
""")
print('sw.js', len(files), 'files', h)
