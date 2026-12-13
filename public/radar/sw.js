// Service worker: notifiche push e apertura dell'app al tocco.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Notifica", { body: d.body || "", icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./" }, tag: d.tag }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Si apre solo una pagina di questa app: un indirizzo esterno nella notifica viene ignorato.
  let url = self.registration.scope;
  try { const u = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope); if (u.href.startsWith(self.registration.scope)) url = u.href; } catch { /* resta la pagina iniziale */ }
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
