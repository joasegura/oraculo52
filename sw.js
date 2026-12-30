// Guarda todo en la instalación. Al cambiar cualquier archivo, subí el número de VERSION.
const VERSION = 'o52-v2';
const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const ARCHIVOS = ['./', 'index.html', 'estilo.css', 'motor.js', 'app.js', 'mesa3d.js', 'lib/three.js', 'modelos/cartas.glb', 'modelos/pano.jpg', 'modelos/reflejos.jpg', 'cartas/dorso.webp', 'manifest.json', 'icons/icono-192.png', 'icons/icono-512.png',
  'fonts/bodoni-moda-latin-wght-normal.woff2', 'fonts/figtree-latin-wght-normal.woff2',
  ...['P', 'C', 'T', 'D'].flatMap(p => VALORES.flatMap(v => [`audio/${v}${p}.mp3`, `cartas/${v}${p}.webp`]))];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('o52-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
self.addEventListener('notificationclick', e => e.notification.close());
