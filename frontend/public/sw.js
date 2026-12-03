// Service worker MineTrack — cache runtime des assets statiques (JS/CSS/images/police)
// pour que l'application se charge même sans réseau après une première visite.
// Les requêtes /api ne sont JAMAIS mises en cache ici : les écritures hors-ligne
// sont gérées par la file IndexedDB (src/utils/offlineQueue.js), pas par le SW.

const CACHE_PREFIX = 'minetrack-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v3';
const STATIC_DESTINATIONS = new Set(['script', 'style', 'image', 'font', 'manifest']);

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function fetchAndCache(cache, request) {
  const response = await fetch(request);
  if (response.ok && !response.redirected && !/no-store/i.test(response.headers.get('cache-control') || '')) {
    await cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ne jamais intercepter les appels API : ils doivent toujours passer par le réseau
  // (ou échouer proprement pour être pris en charge par la file offline côté axios).
  if (url.pathname.startsWith('/api')) return;

  // Uniquement GET, même origine.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Navigation (chargement de page) : réseau d'abord, repli sur le cache si hors-ligne.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        return await fetchAndCache(cache, request);
      } catch {
        return await cache.match(request) || await cache.match('/') || Response.error();
      }
    })());
    return;
  }

  if (!STATIC_DESTINATIONS.has(request.destination)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    return cached || fetchAndCache(cache, request).catch(() => Response.error());
  })());
});
