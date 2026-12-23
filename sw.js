// ImApp : s'ouvre même sans réseau ou avec un réseau faible.
// La page : réseau d'abord, mais si rien n'arrive en 3,5 s on ouvre la copie gardée (mise à jour en fond).
// Bibliothèques et fonds de carte : copie gardée d'abord.
const V = 'imapp-3.3.1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './zx/reader.js', './zx/zxing_reader.wasm'];
const WAIT = 3500;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('mt-') || k.startsWith('imapp-')) && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));

let trimming = false;
async function trimCache(c, max) { if (trimming) return; trimming = true; try { const ks = await c.keys(); for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]); } catch (e) {} finally { trimming = false; } }
const cacheFirst = (name, req, trim) => caches.open(name).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
  if (res.ok || res.type === 'opaque') c.put(req, res.clone()).then(() => trim && trimCache(c, trim)).catch(() => {});
  return res;
})));

function page(e) {
  const r = e.request;
  const net = fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)).catch(() => {}); } return res; });
  const saved = () => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match('./index.html') : undefined));
  e.waitUntil(net.catch(() => {}));
  return new Promise(resolve => {
    let done = false;
    const give = res => { if (!done && res) { done = true; clearTimeout(t); resolve(res); } };
    const t = setTimeout(() => saved().then(give), WAIT);
    net.then(give, () => saved().then(m => { give(m || Response.error()); }));
  });
}

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // lecteur de codes : copie gardée d'abord (il ne change qu'avec une nouvelle version)
  if (u.origin === self.location.origin && u.pathname.includes('/zx/')) { e.respondWith(caches.match(r).then(h => h || fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)).catch(() => {}); } return res; }))); return; }
  if (u.origin === self.location.origin) { e.respondWith(page(e)); return; }
  if (u.hostname === 'unpkg.com' || u.hostname === 'cdn.jsdelivr.net') { e.respondWith(cacheFirst('cdn-1', r)); return; }
  if ((u.hostname === 'data.geopf.fr' && u.pathname === '/wmts') || u.hostname === 'tile.openstreetmap.org') { e.respondWith(cacheFirst('tiles-1', r, 900)); return; }
});
