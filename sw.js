// Guarda la web para que abra sin conexión. VERSION la pone hacer_web.py según el contenido.
const VERSION = 'familia-40a52fb6f73a';
const BASE = ["./", "./InstrumentSans.woff2", "./app.js", "./documentos.json", "./estilo.css", "./extra.js", "./fuentes.json", "./historias.json", "./icons/apple-touch-icon.png", "./icons/favicon-32.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-192.png", "./icons/maskable-512.png", "./img/bautismo-1847-p.jpg", "./img/bautismo-1877a-p.jpg", "./img/bautismo-1877m-p.jpg", "./img/bautismo-1878-p.jpg", "./img/bautismo-1890-p.jpg", "./img/bautismo-1900-p.jpg", "./img/bautismo-1902-p.jpg", "./img/boda-1842-p.jpg", "./img/boda-1869-p.jpg", "./img/boda-1872-p.jpg", "./img/boda-1898-p.jpg", "./img/casa-1753-p.jpg", "./img/diploma-1973-p.jpg", "./img/firma-1753-p.jpg", "./img/firma-1902-p.jpg", "./img/habana-1902-p.jpg", "./img/marei-1-p.jpg", "./img/marei-2-p.jpg", "./img/marei-3-p.jpg", "./img/marei-4-p.jpg", "./img/marei-5-p.jpg", "./img/marei-6-p.jpg", "./img/marei-7-p.jpg", "./img/marei-8-p.jpg", "./img/nacimiento-1883-p.jpg", "./img/plantel-1971-p.jpg", "./img/poder-1918-p.jpg", "./img/promotores-1973-p.jpg", "./index.html", "./lugares.json", "./manifest.webmanifest", "./mapa.json", "./personas.json"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('familia-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const fija = /\/(img|icons)\/|\.woff2$/.test(r.url);
  const red = () => fetch(r, fija ? {} : { cache: 'no-cache' }).then(x => { if (x.ok) { const c = x.clone(); e.waitUntil(caches.open(VERSION).then(k => k.put(r, c))); } return x; });
  // Imágenes y letra, de la copia guardada; lo demás, primero de la red, para no mezclar versiones.
  const copia = () => caches.open(VERSION).then(k => k.match(r.mode === 'navigate' ? './index.html' : r, { ignoreSearch: true }));
  e.respondWith(fija ? copia().then(x => x || red()) : red().catch(() => copia().then(x => x || Response.error())));
});
