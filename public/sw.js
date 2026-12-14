// Cleanup Service Worker: evicts legacy StudioDesk Workbox PWA caches and unregisters itself
// so returning visitors load the current Three.js landing site immediately.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        // Ignore cache cleanup errors
      }
      try {
        await self.registration.unregister();
      } catch {
        // Ignore unregister errors
      }
      try {
        const clients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        for (const client of clients) {
          client.navigate(client.url);
        }
      } catch {
        // Ignore client navigation errors
      }
    })(),
  );
});
