// Offline support. Network first, so an online visit always gets the current
// code; the cache only answers when the network does not. The browser's own HTTP
// cache is bypassed: it could mix files of two versions, and then nothing starts.
// Account data lives in localStorage and is never touched here.
const CACHE = 'gc-planner-v0.3.0';
// Every file of the app shell; tests/pwa.test.mjs fails when this list and dist/ drift apart.
const PRECACHE = [
  './', './index.html', './style.css', './favicon.svg', './manifest.webmanifest',
  './boot.js', './app.js', './core.js', './catalog.js', './economy.js', './i18n.js', './ids.js', './migrations.js', './backups.js', './save-store.js', './data-safety.js',
  './account-ui.js', './picker-ui.js', './onboarding-ui.js', './build-share.js',
  './equipment.js', './equipment-ui.js', './runes.js', './orbs.js', './orbs-ui.js',
  './data/catalog.json', './data/presets.json', './data/sources.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('gc-planner-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request, { cache: 'no-cache' }).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); }
    return response;
  }).catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? (request.mode === 'navigate' ? await caches.match('./index.html') : null) ?? Response.error()));
});
