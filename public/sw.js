// Minimal service worker: no build-time asset precaching (Vite output
// filenames are hashed and unknown here), just runtime caching. Hashed assets
// are served cache-first; everything else is network-first, falling back to
// cache if the network briefly drops. Also makes the app installable.
const CACHE_NAME = 'movie-bingo-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const fromNetwork = () =>
    fetch(event.request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    });
  // Built assets have content-hashed names, so a cached copy can never be out of date.
  event.respondWith(
    url.pathname.includes('/assets/')
      ? caches.match(event.request).then((cached) => cached || fromNetwork())
      : fromNetwork().catch(() => caches.match(event.request)),
  );
});
