// Guarda el dibujo de la oficina en el teléfono para que abra al instante.
// El estado NUNCA se guarda: siempre se pide fresco a GitHub.
var CACHE = 'oficina-monitoreo-v94';
var FILES = ['./', './oficina.html', './src/reglas.js', './src/demo.js', './src/sesiones.js', './src/tunel.js', './src/pantalla.js', './src/droide.js', './src/limpieza.js', './src/droides.js', './src/letreros.js', './src/gafetes.js', './src/nombres.js', './src/servidores.js', './src/luces.js', './src/supervision.js', './src/arrancones.js', './src/organigrama.js', './src/dragtree.js', './config/oficina.json', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function(e){
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;   // GitHub API: directo
  e.respondWith(
    fetch(e.request).then(function(res){
      if (res.ok){ var copia = res.clone(); caches.open(CACHE).then(function(c){ c.put(e.request, copia); }); }
      return res;
    }).catch(function(){
      return caches.match(e.request).then(function(hit){ return hit || caches.match('./oficina.html'); });
    })
  );
});
