// Guarda la web para que abra sin conexión. VERSION la pone hacer_web.py según el contenido.
const VERSION = 'familia-f19e393838e3';
const BASE = ["./", "./InstrumentSans.woff2", "./app.js", "./estilo.css", "./extra.js", "./fuentes.json", "./icons/apple-touch-icon.png", "./icons/favicon-32.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-192.png", "./icons/maskable-512.png", "./img/bautismo-1878-p.jpg", "./img/bautismo-1890-p.jpg", "./img/bautismo-1902-p.jpg", "./img/boda-1869-p.jpg", "./img/casa-1753-p.jpg", "./img/firma-1753-p.jpg", "./img/firma-1902-p.jpg", "./img/habana-1902-p.jpg", "./img/nacimiento-1883-p.jpg", "./img/poder-1918-p.jpg", "./index.html", "./lugares.json", "./manifest.webmanifest", "./mapa.json", "./personas.json"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('familia-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const red = () => fetch(r).then(x => { if (x.ok) { const c = x.clone(); e.waitUntil(caches.open(VERSION).then(k => k.put(r, c))); } return x; });
  // La página, primero de la red; lo demás, de la copia guardada.
  e.respondWith(r.mode === 'navigate'
    ? red().catch(() => caches.match('./index.html'))
    : caches.open(VERSION).then(k => k.match(r, { ignoreSearch: true })).then(x => x || red()));
});
