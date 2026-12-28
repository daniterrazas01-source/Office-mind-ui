// La batería de los droides es de verdad: baja con lo que hacen, sube solo donde cargan, el tiempo cuenta aunque se cierre la página, y
// se organizan alrededor de ella (ir a cargar, no salir si no alcanza, enchufarse, ayudar a quien se quedó sin pila).
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './_oficina.mjs';

const letrero = (o) => o.p.evaluate(() => +/(\d+) ?%/.exec(window.oficinaDepurar.agentes.get('droide-bb8').elNombre.textContent.replace('BB-8', ''))?.[1]);   // lo que se lee en su gafete
const guardado = (o) => o.p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^oficina\./.test(k))));

test('el número de BB-8 no es el mismo a toda hora: cambia con el día, sigue donde se quedó y se mueve mientras se ve', async () => {
  const horas = ['09:10:00', '10:00:00', '10:45:00', '11:30:00'], n = [];
  for (const hora of horas) { const o = await abrir({ hora }); await o.pasar(2); n.push(await letrero(o)); await o.cierra(); }
  assert.ok(new Set(n).size >= 3, `a las ${horas.join(', ')} decía ${n.join(', ')} %`);
  const a = await abrir({ hora: '10:00:00' }); await a.pasar(2); const antes = await letrero(a); await a.pasar(150, { paso: 0.8 }); const luego = await letrero(a), memoria = await guardado(a); await a.cierra();
  assert.notEqual(luego, antes, 'en dos minutos y medio no se movió');
  const b = await abrir({ hora: '10:04:00', sembrado: memoria }); await b.pasar(2); const alAbrir = await letrero(b); await b.cierra();
  assert.ok(Math.abs(alAbrir - luego) <= 12, `se quedó en ${luego} % y minuto y medio después abre en ${alAbrir} %`);
});
