/* Service worker : permet d'installer l'app sur l'écran d'accueil et de recevoir les notifications push.
   Aucune donnée n'est mise en cache (toujours la version la plus récente).
   Les notifications ne contiennent jamais d'information médicale. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = {}; }
  const jobs = [self.registration.showNotification(d.title || "Centre Médical Prince de Liège", {
    body: d.body || "",
    icon: "icon-192.png",
    tag: d.tag || "cmpl",
    renotify: true,
    // demande prioritaire : la notification reste à l'écran jusqu'à ce qu'on la touche (ordinateur)
    requireInteraction: /^cmpl-(urgent|labo|aide)/.test(d.tag || ""),
    // laboratoire : répondre directement depuis la notification
    actions: (d.tag || "") === "cmpl-labo" ? [{ action: "oui", title: "Oui, j'arrive" }, { action: "non", title: "Non, pas de prélèvement" }] : undefined,
    data: { url: d.url || "./" }
  })];
  // chiffre sur l'icône de l'app (iPhone écran d'accueil, ordinateur avec app installée)
  const nav = self.navigator;
  if (typeof d.badge === "number" && nav && nav.setAppBadge) {
    jobs.push((d.badge > 0 ? nav.setAppBadge(d.badge) : nav.clearAppBadge()).catch(() => {}));
  }
  e.waitUntil(Promise.all(jobs));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  // réponse « labo » choisie dans la notification : transmise à l'app ouverte, sinon l'app s'ouvre avec la réponse
  if (e.notification.tag === "cmpl-labo" && (e.action === "oui" || e.action === "non")) {
    e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      if (list.length) { list.forEach(c => c.postMessage({ type: "lab-answer", answer: e.action })); return; }
      return self.clients.openWindow("./?prelevements=" + e.action);
    }));
    return;
  }
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
