// Rep Log service worker. The build stamps a new version into CACHE, so each deploy is detected as an update.
const CACHE = 'rep-log-__BUILD__';
// Filled in at build time with every script, style and font, so the whole app (3D demos too) works with no signal.
const ASSETS = "__ASSETS__";
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png']);
    // One missing file shouldn't stop the update, so these are added one by one.
    await Promise.allSettled((Array.isArray(ASSETS) ? ASSETS : []).map((u) => c.add(u)));
  }));
});
// The app shows "Update now"; waiting versions take over only when you tap it.
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'skip') self.skipWaiting(); });
// The pose model (12 MB, from the Rep Log server) has its own cache, so app updates don't download it again.
const MODELS = 'replog-models-v1';
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== MODELS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method === 'GET' && (u.pathname.startsWith('/models/') || u.pathname.startsWith('/mp/'))) {
    e.respondWith(caches.open(MODELS).then((c) => c.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (req.method !== 'GET' || u.origin !== location.origin) return;
  // Server calls (forwarded to the API through this site) are never cached.
  if (u.pathname.startsWith('/api/')) return;
  // The Android app download and the app-link file always come straight from the network.
  if (u.pathname.endsWith('.apk') || u.pathname.startsWith('/.well-known/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; }).catch(() => caches.match('/', { ignoreVary: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('/'))));
});
