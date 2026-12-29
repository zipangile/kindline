// Kindline Care Foundation service worker v1.4.3
// Network-first HTML, stale-while-revalidate static assets.
// Never intercepts admin, API, uploads or non-GET requests.
const CACHE = 'kindline-v1.4.3';
const STATIC_RE = /\.(?:css|js|png|jpe?g|webp|gif|svg|ico|woff2?|webmanifest)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(['/app.js?v=1.4.3', '/logo-mark-128.png', '/icon-192.png', '/manifest.webmanifest']))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/uploads/') || url.pathname.startsWith('/webhooks/')) return;

  const isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isHtml) {
    // Network-first: fresh pages when online, cached copy offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
    );
    return;
  }

  if (STATIC_RE.test(url.pathname)) {
    // Stale-while-revalidate for static assets.
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          const network = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone()).catch(() => {});
              return res;
            })
            .catch(() => hit);
          return hit || network;
        })
      )
    );
  }
});
