const CACHE_NAME = "lexis-ai-v2";
const RUNTIME_CACHE = "lexis-ai-runtime-v2";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/css/main.css",
  "./assets/js/app.js",
  "./assets/icons/favicon.svg",
  "./assets/img/logo-hand-only.svg",
  "./assets/img/logo-hand-only-dark-mode.svg",
  "./assets/img/logo-192.png",
  "./assets/img/logo-512.png"
];

const LIBRAS_LETTERS = [
  "a", "b", "c", "ç", "d", "e", "f", "g", "h", "i", "j", "k", "l",
  "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z"
];

const LIBRAS_ICONS = LIBRAS_LETTERS.map((letter) => `./assets/icons/libras/${encodeURIComponent(letter)}.svg`);

const CDN_CACHE_HOSTS = [
  "cdn.jsdelivr.net",
  "unpkg.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "storage.googleapis.com"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS).catch(() => {});
      await Promise.allSettled(LIBRAS_ICONS.map((url) => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isCacheableCdn = CDN_CACHE_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));

  if (!isSameOrigin && !isCacheableCdn) {
    return;
  }

  // Network-first for HTML navigation requests so updates propagate immediately
  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match("./index.html")))
    );
    return;
  }

  // Stale-while-revalidate / cache-first for static assets and MediaPipe WASM/model bundles
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === "opaque")) {
            const targetCache = isSameOrigin ? CACHE_NAME : RUNTIME_CACHE;
            const copy = response.clone();
            caches.open(targetCache).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
