// Install one complete shell at a time. Never intercept API calls or other wings.
const name = "archive-memoria-v3";
const shell = [
  "./",
  "index.html",
  "app.css",
  "atelier.css",
  "orbit.svg",
  "insights.css",
  "app.js",
  "ui.js",
  "model.js",
  "media.js",
  "insights.js",
  "journal.js",
  "daylio.js",
  "settings.js",
  "space.js",
  "space.css",
  "vault.js",
  "app.webmanifest",
  "icon-192.png",
  "icon-512.png",
];
const allowed = new Set(shell.map((p) => new URL(p, self.registration.scope).href));
self.addEventListener("install", (e) => e.waitUntil(caches.open(name).then((c) => c.addAll(shell))));
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("archive-memoria-") && key !== name) await caches.delete(key);
      await self.clients.claim();
    })()
  )
);
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method === "GET" && allowed.has(r.url) && !r.headers.has("Authorization"))
    e.respondWith(caches.open(name).then(async (c) => (await c.match(r)) || fetch(r)));
});
