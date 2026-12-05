/* global self, URL */
// DemoDogs service worker: notifications only (friends' invites and requests). It caches nothing.
// The lobby server sends a Web Push when a friend invites a player whose game is closed; this
// shows it, and a tap opens the game in that room.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d;
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = {};
  }
  const room = typeof d.room === 'string' && /^[A-Z2-9]{6}$/.test(d.room) ? d.room : '';
  const from = typeof d.from === 'string' ? d.from.slice(0, 12) : 'A friend';
  const summary = typeof d.summary === 'string' ? d.summary.slice(0, 80) : '';
  const title = room ? `${from} invites you to race` : 'DemoDogs';
  const body = room ? `${summary ? `${summary} · ` : ''}tap to join room ${room}` : 'Open the game';
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: room ? `invite-${room}` : 'demodogs',
      renotify: true,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      data: { url: room ? `./?room=${room}` : './' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(
    (e.notification.data && e.notification.data.url) || './',
    self.registration.scope,
  ).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      // a game already open goes to the room itself; else a new one opens there
      for (const c of list) {
        if ('focus' in c) {
          c.postMessage({ type: 'open', url });
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
