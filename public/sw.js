// StimaPulse Service Worker
// Enables offline resilience, asset caching, and standalone PWA functionality.

const CACHE_VERSION = "stimapulse-public-v2.1.2";
const OFFLINE_URL = "/offline.html";

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  "/site.webmanifest",
  "/favicon.ico",
  "/icon-192x192.png",
  "/icon-512x512.png",
  "/apple-touch-icon.png",
  "/logo.svg",
  "/logo.png",
];

// Install: precache offline fallback and essential app shell icons
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate: clean up deprecated caches and claim all clients
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            if (name.startsWith("stimapulse-") && name !== CACHE_VERSION) {
              return caches.delete(name);
            }
            return null;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch routing strategies
self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Ignore browser extensions and non-HTTP(S) schemes
  if (!url.protocol.startsWith("http")) {
    return;
  }

  // Never store document HTML: it can contain session/tenant data and CSP nonces.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      return (await caches.match(OFFLINE_URL)) || new Response("Offline", { status: 503 });
    }));
    return;
  }

  // Only immutable framework assets and explicitly public shell assets are cached.
  const isPublicAsset = url.origin === self.location.origin && !url.search && (
    url.pathname.startsWith("/_next/static/") || PRECACHE_ASSETS.includes(url.pathname)
  );
  if (isPublicAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.status === 200 && response.type !== "opaque" &&
          !/no-store|private/i.test(response.headers.get("cache-control") || "")) {
        await cache.put(request, response.clone());
      }
      return response;
    })());
    return;
  }

  // Handle API requests (Network-first with JSON offline fallback)
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            offline: true,
            error: "Service unavailable offline",
            message: "StimaPulse is currently running in offline mode. Sync will occur once connection is restored.",
          }),
          {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }
        );
      })
    );
    return;
  }

  // Authenticated data and unknown routes always use the network.
  event.respondWith(fetch(request).catch(() => new Response("Offline", { status: 503 })));
});

// Background sync support for queued simulations or offline records
self.addEventListener("sync", (event) => {
  if (event.tag === "sync-pending-simulations") {
    event.waitUntil(
      self.clients.matchAll().then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: "SYNC_SIMULATIONS_TRIGGERED" });
        });
      })
    );
  }
});

// Allow client app to trigger immediate activation on update
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
