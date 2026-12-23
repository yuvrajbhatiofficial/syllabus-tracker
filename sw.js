/* Offline support. When you change any file, bump VERSION so phones pick up the new copy. */
var PREFIX = 'syllabus-';
var VERSION = PREFIX + 'v1.0.1-lic1';
var FILES = ['./', 'index.html', 'license.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'core.js', 'app.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    // Only this app's old copies are removed, so other apps on the same site keep theirs.
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Pages: try the network first (so updates arrive), fall back to the saved copy after 3 seconds or when offline.
// Everything else: saved copy first.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(new Promise(function (resolve) {
      var done = false;
      function fallback() {
        if (done) return; done = true;
        caches.match('index.html').then(function (r) { resolve(r || Response.error()); });
      }
      var timer = setTimeout(fallback, 3000);
      fetch(req).then(function (res) {
        clearTimeout(timer);
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) {
            c.put('index.html', copy);
            // If something cleared the saved copy (another app on the same site can), save it all again.
            return c.match('app.js').then(function (hit) { if (!hit) return c.addAll(FILES.slice(2)); });
          }).catch(function () { /* storage full: still works online */ });
          if (!done) { done = true; resolve(res); }
        } else fallback();
      }).catch(function () { clearTimeout(timer); fallback(); });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
