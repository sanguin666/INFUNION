/*
 * infunion's service worker (PWA, 1 Dec 2026).
 *
 * Keeps the app's own files on the phone so the installed app opens
 * without a connection: the page itself (network first, the copy on the
 * phone when offline) and the built JavaScript and images (their names
 * carry a hash, so a stored copy never goes stale).
 *
 * It never touches requests to other sites: the API, maps and fonts go
 * to the network as before, so nobody's data is ever stored here.
 */
const SHELL = 'infunion-shell-v2';
const STATIC = 'infunion-static-v1';
const KEEP = [SHELL, STATIC];
const MAX_STATIC = 60;

// The first visit loads the app before this worker exists, so its
// scripts would only be stored on the next visit: store the ones the page
// names right away, so the app opens offline from the second launch on.
async function storeShell() {
  const shell = await caches.open(SHELL);
  await shell.addAll(['/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png']);
  const page = await fetch('/', { cache: 'no-cache' });
  if (!page.ok) return;
  const html = await page.clone().text();
  await shell.put('/', page);
  const files = [...html.matchAll(/(?:src|href)="(\/_expo\/[^"]+)"/g)].map((match) => match[1]);
  if (files.length) await (await caches.open(STATIC)).addAll(files);
}

self.addEventListener('install', (event) => {
  event.waitUntil(storeShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !KEEP.includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Opening the app: the newest page when online, the stored one offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/', { cacheName: SHELL }).then((cached) => cached || Response.error())),
    );
    return;
  }

  // Built files: hashed names, so the stored copy is always right.
  if (url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request, { cacheName: STATIC }).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC).then(async (cache) => {
                await cache.put(request, copy);
                const keys = await cache.keys();
                // Old versions' files pile up after each release: drop the oldest.
                await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_STATIC)).map((key) => cache.delete(key)));
              });
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Icons, manifest, favicon: stored copy at once, refreshed behind it.
  event.respondWith(
    caches.open(SHELL).then((cache) =>
      cache.match(request).then((cached) => {
        const fresh = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached || Response.error());
        return cached || fresh;
      }),
    ),
  );
});

// ---- Notifications (web push, 2 Dec 2026) ------------------------------
// The backend sends { title, body, data: { poiId, screen, id } }. A tap
// brings the app forward and hands it the target, or opens it with
// `?push=` when it was closed; the app then opens that screen.

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data ? event.data.text() : '' };
  }
  const data = message.data || {};
  event.waitUntil(
    self.registration.showNotification(message.title || 'infunion', {
      body: message.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data,
      // A second notice about the same item replaces the first.
      tag: data.id ? `${data.screen}-${data.id}` : undefined,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = data.poiId && data.screen && data.id ? { poiId: data.poiId, screen: data.screen, id: data.id } : null;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        if (target) open.postMessage({ type: 'push-tap', target });
        return open.focus().catch(() => undefined);
      }
      const url = target ? `/?push=${encodeURIComponent(JSON.stringify(target))}` : '/';
      return self.clients.openWindow(url);
    }),
  );
});
