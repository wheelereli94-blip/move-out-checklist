// Service worker: keeps the app shell on the device so the checklist opens
// offline. Bump CACHE_VERSION whenever any file in SHELL changes.
// All paths are relative to this file, so it works under /move-out-checklist/.
const CACHE_VERSION = 'v11';
const CACHE_NAME = `move-out-checklist-${CACHE_VERSION}`;

const SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'privacy.html',
  'js/app.js',
  'js/checklist.js',
  'js/data.js',
  'js/exif.js',
  'js/gemini.js',
  'js/photos.js',
  'js/report.js',
  'js/report-link.js',
  'js/by5-link.js',
  'js/config.js',
  'js/track.js',
  'js/errors.js',
  'js/referral.js',
  'js/webhook.js',
  'js/embed.js',
  'js/embed-early.js',
  'js/extras.js',
  'js/onboarding.js',
  'js/keyhelp.js',
  'js/freetries.js',
  'embed.html',
  'llms.txt',
  'sitemap.xml',
  'js/share.js',
  'js/store.js',
  'js/cta.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

// Requests the service worker must never answer from cache.
const NETWORK_ONLY_HOSTS = ['generativelanguage.googleapis.com'];

/** 'network' = leave to the browser, 'cache' = answer from the shell cache. */
function routeFor(url, method, ownOrigin) {
  const u = new URL(url);
  if (NETWORK_ONLY_HOSTS.includes(u.hostname)) return 'network';
  if (method !== 'GET' || u.origin !== ownOrigin) return 'network';
  return 'cache';
}

/**
 * Cache key for a request. Only the app's own start page (the folder or index.html) is
 * answered with the cached app shell; other pages such as privacy.html or embed.html are
 * looked up as themselves, so they open properly instead of showing the checklist.
 */
function cacheKeyFor(url, mode, scopeUrl) {
  if (mode !== 'navigate') return null;
  const u = new URL(url);
  const scope = new URL(scopeUrl);
  const rest = u.pathname.startsWith(scope.pathname) ? u.pathname.slice(scope.pathname.length) : u.pathname;
  return rest === '' || rest === 'index.html' ? 'index.html' : null;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith('move-out-checklist-') && k !== CACHE_NAME)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Network-only: the Gemini API and anything not ours is never cached.
  if (routeFor(req.url, req.method, self.location.origin) !== 'cache') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const key = cacheKeyFor(req.url, req.mode, self.registration ? self.registration.scope : new URL('./', self.location.href).href) || req;
    // Fresh files when online, so an update shows on the very next visit; the saved copy when offline.
    try {
      const res = await fetch(key);
      if (res.ok && res.type === 'basic') cache.put(key, res.clone()).catch(() => { /* storage full */ });
      return res;
    } catch (err) {
      const hit = await cache.match(key, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match('./');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});

// Lets tests load this file and check the routing and shell list.
if (typeof module === 'object' && module.exports) module.exports = { SHELL, routeFor, cacheKeyFor, CACHE_NAME };
