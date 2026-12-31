/* Offline cache (network first, so updates show up) and notification clicks. */
const CACHE = 'agape-v16';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'css/responsive.css',
  'assets/icons/agape-logo.png', 'js/vendor/read-excel-file.min.js',
  ...['utils', 'firebase/firebaseConfig', 'firebase/firebaseSync',
    'storage', 'stats', 'excel', 'ui', 'dashboard', 'schedule', 'journal',
    'reminders', 'importer', 'settings', 'app'].map((n) => `js/${n}.js`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('index.html'))));
});
