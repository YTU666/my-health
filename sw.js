// Only the application shell is cached; diary data stays in its existing browser stores.
const C = 'my-health-v4-1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const SHELL_URLS = new Set(SHELL.map(path => new URL(path, self.registration.scope).href));
const INDEX = new URL('./index.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(C)
    .then(cache => cache.addAll(SHELL.map(path => new Request(path, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('my-health-') && key !== C).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const navigation = request.mode === 'navigate';
  // Never cache personal imports, API results or unrelated same-origin pages.
  if (!SHELL_URLS.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(C);
    let response;
    try {
      response = await fetch(request);
      if (response.ok && response.type !== 'opaque') {
        const target = navigation ? INDEX : request;
        await cache.put(target, response.clone()).catch(() => {});
        return response;
      }
    } catch (_) {}
    const cached = await cache.match(navigation ? INDEX : request);
    return cached || response || Response.error();
  })());
});
