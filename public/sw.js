// Pages hold private data, so only the offline page is cached here. Hashed files use the browser cache.
const CACHE = "gym-v2";
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.add("/offline.html"))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "update") self.skipWaiting(); });
self.addEventListener("fetch", (e) => { if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html"))); });
self.addEventListener("push", (e) => { const d = e.data ? e.data.json() : {}; e.waitUntil(self.registration.showNotification(d.title || "Gym", { body: d.body, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" } })); });
self.addEventListener("notificationclick", (e) => { e.notification.close(); const url = new URL(e.notification.data.url, self.location.origin).href; e.waitUntil(clients.matchAll({ type: "window" }).then((ws) => (ws[0] ? ws[0].focus().then((w) => w.navigate(url)) : clients.openWindow(url)))); });
