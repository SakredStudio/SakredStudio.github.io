const CACHE_NAME = 'swaiyu-v5';
const ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-512-maskable.png'];

self.addEventListener('install', (e) => {
  // The app's own script and style files are saved too (their names change with every build, so they are read from
  // the start page). The old cache is deleted on activate and the first page load is over by then: without this,
  // a phone that opened the app once after an update showed a blank page offline.
  e.waitUntil(caches.open(CACHE_NAME).then(async (c) => {
    await c.addAll(ASSETS);
    const page = await c.match('/');
    const html = page ? await page.text() : '';
    await c.addAll([...new Set(html.match(/assets\/[^"'\s]+\.(?:js|css)/g) || [])].map((p) => '/' + p));
  }));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;                    // never touch POSTs (FANI/Worker)
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;           // never touch cross-origin (Sovrn, retailers, Worker)
  if (url.pathname === '/drops.json') {                     // drops: network-first so a JSON edit on main shows up without a rebuild
    e.respondWith(
      fetch(e.request).then((r) => {
        if (r && r.status === 200) { const c = r.clone(); caches.open(CACHE_NAME).then((ch) => ch.put('/drops.json', c)); }
        return r;
      }).catch(() => caches.match('/drops.json').then((cached) => cached || Response.error()))
    );
    return;
  }
  if (e.request.mode === 'navigate') {                       // HTML: network-first, offline-fallback to cached shell
    e.respondWith(
      fetch(e.request).then((r) => {
        // Save the offline copy only when this really was the app's start page and it loaded properly. Saving
        // every navigation under '/' let the privacy page, or GitHub's 404 page, replace the app offline.
        if (r && r.status === 200 && (url.pathname === '/' || url.pathname === '/index.html')) {
          const c = r.clone(); caches.open(CACHE_NAME).then((ch) => ch.put('/', c));
        }
        return r;
      }).catch(() => caches.match('/'))
    );
    return;
  }
  e.respondWith(                                             // static assets: cache-first, then network
    caches.match(e.request).then((cached) => cached || fetch(e.request).then((r) => {
      if (!r || r.status !== 200 || r.type !== 'basic') return r;
      const c = r.clone(); caches.open(CACHE_NAME).then((ch) => ch.put(e.request, c)); return r;
    }))
  );
});
