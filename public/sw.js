/*******************************************************
 * CINEMAHUB SERVICE WORKER (sw.js)
 * - Cache-first for static assets (css/js/fonts/icons) -> instant repeat loads
 * - Network-first for HTML pages -> updates show up quickly, cache is the offline fallback
 * - Deliberately ignores the Apps Script API domain — the app-level
 *   Stale-While-Revalidate cache in config.js already owns that data,
 *   and duplicating it here would only risk showing two different
 *   "stale" versions at once.
 *******************************************************/

const CACHE_NAME = "cinemahub-static-v1";

const STATIC_ASSETS = [
  "./index.html",
  "./home.html",
  "./admin.html",
  "./watch.html",
  "./index.css",
  "./home.css",
  "./admin.css",
  "./watch.css",
  "./index.js",
  "./home.js",
  "./admin.js",
  "./watch.js",
  "./config.js",
  "./favico.ico"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch((e) => console.warn("SW precache skipped some assets:", e.message))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Backend API — never intercept. App-level cache (config.js) handles this already.
  if (url.hostname.includes("script.google.com")) return;

  // HTML navigations: network-first, falling back to cache when offline/slow
  const isHtml = req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");
  if (isHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Everything else (css/js/fonts/icons/CDN assets): cache-first for max speed
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);
    })
  );
});