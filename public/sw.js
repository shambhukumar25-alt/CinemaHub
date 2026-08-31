/*******************************************************
 * CINEMAHUB SERVICE WORKER (sw.js)
 *******************************************************/

const CACHE_NAME = "cinemahub-static-v2";

const STATIC_ASSETS = [
  "/index.html",
  "/home.html",
  "/admin.html",
  "/watch.html",
  "/index.css",
  "/home.css",
  "/admin.css",
  "/watch.css",
  "/index.js",
  "/home.js",
  "/admin.js",
  "/watch.js",
  "/config.js",
  "/favico.ico"
];

/* =====================================================
   INSTALL
   ===================================================== */

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(STATIC_ASSETS);
      })
      .catch((error) => {
        console.warn("SW precache error:", error);
      })
  );

  self.skipWaiting();
});

/* =====================================================
   ACTIVATE
   ===================================================== */

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );

  self.clients.claim();
});

/* =====================================================
   FETCH
   ===================================================== */

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Sirf GET requests handle karo
  if (request.method !== "GET") {
    return;
  }

  let url;

  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }

  /* ===================================================
     GOOGLE APPS SCRIPT API
     Service Worker API ko intercept nahi karega
     =================================================== */

  if (
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("googleusercontent.com")
  ) {
    return;
  }

  /* ===================================================
     HTML PAGES
     Network First
     =================================================== */

  const isHTML =
    request.mode === "navigate" ||
    (request.headers.get("accept") || "").includes("text/html");

  if (isHTML) {
    event.respondWith(
      fetch(request)
        .then((response) => {

          // Valid response ko cache karo
          if (response && response.ok) {
            const responseClone = response.clone();

            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }

          return response;
        })
        .catch(async () => {

          // Network fail → cache se page
          const cachedResponse = await caches.match(request);

          if (cachedResponse) {
            return cachedResponse;
          }

          // Agar requested page cache mein nahi hai
          const fallback = await caches.match("/index.html");

          if (fallback) {
            return fallback;
          }

          // Last fallback — valid Response
          return new Response(
            "CinemaHub is offline.",
            {
              status: 503,
              statusText: "Service Unavailable",
              headers: {
                "Content-Type": "text/plain; charset=utf-8"
              }
            }
          );
        })
    );

    return;
  }

  /* ===================================================
     STATIC FILES
     Cache First
     =================================================== */

  event.respondWith(
    caches.match(request)
      .then((cachedResponse) => {

        // Cache mein mila → directly return
        if (cachedResponse) {
          return cachedResponse;
        }

        // Cache mein nahi → network
        return fetch(request)
          .then((response) => {

            if (response && response.ok) {
              const responseClone = response.clone();

              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, responseClone);
              });
            }

            return response;
          })
          .catch(() => {

            // IMPORTANT:
            // Yahan undefined return nahi karna hai.
            // Hamesha valid Response return karo.

            return new Response(
              "Resource unavailable while offline.",
              {
                status: 503,
                statusText: "Service Unavailable",
                headers: {
                  "Content-Type": "text/plain; charset=utf-8"
                }
              }
            );
          });
      })
  );
});
