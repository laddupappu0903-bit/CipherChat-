// CipherChat Service Worker Push & Notification Handlers
self.addEventListener('push', (event) => {
  let payload = {
    title: 'CipherChat',
    body: 'New encrypted activity',
    tag: 'cipherchat',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    // ignore malformed push payload
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: payload.vibrate ? [120, 60, 120] : undefined,
      data: payload.data || {},
    })
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || msg.type !== 'SHOW_NOTIFICATION') return;
  const { title, body, tag, vibrate, chatId } = msg.payload || {};
  event.waitUntil(
    self.registration.showNotification(title || 'CipherChat', {
      body: body || '',
      tag: tag || 'cipherchat-msg',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: vibrate ? [120, 60, 120] : undefined,
      data: { chatId },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientsArr) => {
        for (const client of clientsArr) {
          if ('focus' in client) {
            client.focus();
            client.postMessage({
              type: 'OPEN_CHAT_FROM_NOTIFICATION',
              chatId: event.notification.data?.chatId || null,
            });
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow('/');
        }
      })
  );
});
