// THE AM:PM STUDIO - Service Worker (Public Static Assets Only)
// SECURITY: Never caches /admin*, /api/*, /dashboard*, /community*, or auth pages.
const CACHE_NAME = "ampm-public-v2";
const STATIC_ASSETS = ["/"];

const NEVER_CACHE_PREFIXES = [
  "/admin",
  "/api/",
  "/dashboard",
  "/community",
  "/login",
  "/signup",
  "/forgot-password",
];

function isPrivateOrApiPath(pathname) {
  return NEVER_CACHE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Clear all caches immediately on logout
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_CACHES") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never intercept non-GET, cross-origin, API, or authenticated/admin routes
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    isPrivateOrApiPath(url.pathname)
  ) {
    return;
  }

  // Only cache immutable Next.js static chunks & public media (never HTML pages with cookies)
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:png|jpg|jpeg|webp|svg|woff2|ico)$/.test(url.pathname);

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === "basic"
          ) {
            const cacheControl = networkResponse.headers.get("cache-control") || "";
            if (!cacheControl.includes("no-store") && !cacheControl.includes("private")) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, responseClone);
              });
            }
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
