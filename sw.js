/* Guarda o app no aparelho: abre sempre da cópia guardada (rápido e funciona sem internet)
   e busca a versão nova por trás para a próxima vez. Os dados NÃO passam por aqui:
   ficam no IndexedDB do aparelho e vão para a nuvem (script.google.com, que este arquivo ignora). */
var CACHE = 'minhas-financas-v1';
var ARQ = ['./', './index.html', './app.css', './manifest.webmanifest', './icone-192.png', './icone-512.png', './icone-512-mask.png',
  './vendor/chart.umd.min.js', './vendor/xlsx.full.min.js',
  './js/logic.js', './js/migrar.js', './js/store.js', './js/espelho.js', './js/nuvem.js', './js/ui.js', './js/ui2.js', './js/ui3.js', './js/forms.js'];
function nada() {}
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARQ.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  var cache = caches.open(CACHE);
  var rede = cache.then(function (c) {
    return fetch(e.request, { cache: 'no-cache' }).then(function (r) {
      if (r && r.ok) c.put(e.request, r.clone());
      return r;
    });
  });
  e.respondWith(cache.then(function (c) {
    return c.match(e.request, { ignoreSearch: true });
  }).then(function (guardada) {
    return guardada || rede.catch(function () { return caches.match('./index.html'); });
  }));
  e.waitUntil(rede.then(nada, nada));
});
