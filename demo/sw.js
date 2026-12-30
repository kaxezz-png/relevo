// Service worker: permite instalar la app y abrirla rápido.
// Siempre intenta traer la versión nueva; si no hay internet, usa la guardada.
const VERSION = "relevo-demo-v1";
const ARCHIVOS = ["./", "./index.html", "../app.js", "./config.js", "../vendor/supabase.js",
  "./manifest.webmanifest", "../icons/icon-192.png", "../icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("relevo-demo-") && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return; // Supabase va directo
  e.respondWith(
    fetch(req).then((res) => {
      const copia = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copia));
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
  );
});
