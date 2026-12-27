/* Keeps a copy of the app on the phone so it opens without signal.
   Online, the newest files always win. */
const CACHE = 'warehouse-v1';
const FILES = ['./', 'style.css', 'agility.js', 'log.js', 'model.js', 'app.js', 'install.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'data/items.json', 'data/orders.json', 'data/incoming.json', 'data/warehouse.json'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('warehouse-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const mine = url.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (e.request.method !== 'GET' || !(mine || font)) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  const net = fetch(e.request).then(async r => {
    if (r.ok || r.type === 'opaque') await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  /* On a weak signal, use the saved copy after 3 seconds instead of hanging */
  const saved = () => caches.match(key);
  const slow = new Promise(r => setTimeout(r, 3000)).then(saved).then(r => r || net);
  e.respondWith(Promise.race([net, slow]).catch(async () => (await saved()) || Response.error()));
});
