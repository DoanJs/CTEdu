const config = {};
Object.assign(config, Object.fromEntries(new URL(self.location.href).searchParams));
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { id, uid } = event.notification.data || {};
  const url = new URL("/", self.location.origin);
  if (id && uid) {
    url.searchParams.set("notice", id);
    url.searchParams.set("recipient", uid);
  }
  event.waitUntil(
    (async () => {
      const windows = await clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find(
        (c) => new URL(c.url).origin === self.location.origin,
      );
      if (existing) {
        await existing.navigate(url.href);
        await existing.focus();
      } else await clients.openWindow(url.href);
    })(),
  );
});
if (config.projectId && config.apiKey && config.appId && config.messagingSenderId) {
importScripts(
  "https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/11.0.0/firebase-messaging-compat.js",
);

firebase.initializeApp(config);
firebase.messaging().onBackgroundMessage((payload) => {
  console.info("[CTEdu Push] background received");
  if (payload.notification) return; // FCM already displays notification messages.
  const d = payload.data || {};
  return self.registration.showNotification("CTEdu", {
    body: "Bạn có thông báo mới. Mở CTEdu để xem.",
    icon: "/pwa-192.png",
    tag: d.id || "ctedu",
    data: { id: d.id, uid: d.uid },
  });
});

}
