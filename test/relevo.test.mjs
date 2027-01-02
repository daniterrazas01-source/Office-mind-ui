import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import worker, { Estado } from '../relevo/worker.js';

// Un "Cloudflare" de mentiras: un solo objeto con almacenamiento en memoria.
function entornoFalso(escritura = 'secreto') {
  const datos = new Map(), env = { ESCRITURA: escritura };
  const objeto = new Estado({ storage: { get: async (k) => datos.get(k), put: async (k, v) => { datos.set(k, structuredClone(v)); } } }, env);
  return Object.assign(env, { ESTADO: { idFromName: () => 'x', get: () => objeto } });
}
const pedir = (env, ruta, opciones) => worker.fetch(new Request('https://relevo.test' + ruta, opciones), env);
const aviso = (env, cuerpo, llave = 'secreto') => pedir(env, '/aviso', { method: 'POST', headers: { Authorization: 'Bearer ' + llave, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });

test('el relevo guarda avisos con llave y los entrega a cualquiera', async () => {
  const env = entornoFalso();
  assert.equal((await aviso(env, { id: 'ses-1', nombre: 'Prueba' }, 'mala')).status, 401);
  assert.equal((await aviso(env, { nombre: 'sin id' })).status, 400);
  assert.equal((await aviso(env, { id: 'ses-1', nombre: 'Prueba', area: 'biblioteca', actividad: 'Leyendo a.js', estado: 'trabajando', dispositivo: 'nube', intruso: 'x', archivo: { nombre: 'a.js', tipo: 'editado' } })).status, 200);
  await aviso(env, { id: 'ses-2', nombre: 'Otra', estado: 'trabajando' });
  const r = await pedir(env, '/estado');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  const estado = await r.json();
  assert.deepEqual(estado.agentes.map((a) => a.id).sort(), ['ses-1', 'ses-2']);
  const uno = estado.agentes.find((a) => a.id === 'ses-1');
  assert.equal(uno.area, 'biblioteca');
  assert.equal(uno.intruso, undefined);
  assert.ok(Date.parse(uno.actualizado) > 0);
  assert.equal(estado.archivos_recientes[0].nombre, 'a.js');
});

test('avisar "esperando" no reinicia el plazo de 24 h', async () => {
  const env = entornoFalso();
  await aviso(env, { id: 'ses-1', estado: 'trabajando' });
  const antes = (await (await pedir(env, '/estado')).json()).agentes[0].ultima_actividad;
  await new Promise((r) => setTimeout(r, 15));
  await aviso(env, { id: 'ses-1', estado: 'esperando' });
  const despues = (await (await pedir(env, '/estado')).json()).agentes[0];
  assert.equal(despues.ultima_actividad, antes);
  assert.notEqual(despues.actualizado, antes);
});

test('el hook manda al relevo lo que hace la sesión', async () => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => { cuerpo += c; });
    req.on('end', () => { recibidos.push({ ruta: req.url, llave: req.headers.authorization, cuerpo: JSON.parse(cuerpo) }); res.end('{"ok":true}'); });
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-'));
  const transcript = path.join(dir, 't.jsonl');
  fs.writeFileSync(transcript, JSON.stringify({ type: 'ai-title', aiTitle: 'Prueba del hook' }) + '\n' + JSON.stringify({ type: 'assistant', message: { model: 'claude-opus-5-5' } }) + '\n');
  const correr = (evento) => new Promise((resolve) => {
    const env = { ...process.env, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'secreto', OFICINA_EQUIPO: 'Aparato de prueba', TMPDIR: dir };
    import('node:child_process').then(({ execFile }) => {
      const h = execFile('python3', ['relevo/oficina_aviso.py'], { env }, () => resolve());
      h.stdin.end(JSON.stringify({ session_id: 'abcd1234-ef', transcript_path: transcript, cwd: '/home/yo/mi-proyecto', ...evento }));
    });
  });
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'WebSearch', tool_input: {} });
  await correr({ hook_event_name: 'Stop' });
  await correr({ session_id: 'otra5678-ef', hook_event_name: 'PreToolUse', tool_name: 'mcp__Higgsfield__generate_image', tool_input: {} });   // otra sesión: la misma espera 15 s entre avisos
  await correr({ session_id: 'lap98765-ef', hook_event_name: 'PreToolUse', tool_name: 'mcp__claude_ai_Higgsfield__generate_video', tool_input: {} });   // así se llama el conector en la laptop
  await correr({ session_id: 'mod11111-ef', hook_event_name: 'PreToolUse', tool_name: 'mcp__Higgsfield__generate_3d', tool_input: {} });   // un modelo 3D: al Área de Diseño 3D
  await correr({ session_id: 'mod22222-ef', hook_event_name: 'PreToolUse', tool_name: 'mcp__blender__execute_code', tool_input: {} });
  servidor.close();
  const de3D = recibidos.splice(4);
  assert.equal(de3D.length, 2);
  for (const r of de3D) assert.deepEqual([r.cuerpo.area, r.cuerpo.actividad], ['diseno 3d', 'Modelando en 3D']);
  assert.equal(recibidos.length, 4);
  assert.equal(recibidos[0].ruta, '/aviso');
  assert.equal(recibidos[0].llave, 'Bearer secreto');
  assert.deepEqual([recibidos[0].cuerpo.area, recibidos[0].cuerpo.actividad, recibidos[0].cuerpo.modelo, recibidos[0].cuerpo.nombre, recibidos[0].cuerpo.equipo],
    ['internet', 'Buscando en internet', 'opus', 'Prueba del hook', 'Aparato de prueba']);
  assert.deepEqual([recibidos[1].cuerpo.area, recibidos[1].cuerpo.estado], ['descanso', 'esperando']);
  for (const i of [2, 3]) assert.deepEqual([recibidos[i].cuerpo.area, recibidos[i].cuerpo.actividad], ['centro de diseno', 'Creando con Higgsfield'], 'quien usa Higgsfield va a su estación');
});

test('quien deja algo en segundo plano sigue trabajando hasta que acaba', { timeout: 20000 }, async (prueba) => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => { recibidos.push(JSON.parse(t)); res.end('{}'); }); });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  prueba.after(() => servidor.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')), { execFile } = await import('node:child_process');
  const correr = (evento, cwd = '/home/yo/fondos') => new Promise((resolve) => {
    const env = { ...process.env, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'secreto', TMPDIR: dir };
    execFile('python3', ['relevo/oficina_aviso.py'], { env }, () => resolve()).stdin.end(JSON.stringify({ session_id: 'fondo1', cwd, ...evento }));
  });
  const ultimo = () => { const x = recibidos.at(-1); return [x.estado, x.area, x.actividad, x.modo]; };
  const video = { id: 'b1', type: 'shell', status: 'running', description: 'Armar los dos videos en 4K', command: './arma.sh' };
  const servidorWeb = { id: 'b2', type: 'shell', status: 'running', description: 'Servidor de prueba', command: 'python3 -m http.server 8765' };
  await correr({ hook_event_name: 'Stop', background_tasks: [video, servidorWeb] });
  assert.deepEqual(ultimo(), ['trabajando', 'escritorio', 'Procesando: Armar los dos videos en 4K', 'segundo plano']);
  await correr({ hook_event_name: 'Notification', notification_type: 'idle_prompt' });
  assert.equal(recibidos.length, 1, 'el aviso de "sin actividad" no lo manda a descansar');
  await correr({ hook_event_name: 'Stop', background_tasks: [servidorWeb] });
  assert.deepEqual(ultimo(), ['esperando', 'descanso', 'Esperando instrucciones', 'normal'], 'un servidor prendido no es trabajo');
  await correr({ hook_event_name: 'Stop', background_tasks: [{ id: 'a1', type: 'subagent', status: 'running', description: 'Buscar música' }] });
  assert.deepEqual(ultimo(), ['trabajando', 'sala de juntas', 'Coordinando a sus agentes', 'segundo plano']);
  await correr({ hook_event_name: 'Stop', background_tasks: [] });
  assert.equal(ultimo()[0], 'esperando');
  await correr({ hook_event_name: 'Notification', notification_type: 'idle_prompt' });
  assert.equal(ultimo()[0], 'esperando');
  const privada = path.join(dir, 'privada'); fs.mkdirSync(path.join(privada, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(privada, '.claude', 'oficina.json'), JSON.stringify({ id: 'ses-calleros', nombre: 'Calleros', privado: true }));
  await correr({ session_id: 'priv1', hook_event_name: 'Stop', background_tasks: [video] }, privada);
  assert.deepEqual(ultimo(), ['trabajando', 'escritorio', 'Procesando en segundo plano', 'segundo plano'], 'la privada no dice qué procesa');
  assert.equal(JSON.stringify(recibidos.at(-1)).includes('4K'), false);
});

test('una sesión que orquesta manda a cada agente por separado y lo quita cuando termina', { timeout: 20000 }, async (prueba) => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => { recibidos.push(JSON.parse(t)); res.end('{}'); }); });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  prueba.after(() => servidor.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')), transcript = path.join(dir, 't.jsonl'), sub = path.join(dir, 't', 'subagents');
  fs.mkdirSync(sub, { recursive: true }); fs.writeFileSync(transcript, '');
  const ficha = (id, x) => fs.writeFileSync(path.join(sub, `agent-${id}.meta.json`), JSON.stringify({ agentType: 'general-purpose', ...x }));
  for (const [id, description] of [['a1', 'Renderizar el intro'], ['b2', 'Buscar música libre']]) { ficha(id, { description }); fs.writeFileSync(path.join(sub, `agent-${id}.jsonl`), JSON.stringify({ type: 'assistant', message: { model: 'claude-sonnet-5-6', stop_reason: 'tool_use' } }) + '\n'); }
  const { execFile } = await import('node:child_process');
  const correr = (evento) => new Promise((resolve) => {
    const env = { ...process.env, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'secreto', TMPDIR: dir };
    execFile('python3', ['relevo/oficina_aviso.py'], { env }, () => resolve()).stdin.end(JSON.stringify({ session_id: 'jefe1', transcript_path: transcript, cwd: '/home/yo/videos', ...evento }));
  });
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: {} });
  await Promise.all([correr({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { description: 'Correr Blender' }, agent_id: 'a1' }), correr({ hook_event_name: 'PreToolUse', tool_name: 'WebSearch', tool_input: {}, agent_id: 'b2' })]);
  const de = (id) => recibidos.filter((x) => x.id === id);
  assert.deepEqual(de('ses-jefe1~a1').map((x) => [x.nombre, x.actividad, x.area, x.modelo]), [['Renderizar el intro', 'Correr Blender', 'escritorio', 'sonnet']]);
  assert.deepEqual(de('ses-jefe1~b2').map((x) => [x.nombre, x.area]), [['Buscar música libre', 'internet']]);
  ficha('a1', { description: 'Renderizar el intro', finished: true });
  await correr({ hook_event_name: 'Stop' });
  assert.equal(de('ses-jefe1~a1').at(-1).quitar, true, 'el que terminó se va');
  assert.equal(de('ses-jefe1~b2').some((x) => x.quitar), false, 'el que sigue trabajando se queda');
  await correr({ hook_event_name: 'SubagentStop', agent_id: 'b2' });
  assert.equal(de('ses-jefe1~b2').at(-1).quitar, true);
});

test('al cerrar el turno se van sus agentes, aunque no haya registro de que acabaron', { timeout: 20000 }, async (prueba) => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => { recibidos.push(JSON.parse(t)); res.end('{}'); }); });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  prueba.after(() => servidor.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')), { execFile } = await import('node:child_process');
  const correr = (evento) => new Promise((resolve) => {
    const env = { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'x' };
    execFile('python3', ['relevo/oficina_aviso.py'], { env }, () => resolve()).stdin.end(JSON.stringify({ session_id: 'hilo9', ...evento }));
  });
  const quitados = () => recibidos.filter((x) => x.quitar).map((x) => x.id);
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {}, agent_id: 'a1' });
  await correr({ hook_event_name: 'Stop', background_tasks: [{ type: 'subagent', status: 'running' }] });
  assert.deepEqual(quitados(), [], 'el que sigue en segundo plano se queda');
  await correr({ hook_event_name: 'Stop', background_tasks: [] });
  assert.deepEqual(quitados(), ['ses-hilo9~a1']);
});

test('un hilo de DelTrack se marca con su proyecto, por su mensaje o porque lo dice él', { timeout: 20000 }, async (prueba) => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => { recibidos.push(JSON.parse(t)); res.end('{}'); }); });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  prueba.after(() => servidor.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')), { execFile } = await import('node:child_process');
  const env = (ses) => ({ PATH: process.env.PATH, HOME: dir, TMPDIR: dir, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'x',
    CLAUDE_CODE_REMOTE: 'true', CLAUDE_CODE_PROJECTS_SESSION: '1', CLAUDE_CODE_SESSION_ID: ses });
  const correr = (ses, evento) => new Promise((resolve) => {
    execFile('python3', ['relevo/oficina_aviso.py'], { env: env(ses) }, (e, sale) => resolve(sale)).stdin.end(JSON.stringify({ session_id: ses, cwd: '/home/user/Office-mind-ui', ...evento }));
  });
  const despierta = (nombre) => `<wake reason="mention" current-time="x">\n  <project id="chan_01abc" name="${nombre}" type="project">\n    <thread>hola</thread>`;
  await correr('hilo1', { hook_event_name: 'SessionStart' }); assert.equal(recibidos.length, 0, 'recién abierto no sabe de qué proyecto es: no sale un monito de más');
  await correr('hilo1', { hook_event_name: 'UserPromptSubmit', prompt: despierta('DelTrack') });
  const a = recibidos.at(-1);
  assert.deepEqual([a.proyecto, a.nombre, a.dispositivo], ['DelTrack', 'Hilo nuevo', 'nube'], 'ni el aviso del sistema de nombre ni «laptop»');
  await correr('otro1', { hook_event_name: 'UserPromptSubmit', prompt: despierta('Otro proyecto') });
  assert.equal(recibidos.at(-1).proyecto, 'Office-mind-ui', 'de otros proyectos no sale el nombre');
  const charla = path.join(dir, 'hilo3.jsonl'); fs.writeFileSync(charla, JSON.stringify({ type: 'user', message: { content: despierta('DelTrack') } }) + '\n');
  await correr('hilo3', { hook_event_name: 'SessionStart', transcript_path: charla }); assert.equal(recibidos.at(-1).proyecto, 'DelTrack', 'uno que se retoma lo lee de su conversación');
  const pide = await correr('hilo2', { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: {} });
  assert.match(pide, /--proyecto/);
  await new Promise((resolve) => execFile('python3', ['relevo/oficina_aviso.py', '--tema', 'Sonda por USB', '--proyecto', 'deltrack'], { env: env('hilo2') }, () => resolve()));
  await correr('hilo2', { hook_event_name: 'Stop' });
  assert.deepEqual([recibidos.at(-1).proyecto, recibidos.at(-1).nombre], ['DelTrack', 'Sonda por USB']);
});

test('sin secreto en Cloudflare, la primera llave que llega a /llave se queda y ya no se cambia', async () => {
  const env = entornoFalso('');
  assert.equal((await aviso(env, { id: 'a' }, 'cualquier-cosa-larga')).status, 401, 'sin llave todavía nadie escribe');
  const llave = (l) => pedir(env, '/llave', { method: 'POST', headers: { Authorization: 'Bearer ' + l } });
  assert.equal((await llave('corta')).status, 400);
  assert.equal((await llave('una-llave-larga-de-prueba')).status, 200);
  assert.equal((await llave('otra-llave-larga-de-prueba')).status, 409, 'ya no se cambia');
  assert.equal((await aviso(env, { id: 'a' }, 'otra-llave-larga-de-prueba')).status, 401);
  assert.equal((await aviso(env, { id: 'a', nombre: 'Uno' }, 'una-llave-larga-de-prueba')).status, 200);
  const e = await (await pedir(env, '/estado')).json();
  assert.equal(e.agentes[0].nombre, 'Uno');
});

test('con el secreto ESCRITURA puesto, /llave no hace nada', async () => {
  const env = entornoFalso('secreto');
  assert.equal((await pedir(env, '/llave', { method: 'POST', headers: { Authorization: 'Bearer una-llave-larga-de-prueba' } })).status, 409);
});

test('la sesión privada de Calleros no manda título, carpeta, archivos ni lo que hace', async () => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => { cuerpo += c; });
    req.on('end', () => { recibidos.push(cuerpo); res.end('{"ok":true}'); });
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-')), casa = path.join(dir, 'SECRETO-carpeta');
  fs.mkdirSync(path.join(casa, '.claude'), { recursive: true });
  const ficha = path.join(casa, '.claude', 'oficina.json'), transcript = path.join(dir, 't.jsonl');
  fs.writeFileSync(ficha, JSON.stringify({ id: 'ses-calleros', nombre: 'Calleros', privado: true }));
  fs.writeFileSync(transcript, JSON.stringify({ type: 'ai-title', aiTitle: 'SECRETO título' }) + '\n' + JSON.stringify({ type: 'assistant', message: { model: 'claude-opus-5-5' } }) + '\n');
  fs.mkdirSync(path.join(dir, 't', 'subagents'), { recursive: true }); fs.writeFileSync(path.join(dir, 't', 'subagents', 'agent-a1.meta.json'), JSON.stringify({ description: 'SECRETO encargo' }));
  const { execFile } = await import('node:child_process');
  let n = 0;
  const correr = (evento) => new Promise((resolve) => {
    const env = { ...process.env, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: 'x', TMPDIR: dir, CLAUDE_PROJECT_DIR: casa };
    const h = execFile('python3', ['relevo/oficina_aviso.py'], { env }, () => resolve());
    h.stdin.end(JSON.stringify({ session_id: 'ses' + (n++), transcript_path: transcript, cwd: casa, ...evento }));   // otra sesión cada vez: sin la espera de 15 s
  });
  await correr({ hook_event_name: 'UserPromptSubmit', prompt: 'SECRETO mensaje' });
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: '/x/SECRETO.txt' } });
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls SECRETO', description: 'SECRETO comando' } });
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'Read', agent_id: 'a1', tool_input: { file_path: '/x/SECRETO.txt' } });
  await correr({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'py supervisar.py' } });
  await correr({ hook_event_name: 'Stop' });
  await correr({ hook_event_name: 'SessionEnd' });
  assert.equal(recibidos.length, 8);
  assert.ok(!recibidos.join().includes('SECRETO'), recibidos.join('\n'));
  const todos = recibidos.map((c) => JSON.parse(c)), cuerpos = todos.filter((c) => !c.id.includes('~'));
  assert.deepEqual(todos.filter((c) => c.id.includes('~')).map((c) => [c.nombre, c.titulo, c.actividad]), [['Agente', '', 'Leyendo']], 'su agente sale sin decir su encargo');
  assert.ok(cuerpos.every((c) => c.id === 'ses-calleros'));
  assert.deepEqual([cuerpos[1].nombre, cuerpos[1].titulo, cuerpos[1].actividad], ['Calleros', 'Calleros', 'Trabajando']);
  assert.deepEqual([cuerpos[4].area, cuerpos[4].actividad], ['sala de juntas', 'Supervisando las sesiones']);
  assert.equal(cuerpos[6].quitar, true);
  fs.writeFileSync(ficha, '{ mal escrita');                         // si la ficha se descompone, no avisa nada
  await correr({ hook_event_name: 'UserPromptSubmit', prompt: 'SECRETO' });
  servidor.close();
  assert.equal(recibidos.length, 8);
});

test('el instalador deja a Calleros sin Remote Control y no toca lo demás', () => {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-casa-')), en = (...p) => path.join(casa, ...p);
  fs.mkdirSync(en('.claude')); fs.mkdirSync(en('OneDrive', 'Desktop'), { recursive: true });
  const general = JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'py oficina_aviso.py' }] }] }, otra: 1 });
  fs.writeFileSync(en('.claude', 'settings.json'), general);
  fs.writeFileSync(en('.claude', 'oficina_relevo.json'), '{"url":"https://x.test"}');
  fs.writeFileSync(en('.claude', 'oficina_aviso.py'), 'viejo');
  const correr = () => execFileSync('python3', ['laptop/instalar_calleros.py'], { env: { ...process.env, HOME: casa, OFICINA_FUENTE: process.cwd() }, encoding: 'utf8' });
  correr();
  assert.equal(fs.readFileSync(en('.claude', 'settings.json'), 'utf8'), general);
  assert.equal(fs.readFileSync(en('.claude', 'oficina_aviso.py.anterior'), 'utf8'), 'viejo');
  assert.equal(fs.readFileSync(en('.claude', 'oficina_aviso.py'), 'utf8'), fs.readFileSync('relevo/oficina_aviso.py', 'utf8'));
  const ajustes = en('CALLEROS', '.claude', 'settings.json');
  fs.writeFileSync(ajustes, JSON.stringify({ ...JSON.parse(fs.readFileSync(ajustes, 'utf8')), model: 'opus' }));
  fs.writeFileSync(en('CALLEROS', 'CLAUDE.md'), 'mis notas');
  correr();                                                          // la segunda vez respeta lo que ya cambiaste
  assert.deepEqual(JSON.parse(fs.readFileSync(ajustes, 'utf8')), { disableRemoteControl: true, remoteControlAtStartup: false, model: 'opus' });
  assert.equal(fs.readFileSync(en('CALLEROS', 'CLAUDE.md'), 'utf8'), 'mis notas');
  assert.ok(fs.existsSync(en('OneDrive', 'Desktop', 'Calleros.bat')));
});

test('una sesión toma el puesto de DragTree sin carpeta, solo una a la vez, y lo conserva con /clear', async (prueba) => {
  const recibidos = [];
  const servidor = http.createServer((req, res) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => { recibidos.push(JSON.parse(t)); if (req.headers.authorization !== 'Bearer buena') res.statusCode = 401; res.end('{}'); }); });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  prueba.after(() => servidor.close());
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-casa-')); fs.mkdirSync(path.join(casa, '.claude'));
  const { execFile } = await import('node:child_process');
  const correr = (args, sesion, evento, llave = 'buena') => new Promise((resolve) => {
    const env = { ...process.env, HOME: casa, TMPDIR: casa, OFICINA_RELEVO_URL: `http://127.0.0.1:${servidor.address().port}`, OFICINA_RELEVO_LLAVE: llave, OFICINA_DISPOSITIVO: 'laptop', OFICINA_EQUIPO: 'Laptop 2', CLAUDE_CODE_SESSION_ID: sesion };
    delete env.CLAUDE_PROJECT_DIR;
    execFile('python3', ['relevo/oficina_aviso.py', ...args], { env }, (e, salida) => resolve(salida)).stdin.end(evento ? JSON.stringify({ session_id: sesion, cwd: '/x/claude menoria', ...evento }) : '');
  });
  const hook = async (sesion, evento) => { const n = recibidos.length; await correr([], sesion, evento); return recibidos.slice(n).map((r) => [r.id, r.quitar ? 'quitar' : r.actividad]); };
  const lee = { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: '/x/reglas.md' } };
  assert.match(await correr(['--monito', 'Drag Tree'], 'aaa-1', null, 'mala'), /OJO: la oficina no aceptó la llave/);
  assert.match(await correr(['--monito', 'Otro'], 'aaa-1'), /OJO: no existe/);
  assert.match(await correr(['--monito', 'Drag Tree'], 'aaa-1'), /^Listo: esta sesión ya es DragTree/);
  assert.deepEqual(await hook('aaa-1', lee), [['ses-aaa1', 'quitar'], ['ses-dragtree', 'Leyendo reglas.md']]);
  assert.deepEqual(await hook('bbb-2', lee), [['ses-bbb2', 'Leyendo reglas.md']], 'otra sesión de la misma carpeta es visitante');
  await hook('aaa-1', { hook_event_name: 'SessionEnd', reason: 'clear' });
  assert.equal((await hook('ccc-3', { hook_event_name: 'SessionStart', source: 'clear' })).at(-1)[0], 'ses-dragtree', 'al limpiar se lleva el puesto');
  assert.deepEqual(await hook('aaa-1', { hook_event_name: 'Stop' }), [['ses-aaa1', 'Esperando instrucciones']]);
  assert.match(await correr(['--monito', 'DragTree', 'privado'], 'bbb-2'), /^Listo/);
  assert.equal((await hook('ccc-3', { hook_event_name: 'Stop' }))[0][0], 'ses-ccc3', 'el puesto pasó a la última que lo pidió');
  await hook('bbb-2', { hook_event_name: 'Stop' });
  await hook('bbb-2', { hook_event_name: 'UserPromptSubmit', prompt: 'SECRETO' });
  assert.ok(!JSON.stringify(recibidos.slice(-2)).includes('SECRETO') && recibidos.at(-1).proyecto === '');
});
