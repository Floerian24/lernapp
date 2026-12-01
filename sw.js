// Service Worker: macht die Lern-App offline verfügbar.
// Bei jeder Inhaltsänderung VERSION hochzählen – dann holt sich das Handy die neuen Dateien.
const VERSION = "v3";
const CACHE = "lernapp-" + VERSION;
const FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./qr.js",
  "./manifest.json",
  "./data/bwl.js",
  "./data/kunststoff.js",
  "./data/bauele.js",
  "./data/steuerung.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("lernapp-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Netzwerk zuerst (damit Updates sofort ankommen), bei fehlendem Netz aus dem Cache.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // "no-cache": immer beim Server nachfragen (GitHub Pages cached sonst 10 min) – offline greift der Cache
    fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
  );
});
