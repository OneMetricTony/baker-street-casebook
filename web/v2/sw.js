// Minimal service worker: makes the casebook installable. It does not cache anything;
// every request goes to the laptop, so the game is always current.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () { /* network only */ });
