// Hors connexion : l'essentiel est mis en cache à l'installation ; la lecture des PDF, Word et photos, à la première utilisation.
// svtbordi.github.io est partagé entre plusieurs applications : ne toucher qu'aux caches qui portent ce préfixe.
const PREFIX = 'cit-philo-';
const CACHE = PREFIX + '__BUILD__';
const HEAVY = PREFIX + 'outils-1';
const SHELL = ['./', 'index.html', 'styles.css', 'verif.js', 'import.js', 'sujets.js', 'app.js', 'manifest.webmanifest', 'vendor/ts-fsrs.umd.js',
  'data/citations.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE && k !== HEAVY).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok && u.pathname.includes('/vendor/')) { const copy = res.clone(); caches.open(HEAVY).then(c => c.put(e.request, copy)); }
    return res;
  })));
});
