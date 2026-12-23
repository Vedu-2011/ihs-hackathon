// Shows the "table ready" alert, even with the page closed. Not tested on a real phone yet.
// It does nothing else: no caching, no offline pages.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let alert = {};
  try {
    alert = event.data.json();
  } catch {
    // Browsers require every push to show something, so fall back to the plain message.
  }
  event.waitUntil(
    self.registration.showNotification(alert.title || "Your table is ready!", {
      body: alert.body || "",
      lang: alert.lang || "en",
      icon: "/apple-icon",
      tag: alert.url || "table-ready",
      data: { url: alert.url || "/" },
      vibrate: [300, 150, 300],
      requireInteraction: true,
    }),
  );
});

// Tap: back to the guest's own page, reusing its tab if it's still open.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((pages) => {
      const open = pages.find((page) => new URL(page.url).pathname === url.pathname);
      return open ? open.focus() : self.clients.openWindow(url.href);
    }),
  );
});
