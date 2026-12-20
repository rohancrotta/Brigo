// Service worker minimo di Brigo.ch: serve solo perché il telefono riconosca il sito come app installabile.
// Non salva nulla in cache: le pagine arrivano sempre fresche dalla rete.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request));
});
