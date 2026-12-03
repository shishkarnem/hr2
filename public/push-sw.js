/* Web Push & Notification Click Service Worker Extension */
self.addEventListener("activate", function (event) {
  event.waitUntil(Promise.resolve());
});

self.addEventListener("push", function (event) {
  let payload = {
    title: "Робот Рекрутер",
    body: "Новое уведомление в вашем кабинете",
    icon: "/icons/pwa/pwa-192x192.png",
    badge: "/icons/pwa/badge-72x72.png",
    url: "/",
    tag: "rr-notification",
    image: undefined,
    actions: undefined,
    data: {},
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
        data: { ...(parsed.data || {}), url: parsed.url || parsed.data?.url || "/" },
      };
    }
  } catch (e) {
    try {
      const txt = event.data ? event.data.text() : "";
      if (txt) payload.body = txt;
    } catch {}
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/icons/pwa/pwa-192x192.png",
    badge: payload.badge || "/icons/pwa/badge-72x72.png",
    tag: payload.tag || "rr-notification",
    renotify: true,
    requireInteraction: false,
    vibrate: [120, 60, 120],
    data: {
      url: payload.url || "/",
      ...(payload.data || {}),
    },
  };
  if (payload.image) {
    options.image = payload.image;
  }
  if (Array.isArray(payload.actions) && payload.actions.length > 0) {
    options.actions = payload.actions.slice(0, 2);
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title || "Робот Рекрутер", options),
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then(function (clientList) {
          for (const client of clientList) {
            client.postMessage({ type: "RR_PUSH_RECEIVED", payload });
          }
        })
        .catch(function () {}),
    ])
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const actionUrl =
    event.action && notifData.actionUrls && notifData.actionUrls[event.action]
      ? notifData.actionUrls[event.action]
      : null;
  const targetUrl = actionUrl || notifData.url || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(function (clientList) {
        for (const client of clientList) {
          try {
            const clientUrl = new URL(client.url);
            const destUrl = new URL(targetUrl, self.location.origin);
            if (clientUrl.origin === destUrl.origin && "focus" in client) {
              client.focus();
              if ("navigate" in client && clientUrl.pathname !== destUrl.pathname) {
                return client.navigate(destUrl.href);
              }
              return client;
            }
          } catch {}
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
