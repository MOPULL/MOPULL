/* MoPull service worker — caches the site shell so it opens fast and works offline-ish */
const CACHE = 'mopull-v11';
const CORE = ['index.html','buy.html','parts.html','cars.html','towing.html','body.html','scrap.html','contact.html','about.html','yard.html','styles.css','main.js','manifest.webmanifest','icon-192.jpg','icon-512.jpg','hero.jpg','int-001-1.jpg','int-002-1.jpg','int-003-1.jpg','int-004-1.jpg','int-006-1.jpg','int-007-1.jpg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
