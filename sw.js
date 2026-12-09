// Service worker minimo: tiene in cache solo i file dell'app (non gli audio),
// con rete prima e cache come riserva. Chiede sempre al server se i file sono cambiati
// (cache: "no-cache"), così GitHub Pages non serve per minuti una versione vecchia.
const CACHE = "zanzara-v5";
const SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest",
               "icons/zanzara-192.png", "icons/zanzara-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Audio (mp3 e ogg), richieste Range e version.json vanno direttamente alla rete.
  if (req.method !== "GET" || url.origin !== location.origin ||
      url.pathname.includes("/audio/") || url.pathname.includes("/ogg/") ||
      url.pathname.endsWith("/version.json") || req.headers.has("range")) return;

  e.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
