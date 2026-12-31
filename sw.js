// Service worker: app shell works offline, trip.enc.json is fresh when online and cached otherwise.
// Bump on every change to index.html, otherwise phones keep serving the cached old shell
const CACHE_NAME = "asia-trip-v13";
const SHELL_FILES = ["./", "index.html", "manifest.webmanifest", "icon.svg"];

// cache: "reload" skips the browser's HTTP cache (GitHub Pages sends max-age=600),
// otherwise a new worker installed right after a deploy could store the old index.html.
self.addEventListener("install", (event) => {
  const freshShellRequests = SHELL_FILES.map((file) => new Request(file, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(freshShellRequests)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith("/trip.enc.json")) {
    event.respondWith(networkFirstWithCacheFallback(request));
  } else {
    event.respondWith(caches.match(request, { ignoreSearch: true }).then((cached) => cached || fetch(request)));
  }
});

async function networkFirstWithCacheFallback(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}
