const cacheName = 'zaad-__VERSION__';
const shell = ['./', './style.css', './app.js', './hero.webp', './icon-192.png', './icon-512.png', './manifest.webmanifest', './adhan.mp3', './DATA-LICENSES.txt', './LICENSE.txt', './ADHAN-LICENSE.txt', './tafseer.js'];
const shellPaths = new Set(shell.map(path => new URL(path, self.location.href).pathname));
shellPaths.add(new URL('./index.html', self.location.href).pathname);
self.addEventListener('install', event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(key => key.startsWith('zaad-') && key !== cacheName).map(key => caches.delete(key)))
).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !shellPaths.has(url.pathname)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    if (event.request.mode === 'navigate') {
      return (await cache.match('./')) || fetch(event.request);
    }
    return (await cache.match(event.request)) || fetch(event.request);
  }));
});
