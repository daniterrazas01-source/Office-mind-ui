// Guarda la oficina en el teléfono para que abra rápido y también sin internet.
// Los datos en vivo NUNCA se guardan: siempre se piden frescos.
//
// La versión va en tres lados que deben decir lo mismo (la prueba version.test.mjs lo revisa): aquí, en los
// import de oficina.html y en su VERSION. Se cambia con: node tools/version.mjs
// Cada archivo de src/ se pide con su ?v=, así nunca se juntan una página nueva y un archivo viejo.
var V = '100';
var CACHE = 'oficina-monitoreo-v' + V;
var MODULOS = ['reglas', 'demo', 'sesiones', 'tunel', 'pantalla', 'droide', 'limpieza', 'droides', 'letreros', 'gafetes', 'nombres', 'servidores', 'luces', 'supervision', 'arrancones', 'organigrama', 'dragtree', 'lecturas', 'juego'];
var FILES = ['./', './oficina.html', './config/oficina.json', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png']
  .concat(MODULOS.map(function(m){ return './src/' + m + '.js?v=' + V; }));
var PACIENCIA = 2500;   // con mala señal, a los 2.5 s abre lo guardado en vez de seguir esperando

self.addEventListener('install', function(e){
  // 'reload' = bajarlos de verdad: GitHub deja que el navegador reuse los de hace 10 minutos, y así se colaban viejos
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(FILES.map(function(f){ return new Request(f, { cache: 'reload' }); })); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }));
  self.clients.claim();
});

/* Primero internet (preguntando siempre si hay algo nuevo); si tarda o no hay, lo guardado */
function primeroRed(url, clave, alLlegar){
  return new Promise(function(sale, falla){
    var guardado = function(){ return caches.match(clave); };
    var reloj = setTimeout(function(){ guardado().then(function(g){ if (g) sale(g); }); }, PACIENCIA);
    fetch(url, { cache: 'no-cache' }).then(function(res){
      clearTimeout(reloj);
      if (res.ok){ if (alLlegar) alLlegar(res.clone()); return sale(res); }
      return guardado().then(function(g){ sale(g || res); });
    }).catch(function(e){ clearTimeout(reloj); guardado().then(function(g){ if (g) sale(g); else falla(e); }); });
  });
}

self.addEventListener('fetch', function(e){
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // los datos en vivo: directo
  if (u.searchParams.get('v') === V){                                        // archivo de esta versión: no cambia nunca, sale de lo guardado
    e.respondWith(caches.match(e.request).then(function(g){ return g || fetch(e.request); }));
  } else if (/\/config\/oficina\.json$/.test(u.pathname)){
    var clave = new Request('./config/oficina.json');
    e.respondWith(primeroRed(u.href, clave, function(copia){ caches.open(CACHE).then(function(c){ c.put(clave, copia); }); }));
  } else if (e.request.mode === 'navigate' || /\/(oficina\.html)?$/.test(u.pathname)){
    e.respondWith(primeroRed(u.origin + u.pathname + u.search, './oficina.html'));   // la página guardada solo se cambia junto con sus archivos, al instalar
  } else {
    e.respondWith(fetch(e.request).catch(function(err){ return caches.match(e.request, { ignoreSearch: true }).then(function(g){ if (g) return g; throw err; }); }));
  }
});
