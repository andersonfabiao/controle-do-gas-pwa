const BASE = "/controle-do-gas-pwa";
const CACHE = "meus-controles-v25";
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
      .then((cache) => cache.addAll(ASSETS)),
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

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    !new URL(event.request.url).pathname.startsWith(BASE)
  ) {
    return;
  }

  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        await caches.open(CACHE).then((cache) => cache.put(event.request, response.clone()));
      }
      return response;
    } catch {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          const appShell = await caches.match(`${BASE}/`);
          if (appShell) return appShell;
        }
        return new Response("Offline", {
          status: 503,
          statusText: "Service Unavailable",
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
    }
  })());
});
