/* global self, Response */
// Only the public game files are available offline. No city, account or API data goes here.
const assets = /* game files */ [];
const cacheName = 'harbor-shell-' + 'BUILD_ID';
addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await self.caches.open(cacheName);
      await cache.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});
addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const key of await self.caches.keys()) if (key.startsWith('harbor-shell-') && key !== cacheName) await self.caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
addEventListener('fetch', event => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !assets.includes(url.pathname)) return;
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
      } catch {}
      const cache = await self.caches.open(cacheName);
      return (await cache.match(url.pathname)) || Response.error();
    })(),
  );
});
