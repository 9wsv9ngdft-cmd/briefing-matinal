// Briefing Matinal : reçoit la notification « franceinfo en direct » envoyée par l'écran de la maison. Ne garde rien en cache.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { /* message illisible : texte par défaut */ }
  e.waitUntil(self.registration.showNotification(d.title || "📺 franceinfo en direct", {
    body: d.body || "Touche ici pour regarder.",
    icon: "assets/icon-192.png",
    badge: "assets/icon-192.png",
    tag: d.tag || "brief-direct",
    data: { url: d.url || "./" }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data.url).catch(() => self.clients.openWindow("./#direct")));
});
