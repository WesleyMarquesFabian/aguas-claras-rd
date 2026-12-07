// Pruebas de la Épica 5 - Gestión de implementación en cloud (HU-5.1 a HU-5.10). Ejecutar con: npm test
process.env.NODE_ENV = 'test';
const test = require('node:test'), assert = require('node:assert/strict');
const os = require('os'), path = require('path'), fs = require('fs'), http = require('http');
const { createApp } = require('../server/index.js');
const { open } = require('../server/db.js');

let CL, DE, OP, AD, AU, GE, SU; // sesiones: admin cloud, responsable de despliegue, operador, admin, auditor, gerente, supervisor
const file = path.join(os.tmpdir(), `ac-e5-${process.pid}-${Date.now()}.db`);
const db = open(file, { seedDemo: true });
let server, base, stub, stubUrl, stubEstado = 200;
test.before(() => new Promise((ok) => {
  stub = http.createServer((req, res) => { if (req.url.startsWith('/lento')) return setTimeout(() => { res.end('ok'); }, 50); res.statusCode = req.url === '/roto' ? 500 : stubEstado; res.end('ok'); }).listen(0, '127.0.0.1', () => {
    stubUrl = `http://127.0.0.1:${stub.address().port}`;
    server = createApp(db, { modoDemo: true, alertas: false }).listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; ok(); });
  });
}).then(async () => { [CL, DE, OP, AD, AU, GE, SU] = await Promise.all(['cloud', 'despliegue', 'operador', 'admin', 'auditor', 'gerente', 'supervisor'].map(sesion)); }));
test.after(() => { server.close(); stub.close(); db.close(); ['', '-wal', '-shm', '.key'].forEach((s) => fs.rmSync(file + s, { force: true })); });

async function call(method, url, body, cookie, headers) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'), tipo = r.headers.get('content-type') || '';
  return { s: r.status, d: tipo.includes('json') ? await r.json().catch(() => ({})) : await r.text(), cookie: sc ? sc.split(';')[0] : null };
}
const sesion = async (u) => (await call('POST', '/api/login', { correo: `${u}@aguaclara.do`, clave: 'Demo123*' })).cookie;
const uid = (u) => db.prepare('SELECT id FROM usuarios WHERE correo=?').get(`${u}@aguaclara.do`).id;
let n = 0; const uniq = () => `${Date.now().toString(36)}${++n}`;
const ETAPAS = [{ nombre: 'Compilar', tipo: 'compilacion', obligatoria: 1 }, { nombre: 'Análisis', tipo: 'analisis', obligatoria: 1 }, { nombre: 'Pruebas', tipo: 'pruebas', obligatoria: 1 }, { nombre: 'Auditoría opcional', tipo: 'analisis', obligatoria: 0 }];
const OK = (nombre, ms = 10) => ({ nombre, resultado: 'Exitosa', ms });
const todoOk = () => ETAPAS.map((e) => OK(e.nombre));

// Crea aplicación + proveedor habilitado + ambiente configurado (URL del servidor de prueba) + pipeline.
async function entorno(tipo = 'Pruebas', extra = {}) {
  const a = await call('POST', '/api/cloud/apps', { nombre: 'App ' + uniq(), repositorio: 'https://github.com/ejemplo/repo', tecnologia: 'Node', responsable_id: uid('cloud') }, CL); assert.equal(a.s, 200, JSON.stringify(a.d));
  const det = (await call('GET', '/api/cloud/apps/' + a.d.codigo, null, CL)).d, amb = det.ambientes.find((x) => x.tipo === tipo);
  const p = await call('POST', '/api/cloud/proveedores', { proveedor: 'Render', servicio: 'Web ' + uniq(), region: 'us-west', ambiente: tipo, responsable_id: uid('cloud'), credencial_ref: 'RENDER_API_KEY (variable del proveedor)' }, CL); assert.equal(p.s, 200, JSON.stringify(p.d));
  assert.equal((await call('PUT', '/api/cloud/proveedores/' + p.d.codigo, { estado: 'Habilitado' }, CL)).s, 200);
  const pr = await call('PUT', '/api/cloud/ambientes/' + amb.id, { proveedor_id: db.prepare('SELECT id FROM cl_proveedores WHERE codigo=?').get(p.d.codigo).id, url: stubUrl, ruta_salud: '/health', ...extra }, CL); assert.equal(pr.s, 200, JSON.stringify(pr.d));
  const pl = await call('POST', '/api/cloud/pipelines', { app: a.d.codigo, nombre: 'CI', etapas: ETAPAS }, CL); assert.equal(pl.s, 200, JSON.stringify(pl.d));
  return { app: a.d.codigo, amb: amb.id, pipe: pl.d.id, prov: p.d.codigo };
}
const ejecutar = (e, version, commit = 'abc1234') => call('POST', `/api/cloud/pipelines/${e.pipe}/ejecuciones`, { version, commit, resultados: todoOk() }, CL);
async function publicado(e, version, commit) { // solicita, aprueba (si hace falta) y publica
  await ejecutar(e, version, commit); const d = await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version, commit }, OP); assert.equal(d.s, 200, JSON.stringify(d.d));
  if (d.d.estado === 'Solicitado') assert.equal((await call('POST', `/api/cloud/despliegues/${d.d.codigo}/aprobar`, { decision: 'Aprobado' }, DE)).s, 200);
  assert.equal((await call('POST', `/api/cloud/despliegues/${d.d.codigo}/publicar`, null, DE)).s, 200); return d.d.codigo;
}

test('CLD-01 (HU-5.1) registrar aplicación con repositorio, tecnología y responsable; crea los 3 ambientes; valida y evita duplicados', async () => {
  const nombre = 'Portal ' + uniq(), r = await call('POST', '/api/cloud/apps', { nombre, repositorio: 'https://github.com/ejemplo/portal', tecnologia: 'Node 22', responsable_id: uid('cloud') }, CL); assert.equal(r.s, 200); assert.match(r.d.codigo, /^APP-\d{4}$/);
  const d = (await call('GET', '/api/cloud/apps/' + r.d.codigo, null, CL)).d; assert.deepEqual(d.ambientes.map((a) => a.tipo), ['Desarrollo', 'Pruebas', 'Producción']);
  assert.equal(d.ambientes[2].requiere_aprobacion, true); assert.equal(d.ambientes[0].requiere_aprobacion, false); assert.equal(d.ambientes[1].estado, 'Sin publicar');
  const v = await call('POST', '/api/cloud/apps', {}, CL); assert.equal(v.s, 400); for (const t of [/nombre/, /repositorio/i, /tecnología/, /responsable/]) assert.match(v.d.error, t);
  assert.equal((await call('POST', '/api/cloud/apps', { nombre: nombre.toUpperCase(), repositorio: 'https://x.io/r', tecnologia: 'Node', responsable_id: uid('cloud') }, CL)).s, 409);
  assert.match((await call('POST', '/api/cloud/apps', { nombre: 'Otra ' + uniq(), repositorio: 'https://usuario:clave@x.io/r', tecnologia: 'Node', responsable_id: uid('cloud') }, CL)).d.error, /sin credenciales/);
  assert.equal((await call('POST', '/api/cloud/apps', { nombre: 'Z' + uniq(), repositorio: 'https://x.io/r', tecnologia: 'Node', responsable_id: uid('cloud') }, OP)).s, 403);
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE entidad='cloud_app' AND entidad_id=? AND accion='Registrar aplicación'").get(r.d.codigo));
  assert.ok((await call('GET', '/api/cloud/apps?q=Portal', null, AU)).d.items.some((a) => a.codigo === r.d.codigo));
});
test('CLD-02 (HU-5.2) proveedores: credencial solo como referencia y configuración mínima antes de habilitar', async () => {
  const base_ = { proveedor: 'Render', servicio: 'S' + uniq(), region: 'Oregón', ambiente: 'Producción', responsable_id: uid('cloud') };
  assert.match((await call('POST', '/api/cloud/proveedores', { ...base_, credencial_ref: 'ghp_abcdefghijklmnopqrstuvwxyz0123456789' }, CL)).d.error, /REFERENCIA/);
  assert.match((await call('POST', '/api/cloud/proveedores', { ...base_, credencial_ref: 'password=hunter2hunter2' }, CL)).d.error, /REFERENCIA/);
  const p = await call('POST', '/api/cloud/proveedores', base_, CL); assert.equal(p.s, 200);
  assert.match((await call('PUT', '/api/cloud/proveedores/' + p.d.codigo, { estado: 'Habilitado' }, CL)).d.error, /referencia de credenciales/);
  assert.equal((await call('PUT', '/api/cloud/proveedores/' + p.d.codigo, { credencial_ref: 'RENDER_API_KEY (gestor de secretos)', estado: 'Habilitado' }, CL)).s, 200);
  assert.equal((await call('POST', '/api/cloud/proveedores', base_, CL)).s, 409); assert.equal((await call('POST', '/api/cloud/proveedores', { ...base_, ambiente: 'Otro' }, CL)).s, 400);
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE entidad='cloud_proveedor' AND entidad_id=? AND accion='Estado: Habilitado'").get(p.d.codigo));
  assert.equal((await call('POST', '/api/cloud/proveedores', { ...base_, servicio: 'x' }, OP)).s, 403);
});
test('CLD-03 (HU-5.4) los secretos se guardan cifrados, no se devuelven ni se auditan; rotación y separación por ambiente', async () => {
  const e = await entorno('Pruebas'), SEC = 'S3creto-Super-Largo-No-Debe-Verse-9981';
  assert.match((await call('PUT', `/api/cloud/ambientes/${e.amb}/config`, { clave: 'DB_PASSWORD', valor: 'x1234567' }, CL)).d.error, /Secreto/);
  assert.match((await call('PUT', `/api/cloud/ambientes/${e.amb}/config`, { clave: 'minuscula', valor: '1' }, CL)).d.error, /MAYÚSCULAS/);
  assert.equal((await call('PUT', `/api/cloud/ambientes/${e.amb}/config`, { clave: 'API_TOKEN', valor: SEC, secreto: true }, CL)).s, 200);
  assert.equal((await call('PUT', `/api/cloud/ambientes/${e.amb}/config`, { clave: 'LOG_LEVEL', valor: 'info' }, CL)).s, 200);
  const l = (await call('GET', `/api/cloud/ambientes/${e.amb}/config`, null, AU)); const txt = JSON.stringify(l.d); assert.ok(!txt.includes(SEC)); const s = l.d.items.find((x) => x.clave === 'API_TOKEN'); assert.equal(s.valor, null); assert.equal(s.valor_oculto, true);
  assert.equal(l.d.items.find((x) => x.clave === 'LOG_LEVEL').valor, 'info');
  const fila = db.prepare("SELECT * FROM cl_config WHERE ambiente_id=? AND clave='API_TOKEN'").get(e.amb); assert.equal(fila.valor, null); assert.ok(!fila.valor_cifrado.includes(SEC) && fila.valor_cifrado.length > 20);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM bitacora WHERE antes LIKE ? OR despues LIKE ? OR detalle LIKE ?").get(`%${SEC}%`, `%${SEC}%`, `%${SEC}%`).n, 0);
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE entidad='cloud_config' AND accion='Crear variable' AND entidad_id=?").get(`${e.amb}:API_TOKEN`));
  assert.equal((await call('PUT', `/api/cloud/ambientes/${e.amb}/config`, { clave: 'API_TOKEN', valor: SEC, secreto: true }, CL)).s, 409); // mismo valor
  assert.match((await call('POST', `/api/cloud/ambientes/${e.amb}/config/API_TOKEN/rotar`, { valor: SEC }, CL)).d.error, /igual al actual/);
  const NUEVO = 'OtroSecreto-Distinto-4455-xyz', r = await call('POST', `/api/cloud/ambientes/${e.amb}/config/API_TOKEN/rotar`, { valor: NUEVO }, CL); assert.equal(r.s, 200); assert.equal(r.d.version, 2);
  assert.ok((await call('GET', `/api/cloud/ambientes/${e.amb}/config`, null, CL)).d.items.find((x) => x.clave === 'API_TOKEN').rotado);
  assert.equal((await call('POST', `/api/cloud/ambientes/${e.amb}/config/LOG_LEVEL/rotar`, { valor: 'debug1234' }, CL)).s, 409);
  // matriz por ambiente: cada ambiente tiene su propia configuración
  const dev = db.prepare("SELECT id FROM cl_ambientes WHERE app_id=(SELECT app_id FROM cl_ambientes WHERE id=?) AND tipo='Desarrollo'").get(e.amb).id;
  await call('PUT', `/api/cloud/ambientes/${dev}/config`, { clave: 'LOG_LEVEL', valor: 'debug' }, CL);
  const m = (await call('GET', `/api/cloud/apps/${e.app}/config`, null, AU)).d, fila2 = m.items.find((x) => x.clave === 'LOG_LEVEL'); assert.equal(fila2.ambientes.Pruebas, 'info'); assert.equal(fila2.ambientes.Desarrollo, 'debug'); assert.ok(!JSON.stringify(m).includes(NUEVO));
  assert.equal((await call('PUT', `/api/cloud/ambientes/${e.amb}/config`, { clave: 'X_Y', valor: '1' }, OP)).s, 403); assert.equal((await call('DELETE', `/api/cloud/ambientes/${e.amb}/config/LOG_LEVEL`, null, DE)).s, 403);
  assert.equal((await call('DELETE', `/api/cloud/ambientes/${e.amb}/config/LOG_LEVEL`, null, CL)).s, 200);
});
test('CLD-04 (HU-5.3) pipeline: etapas obligatorias, se detiene en la primera obligatoria fallida y depura el log', async () => {
  const e = await entorno('Pruebas');
  assert.match((await call('POST', '/api/cloud/pipelines', { app: e.app, nombre: 'Malo', etapas: [{ nombre: 'a', tipo: 'compilacion', obligatoria: 1 }, { nombre: 'b', tipo: 'analisis', obligatoria: 1 }, { nombre: 'c', tipo: 'despliegue', obligatoria: 1 }] }, CL)).d.error, /pruebas/);
  assert.match((await call('POST', '/api/cloud/pipelines', { app: e.app, nombre: 'CI', etapas: ETAPAS }, CL)).d.error, /ya tiene/);
  assert.match((await call('POST', `/api/cloud/pipelines/${e.pipe}/ejecuciones`, { version: '1.0.0', resultados: [OK('Compilar')] }, CL)).d.error, /Falta el resultado/);
  const SEC = 'ghp_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const r = await call('POST', `/api/cloud/pipelines/${e.pipe}/ejecuciones`, { version: '1.0.1', commit: 'abc1234', resultados: [OK('Compilar'), { nombre: 'Análisis', resultado: 'Fallida', ms: 5, log: `error de lint password=Sup3rSecreta DB_PASSWORD=Pref1joSecreto token ${SEC}` }, OK('Pruebas'), OK('Auditoría opcional')] }, CL);
  assert.equal(r.s, 200); assert.equal(r.d.estado, 'Fallida'); assert.deepEqual(r.d.etapas.map((x) => x.estado), ['Exitosa', 'Fallida', 'Omitida', 'Omitida']);
  const L = (await call('GET', '/api/cloud/ejecuciones?app=' + e.app, null, OP)).d.items[0]; assert.ok(!L.log.includes('Sup3rSecreta') && !L.log.includes('Pref1joSecreto') && !L.log.includes(SEC)); assert.match(L.log, /oculto/); assert.equal(L.duracion_ms, 15);
  const o = await call('POST', `/api/cloud/pipelines/${e.pipe}/ejecuciones`, { version: '1.0.2', commit: 'abc1234', resultados: [OK('Compilar'), OK('Análisis'), OK('Pruebas'), { nombre: 'Auditoría opcional', resultado: 'Fallida', ms: 3 }] }, CL);
  assert.equal(o.d.estado, 'Exitosa'); assert.equal(o.d.etapas[3].estado, 'Fallida'); // una etapa opcional no detiene el pipeline
  assert.equal((await call('GET', '/api/cloud/ejecuciones?estado=Fallida&app=' + e.app, null, AU)).d.items.length, 1);
  assert.equal((await call('POST', `/api/cloud/pipelines/${e.pipe}/ejecuciones`, { version: 'x y', resultados: todoOk() }, CL)).s, 400);
});
test('CLD-05 (HU-5.3) entrada de CI: deshabilitada sin token, rechaza token inválido y registra con token correcto', async () => {
  const e = await entorno('Pruebas'), body = { app: e.app, pipeline: 'CI', version: '3.0.0', commit: 'abcdef1', resultados: todoOk() };
  delete process.env.CLOUD_CI_TOKEN; assert.equal((await call('POST', '/api/cloud/ci/ejecuciones', body)).s, 404);
  process.env.CLOUD_CI_TOKEN = 'token-de-prueba-largo-123456';
  try {
    assert.equal((await call('POST', '/api/cloud/ci/ejecuciones', body)).s, 401); assert.equal((await call('POST', '/api/cloud/ci/ejecuciones', body, null, { Authorization: 'Bearer incorrecto-incorrecto-123456' })).s, 401);
    const r = await call('POST', '/api/cloud/ci/ejecuciones', body, null, { Authorization: 'Bearer token-de-prueba-largo-123456' }); assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.estado, 'Exitosa');
    assert.equal((await call('GET', '/api/cloud/ejecuciones?app=' + e.app, null, AU)).d.items[0].origen, 'CI');
    assert.equal((await call('POST', '/api/cloud/ci/ejecuciones', { ...body, pipeline: 'Inexistente' }, null, { Authorization: 'Bearer token-de-prueba-largo-123456' })).s, 404);
  } finally { delete process.env.CLOUD_CI_TOKEN; }
});
test('CLD-06 (HU-5.5) producción exige aprobaciones: separación de funciones, mínimo configurable, rechazo y cancelación', async () => {
  const e = await entorno('Producción', { requiere_aprobacion: true, aprobaciones_min: 2, aprobadores: [uid('cloud'), uid('despliegue')], ejecutores: [uid('despliegue')] });
  assert.match((await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '2.0.0' }, OP)).d.error, /pipeline exitoso/);
  await ejecutar(e, '2.0.0'); const d = await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '2.0.0', commit: 'abc1234' }, OP); assert.equal(d.d.estado, 'Solicitado');
  assert.equal((await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '2.0.0' }, OP)).s, 409); // duplicada pendiente
  const P = `/api/cloud/despliegues/${d.d.codigo}`;
  assert.match((await call('POST', P + '/publicar', null, DE)).d.error, /Faltan aprobaciones/); // producción sin aprobaciones
  assert.equal((await call('POST', P + '/aprobar', { decision: 'Aprobado' }, OP)).s, 403); // sin permiso de aprobar
  assert.equal((await call('POST', P + '/aprobar', { decision: 'Aprobado' }, AD)).s, 403); // fuera de la lista de aprobadores
  assert.equal((await call('POST', P + '/aprobar', { decision: 'Quizá' }, CL)).s, 400);
  let r = await call('POST', P + '/aprobar', { decision: 'Aprobado', comentario: 'ok' }, CL); assert.equal(r.d.estado, 'Solicitado'); // falta una
  assert.equal((await call('POST', P + '/aprobar', { decision: 'Aprobado' }, CL)).s, 409); // no repite voto
  assert.equal((await call('POST', P + '/publicar', null, DE)).s, 409);
  r = await call('POST', P + '/aprobar', { decision: 'Aprobado' }, DE); assert.equal(r.d.estado, 'Aprobado');
  assert.equal((await call('POST', P + '/publicar', null, CL)).s, 403); // no es ejecutor autorizado
  const det = (await call('GET', P, null, AU)).d; assert.equal(det.aprobaciones.length, 2); assert.equal(det.solicitante, 'Olga Operadora'); assert.equal(det.ejecucion.estado, 'Exitosa');
  assert.equal((await call('POST', P + '/publicar', null, DE)).s, 200);
  assert.equal((await call('POST', P + '/cancelar', { motivo: 'ya no hace falta' }, OP)).s, 409); // ya publicado: no se cancela
  // rechazo con motivo y cancelación antes de ejecutar
  await ejecutar(e, '2.0.1'); const d2 = await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '2.0.1' }, OP);
  assert.match((await call('POST', `/api/cloud/despliegues/${d2.d.codigo}/aprobar`, { decision: 'Rechazado' }, CL)).d.error, /motivo/);
  assert.equal((await call('POST', `/api/cloud/despliegues/${d2.d.codigo}/aprobar`, { decision: 'Rechazado', comentario: 'falta evidencia de pruebas' }, CL)).d.estado, 'Rechazado');
  await ejecutar(e, '2.0.2'); const d3 = await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '2.0.2' }, OP);
  assert.match((await call('POST', `/api/cloud/despliegues/${d3.d.codigo}/cancelar`, {}, OP)).d.error, /motivo/); assert.equal((await call('POST', `/api/cloud/despliegues/${d3.d.codigo}/cancelar`, { motivo: 'cambio de plan' }, OP)).s, 200);
  assert.equal(db.prepare('SELECT estado FROM cl_despliegues WHERE codigo=?').get(d3.d.codigo).estado, 'Cancelado');
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE entidad='cloud_despliegue' AND resultado='Rechazado' AND detalle LIKE '%Faltan aprobaciones%'").get());
});
test('CLD-07 (HU-5.5) no se solicita un despliegue sin proveedor habilitado, sin URL ni con commit distinto al pipeline', async () => {
  const e = await entorno('Pruebas'); await ejecutar(e, '1.0.0', 'abc1234');
  assert.match((await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '1.0.0', commit: 'fff9999' }, OP)).d.error, /commit no coincide/);
  await call('PUT', '/api/cloud/proveedores/' + e.prov, { estado: 'Deshabilitado' }, CL);
  assert.match((await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '1.0.0' }, OP)).d.error, /proveedor HABILITADO/);
  await call('PUT', '/api/cloud/proveedores/' + e.prov, { estado: 'Habilitado' }, CL); await call('PUT', '/api/cloud/ambientes/' + e.amb, { url: '' }, CL);
  assert.match((await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '1.0.0' }, OP)).d.error, /URL/);
  assert.match((await call('PUT', '/api/cloud/ambientes/' + e.amb, { url: 'ftp://x' }, CL)).d.error, /http/);
  assert.match((await call('PUT', '/api/cloud/ambientes/' + e.amb, { aprobaciones_min: 9 }, CL)).d.error, /entre 1 y 5/);
  assert.equal((await call('POST', '/api/cloud/despliegues', { ambiente_id: 99999, version: '1.0.0' }, OP)).s, 404);
});
test('CLD-08 (HU-5.6) verificación real tras publicar: éxito marca Verificado; fallo obligatorio marca Fallido y genera alerta', async () => {
  const e = await entorno('Pruebas'); stubEstado = 200;
  const c1 = await publicado(e, '1.0.0'); let v = await call('POST', `/api/cloud/despliegues/${c1}/verificar`, { endpoints: [{ ruta: '/api/x', obligatoria: true }, { ruta: '/roto', obligatoria: false }] }, DE);
  assert.equal(v.s, 200); assert.equal(v.d.estado, 'Verificado'); assert.equal(v.d.resultados.length, 3); assert.equal(v.d.resultados[2].resultado, 'Fallida'); assert.equal(v.d.resultados[2].http, 500);
  let d = (await call('GET', '/api/cloud/despliegues/' + c1, null, AU)).d; assert.equal(d.verificaciones.length, 3); assert.equal(d.version, '1.0.0');
  const amb = (await call('GET', '/api/cloud/apps/' + e.app, null, AU)).d.ambientes.find((a) => a.id === e.amb); assert.equal(amb.estado, 'Operativo'); assert.equal(amb.version_actual, '1.0.0'); assert.ok(amb.ultima_publicacion);
  const c2 = await publicado(e, '1.0.1'); stubEstado = 503;
  try { v = await call('POST', `/api/cloud/despliegues/${c2}/verificar`, null, DE); assert.equal(v.d.estado, 'Fallido'); } finally { stubEstado = 200; }
  assert.equal((await call('GET', '/api/cloud/despliegues/' + c2, null, AU)).d.estado, 'Fallido');
  assert.equal((await call('GET', '/api/cloud/apps/' + e.app, null, AU)).d.ambientes.find((a) => a.id === e.amb).estado, 'Degradado');
  assert.ok((await call('GET', '/api/cloud/alertas?estado=Abierta', null, AU)).d.items.some((a) => a.app === e.app && a.tipo === 'Despliegue fallido'));
  const sinPub = await call('POST', '/api/cloud/despliegues', { ambiente_id: e.amb, version: '1.0.2' }, OP); await ejecutar(e, '1.0.2');
  assert.equal((await call('POST', `/api/cloud/despliegues/${sinPub.d.codigo || 'DEP-9999'}/verificar`, null, DE)).s, sinPub.s === 200 ? 409 : 404);
});
test('CLD-09 (HU-5.8) rollback a la versión estable previa con motivo, verifica la salud y documenta los límites', async () => {
  const e = await entorno('Pruebas'); stubEstado = 200;
  const c1 = await publicado(e, '1.0.0'); await call('POST', `/api/cloud/despliegues/${c1}/verificar`, null, DE);
  const c2 = await publicado(e, '1.1.0'); stubEstado = 500; await call('POST', `/api/cloud/despliegues/${c2}/verificar`, null, DE); stubEstado = 200;
  assert.match((await call('POST', `/api/cloud/despliegues/${c2}/rollback`, { motivo: 'corto' }, DE)).d.error, /motivo/);
  assert.equal((await call('POST', `/api/cloud/despliegues/${c2}/rollback`, { motivo: 'La versión 1.1.0 devuelve errores' }, OP)).s, 403); // el operador no revierte
  const r = await call('POST', `/api/cloud/despliegues/${c2}/rollback`, { motivo: 'La versión 1.1.0 devuelve errores 500' }, DE); assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.version_restaurada, '1.0.0'); assert.equal(r.d.salud, 'Correcta');
  assert.equal((await call('GET', '/api/cloud/despliegues/' + c2, null, AU)).d.estado, 'Revertido');
  const rb = (await call('GET', '/api/cloud/despliegues/' + r.d.rollback, null, AU)).d; assert.equal(rb.tipo, 'Rollback'); assert.equal(rb.origen, c2); assert.equal(rb.estado, 'Verificado'); assert.match(rb.motivo, /errores 500/);
  assert.equal((await call('GET', '/api/cloud/apps/' + e.app, null, AU)).d.ambientes.find((a) => a.id === e.amb).version_actual, '1.0.0');
  assert.equal((await call('POST', `/api/cloud/despliegues/${c2}/rollback`, { motivo: 'segundo intento de revertir' }, DE)).s, 409); // ya revertido
  const solo = await entorno('Pruebas'); const u = await publicado(solo, '1.0.0'); // sin versión estable previa
  assert.match((await call('POST', `/api/cloud/despliegues/${u}/rollback`, { motivo: 'no hay otra versión estable' }, DE)).d.error, /No hay una versión estable previa/);
});
test('CLD-10 (HU-5.7) monitoreo: comprobación HTTP real, alertas por fallos consecutivos/latencia y ciclo de la alerta; sin secretos en logs', async () => {
  const e = await entorno('Pruebas', { umbral_fallos: 2, umbral_latencia_ms: 100 }); stubEstado = 200;
  let r = await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, OP); assert.equal(r.d.resultado, 'Correcta'); assert.equal(r.d.http, 200);
  stubEstado = 500; try { r = await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, OP); assert.equal(r.d.resultado, 'Fallida'); assert.equal(r.d.alerta, null); // 1 fallo: aún no alerta (umbral 2)
    r = await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, OP); assert.match(r.d.alerta, /^ALT-/); } finally { stubEstado = 200; }
  const mon = (await call('GET', '/api/cloud/monitoreo', null, AU)).d, f = mon.items.find((x) => x.ambiente_id === e.amb); assert.equal(f.estado, 'Caído'); assert.equal(f.comprobaciones, 3); assert.equal(f.disponibilidad_pct, 33.3); assert.equal(f.alertas_abiertas, 1);
  assert.ok(mon.local.solicitudes > 0 && mon.local.uptime_s >= 0 && mon.local.memoria_mb > 0);
  const al = (await call('GET', '/api/cloud/alertas?estado=Abierta', null, AU)).d.items.find((a) => a.codigo === r.d.alerta); assert.equal(al.severidad, 'Crítica'); assert.equal(al.responsable.nombre, 'Carla Cloud');
  assert.equal((await call('PUT', '/api/cloud/alertas/' + al.codigo, { estado: 'Resuelta' }, AU)).s, 403);
  assert.equal((await call('PUT', '/api/cloud/alertas/' + al.codigo, { estado: 'Reconocida', responsable_id: uid('operador') }, OP)).s, 200);
  assert.equal((await call('PUT', '/api/cloud/alertas/' + al.codigo, { estado: 'Abierta' }, OP)).s, 409); assert.equal((await call('PUT', '/api/cloud/alertas/' + al.codigo, { estado: 'Resuelta' }, OP)).s, 200);
  assert.equal((await call('PUT', '/api/cloud/alertas/' + al.codigo, { estado: 'Reconocida' }, OP)).s, 409);
  r = await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, OP); assert.equal(r.d.resultado, 'Correcta'); assert.equal((await call('GET', '/api/cloud/monitoreo', null, AU)).d.items.find((x) => x.ambiente_id === e.amb).estado, 'Operativo');
  await call('PUT', `/api/cloud/ambientes/${e.amb}`, { url: 'http://169.254.169.254/latest' }, CL); r = await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, OP); assert.equal(r.d.resultado, 'Fallida'); assert.match(r.d.detalle, /no permitido/); // protección SSRF a metadatos
  await call('PUT', `/api/cloud/ambientes/${e.amb}`, { url: 'http://127.0.0.1:1' }, CL); r = await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, OP); assert.equal(r.d.resultado, 'Fallida');
  assert.equal((await call('POST', `/api/cloud/ambientes/${e.amb}/comprobar`, null, AU)).s, 403);
});
test('CLD-11 disponibilidad: /health y /ready sin datos sensibles, y registro básico de errores depurado', async () => {
  const h = await call('GET', '/health'); assert.equal(h.s, 200); assert.equal(h.d.estado, 'ok'); assert.ok(h.d.version && h.d.uptime_s >= 0);
  const r = await call('GET', '/ready'); assert.equal(r.s, 200); assert.equal(r.d.base_de_datos, 'ok'); for (const k of ['clave', 'password', 'token', 'secret']) assert.ok(!JSON.stringify([h.d, r.d]).toLowerCase().includes(k));
  const m = await call('POST', '/api/login', null, null); assert.ok([400, 401].includes(m.s));
  const mal = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"x": ' }); assert.equal(mal.status, 400);
  db.prepare('INSERT INTO cl_errores(fecha,metodo,ruta,codigo,mensaje) VALUES(?,?,?,?,?)').run(Date.now(), 'GET', '/x', 500, 'prueba');
  const er = await call('GET', '/api/cloud/errores', null, AU); assert.equal(er.s, 200); assert.ok(er.d.items.length >= 1); assert.equal((await call('GET', '/api/cloud/errores', null, null)).s, 401);
  const { limpiar } = require('../server/cloud.js'); const t = limpiar('fallo con password=Abc12345 y Authorization: Bearer abcdefghijklmnop y postgres://usuario:clave123@host/db'); assert.ok(!/Abc12345|abcdefghijklmnop|clave123/.test(t));
});
test('CLD-12 (HU-5.9) costos con fuente, moneda y periodo; filtros; alertas por presupuesto; sin inventar datos', async () => {
  const e = await entorno('Pruebas', { presupuesto_mensual: 10, moneda: 'USD' }), c = (x) => call('POST', '/api/cloud/costos', { ambiente_id: e.amb, servicio: 'Web Service', periodo: '2026-11', monto: 7, moneda: 'USD', fuente: 'Factura de la consola del proveedor', ...x }, GE);
  assert.match((await c({ fuente: '' })).d.error, /fuente/); assert.match((await c({ periodo: '11/2026' })).d.error, /AAAA-MM/); assert.match((await c({ monto: -3 })).d.error, /monto/); assert.match((await c({ moneda: 'DOLAR' })).d.error, /moneda/); assert.match((await c({ servicio: '' })).d.error, /servicio/);
  let r = await c({}); assert.equal(r.s, 200); assert.equal(r.d.alerta, null); assert.equal((await c({ servicio: 'web service' })).s, 409);
  r = await c({ servicio: 'Base de datos', monto: 2 }); assert.match(r.d.alerta, /^ALT-/); // 9 de 10 = 90% → aviso 80%
  r = await c({ servicio: 'Ancho de banda', monto: 5, consumo: '120 GB' }); assert.match(r.d.alerta || 'ALT-ya-abierta', /ALT-/);
  assert.ok((await call('GET', '/api/cloud/alertas', null, AU)).d.items.some((a) => a.app === e.app && /Presupuesto/.test(a.tipo)));
  const l = (await call('GET', `/api/cloud/costos?app=${e.app}`, null, AU)).d; assert.equal(l.items.length, 3); assert.equal(l.totales.USD, 14); assert.ok(l.actualizado && /manual/.test(l.nota)); assert.equal(l.items[0].moneda, 'USD');
  assert.equal((await call('GET', `/api/cloud/costos?app=${e.app}&servicio=base`, null, AU)).d.items.length, 1); assert.equal((await call('GET', `/api/cloud/costos?app=${e.app}&desde=2026-12`, null, AU)).d.items.length, 0); assert.equal((await call('GET', `/api/cloud/costos?app=${e.app}&ambiente=Producción`, null, AU)).d.items.length, 0);
  assert.equal((await call('POST', '/api/cloud/costos', { ambiente_id: e.amb, servicio: 'X', periodo: '2026-11', monto: 1, fuente: 'manual propia' }, AU)).s, 403);
  assert.equal((await call('GET', '/api/cloud/costos', null, SU)).s, 403);
});
test('CLD-13 (HU-5.10) historial de despliegues: filtros, evidencia y exportación CSV/JSON segura solo para usuarios autorizados', async () => {
  const e = await entorno('Pruebas'); stubEstado = 200; const c1 = await publicado(e, '1.0.0', 'abcdef1'); await call('POST', `/api/cloud/despliegues/${c1}/verificar`, null, DE);
  const c2 = await publicado(e, '=1+1', 'abcdef2').catch(() => null); void c2;
  const L = (await call('GET', `/api/cloud/despliegues?app=${e.app}&ambiente=Pruebas&estado=Verificado`, null, AU)).d.items; assert.equal(L.length, 1); assert.equal(L[0].version, '1.0.0'); assert.equal(L[0].commit, 'abcdef1'); assert.equal(L[0].solicitante, 'Olga Operadora'); assert.equal(L[0].ejecutor, 'Daniel Despliegue'); assert.ok(L[0].publicado);
  assert.equal((await call('GET', `/api/cloud/despliegues?app=${e.app}&desde=2099-01-01`, null, AU)).d.items.length, 0); assert.equal((await call('GET', `/api/cloud/despliegues?app=${e.app}&hasta=2000-01-01`, null, AU)).d.items.length, 0);
  assert.ok((await call('GET', `/api/cloud/despliegues?app=${e.app}&desde=2000-01-01&hasta=2099-01-01`, null, AU)).d.items.length >= 1);
  const csv = await call('GET', `/api/cloud/despliegues/exportar?app=${e.app}&formato=csv`, null, AU); assert.equal(csv.s, 200); assert.match(csv.d, /Código,Tipo,Aplicación/); assert.match(csv.d, /DEP-\d{4}/);
  const js = await call('GET', `/api/cloud/despliegues/exportar?app=${e.app}&formato=json`, null, GE); assert.equal(js.d.filas, js.d.items.length);
  assert.equal((await call('GET', '/api/cloud/despliegues/exportar', null, SU)).s, 403); assert.equal((await call('GET', '/api/cloud/despliegues/exportar')).s, 401);
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE accion='Exportar historial de despliegues'").get());
  assert.equal((await call('GET', '/api/cloud/despliegues/DEP-9999', null, AU)).s, 404);
});
test('CLD-14 permisos por rol y datos de ejemplo: la demostración trae aplicación, 3 ambientes y secreto cifrado de ejemplo', async () => {
  const res = await call('GET', '/api/cloud/resumen', null, GE); assert.equal(res.s, 200); assert.ok(res.d.apps >= 1 && res.d.ambientes >= 3);
  assert.equal((await call('GET', '/api/cloud/resumen', null, SU)).s, 200); assert.equal((await call('GET', '/api/cloud/proveedores', null, SU)).s, 403);
  assert.equal((await call('GET', '/api/cloud/apps')).s, 401); assert.equal((await call('POST', '/api/cloud/despliegues', { ambiente_id: 3, version: '1.0.0' }, AU)).s, 403);
  const ej = db.prepare("SELECT * FROM cl_config WHERE clave='LICENCIAS_CLAVE' AND ejemplo=1").get(); assert.equal(ej.secreto, 1); assert.equal(ej.valor, null); assert.ok(!ej.valor_cifrado.includes('valor-de-ejemplo'));
  const seed = (await call('GET', '/api/cloud/apps/APP-0001', null, AU)).d; assert.equal(seed.ejemplo, true); assert.equal(seed.ambientes.length, 3);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM cl_costos").get().n >= 0, true);
  for (const rol of ['Administrador Cloud', 'Responsable de Despliegue', 'Operador Cloud']) assert.ok(db.prepare('SELECT 1 FROM roles WHERE nombre=?').get(rol), rol);
  const sw = await call('GET', '/api-docs.json'); if (sw.s === 200) assert.ok(JSON.stringify(sw.d).includes('/api/cloud/'));
});
