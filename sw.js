// Service worker: guarda o app para funcionar sem internet.
// Ao publicar uma versão nova, mude VERSION (é assim que os celulares percebem a atualização).
const VERSION = '2026-12-19.1';
const SHELL = `shell-${VERSION}`;
const DATA = 'data-v1';
const IMG = 'img-v1';
const TILES = 'tiles-v2'; // v1 tinha imagens do CARTO com a marca "API KEY REQUIRED"

const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/util.js', 'js/icons.js', 'js/legacy-emoji.js', 'js/store.js', 'js/ui.js', 'js/lines.js', 'js/sync.js', 'js/firebase-config.js', 'js/map-config.js', 'js/stay.js', 'js/gastos-calc.js', 'js/fixpos.js', 'js/import-roteiro.js',
  'js/views/explore.js', 'js/views/place.js', 'js/views/map.js', 'js/views/roteiro.js', 'js/views/settings.js', 'js/views/gastos.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'vendor/leaflet/images/marker-icon.png', 'vendor/leaflet/images/marker-shadow.png', 'vendor/leaflet/images/layers.png',
  'vendor/fonts/dmserif-latin.woff2', 'vendor/fonts/dmserif-latin-ext.woff2', 'vendor/fonts/dmserif-italic-latin.woff2', 'vendor/fonts/dmserif-italic-latin-ext.woff2',
  'vendor/fonts/intertight-latin.woff2', 'vendor/fonts/intertight-latin-ext.woff2', 'vendor/fonts/jetbrainsmono-latin.woff2', 'vendor/fonts/jetbrainsmono-latin-ext.woff2',
  'vendor/firebase.js',
  'img/hero/london.jpg', 'img/hero/madrid.jpg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'data/london.json', 'data/madrid.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    // cache: 'reload' garante pegar a versão nova do servidor, não do cache HTTP
    await Promise.all(FILES.map(async (f) => {
      try {
        const r = await fetch(new Request(f, { cache: 'reload' }));
        if (r.ok) await c.put(f, r.clone());
        if (f.startsWith('data/') && r.ok) await (await caches.open(DATA)).put(f, r);
      } catch (err) { /* sem rede: tenta na próxima */ }
    }));
    // entra em uso logo, sem esperar alguém tocar no aviso (o app recarrega sozinho)
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if ((k.startsWith('shell-') && k !== SHELL) || (k.startsWith('tiles-') && k !== TILES)) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

async function cacheFirst(req, cacheName, { limit } = {}) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, { ignoreVary: true });
  if (hit) return hit;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === 'opaque') {
      await c.put(req, r.clone());
      if (limit && Math.random() < 0.02) trim(cacheName, limit);
    }
    return r;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}
async function trim(cacheName, limit) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - limit; i++) await c.delete(keys[i]);
}
// conteúdo: responde na hora com o que está guardado e atualiza por trás
// (a versão nova aparece na próxima vez que o app abrir)
async function staleWhileRevalidate(e, req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req, { cache: 'no-cache' }).then(async (r) => { if (r.ok) await c.put(req, r.clone()); return r; }).catch(() => null);
  e.waitUntil(net);
  if (hit) return hit;
  const r = await net;
  return r || new Response('{"places":[],"foods":[],"subs":[]}', { headers: { 'Content-Type': 'application/json' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    const path = url.pathname.slice(self.registration.scope.length - location.origin.length);
    // calendário dos gastos: o app monta o .ics no próprio celular e guarda no cache "ics";
    // abrir este endereço faz o Safari oferecer "Adicionar ao Calendário" (nada vai para servidor)
    if (path === 'cal/gastos.ics') {
      e.respondWith((async () => (await caches.match(req, { cacheName: 'ics', ignoreSearch: true }))
        || new Response('Abra pelo app: aba Gastos → Pôr no Calendário.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))());
      return;
    }
    if (req.mode === 'navigate') {
      e.respondWith((async () => (await caches.match('index.html', { cacheName: SHELL })) || fetch(req))());
      return;
    }
    if (path.startsWith('data/')) { e.respondWith(staleWhileRevalidate(e, req, DATA)); return; }
    // capas (img/hero) vêm guardadas junto com o app; as demais imagens, no cache de imagens
    if (path.startsWith('img/')) { e.respondWith((async () => (await caches.match(req, { cacheName: SHELL })) || cacheFirst(req, IMG))()); return; }
    e.respondWith((async () => {
      const hit = await caches.match(req, { cacheName: SHELL, ignoreSearch: true });
      return hit || fetch(req);
    })());
    return;
  }
  if (url.hostname === 'tile.openstreetmap.org' || url.hostname.endsWith('basemaps.cartocdn.com')) { e.respondWith(cacheFirst(req, TILES, { limit: 4000 })); return; }
  if (url.hostname === 'upload.wikimedia.org') { e.respondWith(cacheFirst(req, IMG)); return; }
  // Firebase/Google e demais: direto para a rede
});
