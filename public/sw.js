const BASE = "/controle-do-gas-pwa";
const CACHE = "meus-controles-v13";
const ASSETS = [
  `${BASE}/`,
  `${BASE}/manifest.json`,
  `${BASE}/icons/apple-touch-icon.png`,
  `${BASE}/icons/icon-192.png`,
  `${BASE}/icons/icon-512.png`,
  `${BASE}/fonts/plex-sans-400-latin.woff2`,
  `${BASE}/fonts/plex-sans-500-latin.woff2`,
  `${BASE}/fonts/plex-sans-600-latin.woff2`,
  `${BASE}/fonts/plex-sans-700-latin.woff2`,
  `${BASE}/fonts/plex-mono-400-latin.woff2`,
  `${BASE}/fonts/plex-mono-500-latin.woff2`,
  `${BASE}/fonts/plex-mono-600-latin.woff2`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    !new URL(event.request.url).pathname.startsWith(BASE)
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() =>
        caches
          .match(event.request)
          .then((cached) => cached || caches.match(`${BASE}/`)),
      ),
  );
});
