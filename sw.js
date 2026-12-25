/* Emberwood service worker — makes the game playable offline after the first visit.
   Strategy: navigations go network-first (falling back to the cached shell);
   static assets use stale-while-revalidate so updates arrive on the next load. */
const VERSION = 'emberwood-v1';
const CORE = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './js/config.js',
  './js/world.js',
  './js/audio.js',
  './js/sprites.js',
  './js/combat.js',
  './js/engine.js',
  './js/hud.js',
  './js/render.js',
  './js/game.js',
  './assets/fonts/silkscreen-400.ttf',
  './assets/fonts/silkscreen-700.ttf',
  './assets/fonts/OFL.txt',
  './assets/icons/favicon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/maskable-512.png',
  './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      // addAll fails as a unit if any file is missing; add individually so one
      // optional file (e.g. the font licence) cannot break offline install.
      return Promise.all(CORE.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { /* optional asset */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === VERSION ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Page loads: try the network so new versions show up, fall back to cache.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        const copy = res.clone();
        caches.open(VERSION).then(function (cache) { cache.put('./index.html', copy); }).catch(function () {});
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (hit) { return hit || caches.match('./'); });
      })
    );
    return;
  }

  // Everything else: answer from cache immediately, refresh in the background.
  event.respondWith(
    caches.match(req).then(function (cached) {
      const network = fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(function (cache) { cache.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
