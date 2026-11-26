const cacheName = 'zaad-__VERSION__';
const shell = ['./', './style.css', './app.js', './hero.webp', './icon-192.png', './icon-512.png', './manifest.webmanifest', './adhan.mp3', './DATA-LICENSES.txt', './LICENSE.txt', './ADHAN-LICENSE.txt', './tafseer.js'];
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(key => key.startsWith('zaad-') && key !== cacheName).map(key => caches.delete(key)))
)));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    if (event.request.mode === 'navigate') {
      return (await cache.match('./')) || fetch(event.request);
    }
    return (await cache.match(event.request)) || fetch(event.request);
  }));
});
