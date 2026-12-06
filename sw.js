// Martin Miller personal page — minimal service worker.
// Scope is deliberately narrow: this worker is registered at the site root,
// so it also sees /captier/ and /Dixlen/ (separate project sites on the
// same origin). It must NEVER cache those.
//   - HTML: network-first, every fetch revalidates with the server
//     (cache: 'no-cache'), so a new deploy is served fresh while online.
//   - Portfolio static assets ONLY (/assets/fonts/, /assets/covers/,
//     /assets/logo.svg, /assets/logo-dark.svg): stale-while-revalidate —
//     served from the cache instantly on a repeat visit, refreshed in the
//     background. This is what makes repeat visits fast without Cloudflare.
//   - Everything else is left alone (no intercept): the resume PDF (its
//     Range/206 responses cannot be cache.put, and a stale resume could be
//     the one an employer sees), favicon, manifest, OG images, and all
//     /captier/ and /Dixlen/ requests.
// Bump CACHE whenever a file changes under the same name (e.g. a cover).
const CACHE = 'martin-miller-v2';
self.addEventListener('install', (event) => {
  self.skipWaiting();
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
  const path = url.pathname;
  const accept = req.headers.get('accept') || '';
  const isHTML = req.mode === 'navigate' || accept.includes('text/html');
  if (isHTML) {
    event.respondWith(
      fetch(req, {cache: 'no-cache'})
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }
  const isPortfolioAsset =
    path.startsWith('/assets/fonts/') ||
    path.startsWith('/assets/covers/') ||
    path === '/assets/logo.svg' ||
    path === '/assets/logo-dark.svg';
  if (!isPortfolioAsset) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
