// Guarda la oficina en el teléfono para que abra rápido y también sin internet.
// Los datos en vivo NUNCA se guardan: siempre se piden frescos.
//
// La versión va en tres lados que deben decir lo mismo (la prueba version.test.mjs lo revisa): aquí, en los
// import de oficina.html y en su VERSION. Se cambia con: node tools/version.mjs
// Cada archivo de src/ se pide con su ?v=, así nunca se juntan una página nueva y un archivo viejo.
var V = '108';
var CACHE = 'oficina-monitoreo-v' + V;
var MODULOS = ['reglas', 'demo', 'sesiones', 'tunel', 'pantalla', 'droide', 'limpieza', 'droides', 'letreros', 'gafetes', 'nombres', 'servidores', 'luces', 'supervision', 'arrancones', 'organigrama', 'dragtree', 'lecturas', 'mantenimiento', 'bateria', 'deltrack'];
var FILES = ['./config/oficina.json', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png']
  .concat(MODULOS.map(function(m){ return './src/' + m + '.js?v=' + V; }));
var PACIENCIA = 2500;   // con mala señal, a los 2.5 s usa lo guardado en vez de seguir esperando
var PAGINA = './oficina.html';
var guardado = function(clave){ return caches.open(CACHE).then(function(c){ return c.match(clave); }); };

self.addEventListener('install', function(e){
  // 'reload' = bajarlos de verdad: GitHub deja que el navegador reuse los de hace 10 minutos, y así se colaban viejos
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all([
      c.addAll(FILES.map(function(f){ return new Request(f, { cache: 'reload' }); })),
      fetch(PAGINA + '?v=' + V, { cache: 'reload' }).then(function(r){ if (!r.ok) throw new Error('No bajó la página'); return r.text(); }).then(function(t){
        if (t.indexOf("const VERSION = '" + V + "'") < 0) throw new Error('GitHub todavía manda la página de antes');   // se vuelve a intentar después: nunca se juntan dos versiones
        return c.put(PAGINA, new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
      })
    ]);
  }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e){
  // La versión de antes se queda guardada hasta la siguiente, por si una página abierta todavía la está usando
  var num = function(k){ return +k.replace(/\D/g, ''); };
  e.waitUntil(caches.keys().then(function(keys){
    var viejas = keys.filter(function(k){ return k !== CACHE && /^oficina-monitoreo-v\d+$/.test(k); }).sort(function(p, q){ return num(q) - num(p); });
    return Promise.all(viejas.slice(1).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }).then(function(){ return self.clients.matchAll({ type: 'window' }); })
    .then(function(l){ l.forEach(function(c){ c.postMessage({ oficina: V }); }); }));   // ya está completa: la página se estrena sola
});

/* Primero internet (preguntando siempre si hay algo nuevo); si tarda o no hay, lo guardado */
function primeroRed(url, clave, alLlegar){
  return new Promise(function(sale, falla){
    var reloj = setTimeout(function(){ guardado(clave).then(function(g){ if (g) sale(g); }); }, PACIENCIA);
    fetch(url, { cache: 'no-cache' }).then(function(res){
      clearTimeout(reloj);
      if (res.ok){ if (alLlegar) alLlegar(res.clone()); return sale(res); }
      return guardado(clave).then(function(g){ sale(g || res); });
    }).catch(function(e){ clearTimeout(reloj); guardado(clave).then(function(g){ if (g) sale(g); else falla(e); }); });
  });
}

self.addEventListener('fetch', function(e){
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.cache === 'reload') return;   // los datos en vivo, y lo que pide la reparación: directo de internet
  if (/\/src\//.test(u.pathname) && u.searchParams.has('v')){                // archivo de una versión: no cambia nunca, sale de lo guardado
    e.respondWith(caches.match(e.request).then(function(g){ return g || fetch(e.request); }));
  } else if (/\/config\/oficina\.json$/.test(u.pathname)){
    var clave = new Request('./config/oficina.json');
    e.respondWith(primeroRed(u.href, clave, function(copia){ caches.open(CACHE).then(function(c){ c.put(clave, copia); }); }));
  } else if (e.request.mode === 'navigate'){
    e.respondWith(guardado(PAGINA).then(function(g){ return g || fetch(e.request); }));   // abre al instante con la guardada; la nueva se baja por detrás y se estrena sola
  } else {
    e.respondWith(fetch(e.request).catch(function(err){ return caches.match(e.request, { ignoreSearch: true }).then(function(g){ if (g) return g; throw err; }); }));
  }
});
