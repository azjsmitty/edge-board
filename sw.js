// Receives alerts while the site is closed. It does not store or change any page, so it can never show an old version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let m = {};
  try {
    m = e.data.json();
  } catch (x) {}
  e.waitUntil(
    self.registration.showNotification(m.t || 'Edge board', {
      body: m.b || 'There is something new on the board.',
      tag: m.g || 'edge',
      icon: 'icons/192.png',
      data: { go: /^#[a-z]*$/.test(m.u || '') ? m.u : '' },
    }),
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = self.registration.scope + (e.notification.data?.go || '');
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async L => {
      const w = L.find(c => c.url.startsWith(self.registration.scope));
      if (!w) return self.clients.openWindow(u);
      await w.focus();
      w.postMessage({ go: e.notification.data?.go || '' });
    }),
  );
});
