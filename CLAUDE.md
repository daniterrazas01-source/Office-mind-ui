# Oficina · Monitoreo: reglas para modificarla

La oficina publicada en GitHub Pages es la que se usa todos los días. Un cambio en un cuarto no debe mover nada de los demás.

**Cada cambio, en este orden**
1. Leer en `README.md` la parte del cuarto que se va a tocar.
2. Lo que se pueda calcular aparte (reglas, listas, horarios, quién va a dónde) va en un archivo de `src/` con su prueba en `test/`. En `oficina.html` queda solo lo que dibuja o mueve.
3. `npm run revisar`: pruebas, la oficina abierta de verdad y **qué cuartos cambiaron**. Si aparece un cuarto que no se tocó, algo se movió sin querer: ver las fotos en `dist/comparar/`.
4. Si se arregla un error, primero una revisión en `test/navegador/` que lo repita; luego el arreglo.
5. `node tools/version.mjs`, commit, y publicar con `node tools/publicar.mjs` (si algo falla no sube nada).

**Cuidados**
- Los módulos de `src/` no importan otros módulos (la copia de un solo archivo se arma con ellos). Un módulo nuevo se agrega a `MODULOS` en `sw.js`.
- Antes de usar un nombre nuevo de primer nivel en `oficina.html`, buscar que no exista.
- Lo que se guarda en cada aparato (`localStorage`, claves `oficina.*`) puede venir de una versión vieja: leerlo con cuidado y nunca tronar por eso.
- Cada parte del ciclo va dentro de `aSalvo(...)`: si una falla, las demás siguen.
- No subir contraseñas ni llaves. No escribir en la rama `datos` (ahí publica el Mensajero).
- Regresar a una versión: cada una es un commit; `git log -S"var V = '104'" -- sw.js` dice cuál.
