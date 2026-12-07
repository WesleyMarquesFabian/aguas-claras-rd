// Pruebas de la Épica 4 - Gestión de negocios, productos y servicios, ODS e indicadores. Ejecutar con: npm test
process.env.NODE_ENV = 'test';
const test = require('node:test'), assert = require('node:assert/strict');
const os = require('os'), path = require('path'), fs = require('fs');
const { createApp } = require('../server/index.js');
const { open } = require('../server/db.js');

let GE, AD, AU, ING;
const file = path.join(os.tmpdir(), `ac-e4n-${process.pid}-${Date.now()}.db`);
const db = open(file, { seedDemo: true });
let server, base;
test.before(() => new Promise((ok) => { server = createApp(db, { modoDemo: true, alertas: false }).listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; ok(); }); }).then(async () => {
  GE = await sesion('gerente'); AD = await sesion('admin'); AU = await sesion('auditor'); ING = await sesion('ingeniero');
}));
test.after(() => { server.close(); db.close(); ['', '-wal', '-shm', '.key'].forEach((s) => fs.rmSync(file + s, { force: true })); });

async function call(method, url, body, cookie) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); return { s: r.status, d: await r.json().catch(() => ({})), cookie: sc ? sc.split(';')[0] : null };
}
const sesion = async (u) => (await call('POST', '/api/login', { correo: `${u}@aguaclara.do`, clave: 'Demo123*' })).cookie;
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const uid = (u) => db.prepare('SELECT id FROM usuarios WHERE correo=?').get(`${u}@aguaclara.do`).id;
const proy = (x = {}) => ({ nombre: 'Proyecto de prueba ' + Math.random().toString(36).slice(2, 7), tipo: 'Proyecto', descripcion: 'Descripción suficiente del proyecto de prueba.', area: 'Operaciones', objetivos: 'Objetivo de prueba', responsable_id: uid('coordinador'), fecha_inicio: dia(0), fecha_fin_prevista: dia(90), ods: [6, 11], ...x });

test('NEG-01 crear proyecto con ODS, responsable y fechas; valida campos obligatorios y duplicados', async () => {
  const r = await call('POST', '/api/negocios/proyectos', proy({ nombre: 'Reducción de pérdidas de agua' }), GE); assert.equal(r.s, 200); assert.match(r.d.codigo, /^PRY-\d{4}$/);
  const d = (await call('GET', '/api/negocios/proyectos/' + r.d.codigo, null, GE)).d; assert.equal(d.estado, 'Planificado'); assert.deepEqual(d.ods.map((o) => o.id), [6, 11]); assert.equal(d.responsable, 'Carlos Coordinador');
  const v = await call('POST', '/api/negocios/proyectos', {}, GE); assert.equal(v.s, 400); for (const t of [/nombre/, /descripción/, /área/, /responsable/, /inicio/]) assert.match(v.d.error, t);
  assert.match((await call('POST', '/api/negocios/proyectos', proy({ fecha_fin_prevista: dia(-3) }), GE)).d.error, /anterior/); assert.match((await call('POST', '/api/negocios/proyectos', proy({ ods: [0, 20] }), GE)).d.error, /ODS/);
  assert.equal((await call('POST', '/api/negocios/proyectos', proy({ nombre: 'reducción de pérdidas de agua' }), GE)).s, 409);
});
test('NEG-02 el ciclo de vida respeta transiciones válidas y los proyectos cerrados no se modifican', async () => {
  const c = (await call('POST', '/api/negocios/proyectos', proy(), GE)).d.codigo;
  assert.match((await call('PUT', '/api/negocios/proyectos/' + c, { estado: 'Finalizado' }, GE)).d.error, /No se puede pasar de Planificado a Finalizado/);
  assert.equal((await call('PUT', '/api/negocios/proyectos/' + c, { estado: 'Activo' }, GE)).s, 200); assert.equal((await call('PUT', '/api/negocios/proyectos/' + c, { estado: 'Finalizado' }, GE)).s, 200);
  assert.equal((await call('PUT', '/api/negocios/proyectos/' + c, { nombre: 'Nuevo nombre' }, GE)).s, 409);
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE entidad='proyecto' AND entidad_id=? AND accion LIKE 'Estado: Activo%'").get(c));
  assert.equal((await call('GET', '/api/negocios/proyectos?estado=Finalizado', null, GE)).d.items.some((p) => p.codigo === c), true);
});
test('NEG-03 productos y servicios: registro, validaciones, asociación a proyecto e historial de cambios', async () => {
  const p = (await call('POST', '/api/negocios/proyectos', proy(), GE)).d.codigo, b = { nombre: 'Servicio de monitoreo', tipo: 'Servicio', clasificacion: 'Servicio técnico', proyecto: p, responsable_id: uid('coordinador') };
  const r = await call('POST', '/api/negocios/productos', b, GE); assert.equal(r.s, 200); assert.equal((await call('POST', '/api/negocios/productos', b, GE)).s, 409);
  assert.match((await call('POST', '/api/negocios/productos', { tipo: 'Otro' }, GE)).d.error, /Producto o Servicio/);
  assert.equal((await call('PUT', '/api/negocios/productos/' + r.d.codigo, { estado: 'Activo' }, GE)).s, 200); assert.equal((await call('PUT', '/api/negocios/productos/' + r.d.codigo, { estado: 'Suspendido' }, GE)).s, 200);
  const h = (await call('GET', `/api/negocios/productos/${r.d.codigo}/historial`, null, AU)).d.items; assert.ok(h.length >= 3); assert.ok(h.some((x) => /Estado: Activo → Suspendido/.test(x.accion)));
  assert.equal((await call('GET', '/api/negocios/productos?proyecto=' + p, null, GE)).d.items.length, 1);
});
test('NEG-04 indicadores: validaciones, ODS asociado al proyecto y avance calculado solo con mediciones con fuente', async () => {
  const p = (await call('POST', '/api/negocios/proyectos', proy({ ods: [6] }), GE)).d.codigo, b = { nombre: 'Litros recuperados', ods_id: 6, proyecto: p, dimension: 'Ambiental', unidad: 'm³', valor_inicial: 0, meta: 200, fuente: 'Registro de campo' };
  assert.match((await call('POST', '/api/negocios/indicadores', { ...b, ods_id: 12 }, GE)).d.error, /no está asociado al proyecto/); assert.match((await call('POST', '/api/negocios/indicadores', { ...b, meta: 0 }, GE)).d.error, /distinta/);
  assert.match((await call('POST', '/api/negocios/indicadores', { ...b, dimension: 'Otra', fuente: '' }, GE)).d.error, /dimensión/);
  const r = await call('POST', '/api/negocios/indicadores', b, GE); assert.equal(r.s, 200); const cod = r.d.codigo;
  let d = (await call('GET', '/api/negocios/indicadores/' + cod, null, GE)).d; assert.equal(d.estado, 'Sin mediciones'); assert.equal(d.progreso, null); assert.equal(d.valor_actual, null);
  const med = (x) => call('POST', `/api/negocios/indicadores/${cod}/mediciones`, x, GE);
  assert.match((await med({ valor: 'abc', fuente: 'x' })).d.error, /número/); assert.match((await med({ valor: 50, fuente: '' })).d.error, /fuente/); assert.match((await med({ valor: 50, fuente: 'Acta 1', fecha: dia(3) })).d.error, /futura/);
  assert.equal((await med({ valor: 50, fuente: 'Acta 1', fecha: dia(-10) })).s, 200); assert.equal((await med({ valor: 100, fuente: 'Acta 2', fecha: dia(-1) })).s, 200);
  d = (await call('GET', '/api/negocios/indicadores/' + cod, null, GE)).d; assert.equal(d.valor_actual, 100); assert.equal(d.progreso, 50); assert.equal(d.estado, 'En progreso'); assert.equal(d.historial.length, 2); assert.equal(d.historial[0].fuente, 'Acta 2');
  await med({ valor: 250, fuente: 'Acta 3', fecha: dia(0) }); d = (await call('GET', '/api/negocios/indicadores/' + cod, null, GE)).d; assert.equal(d.progreso, 100); assert.equal(d.estado, 'Meta alcanzada');
  const dec = (await call('POST', '/api/negocios/indicadores', { ...b, nombre: 'Pérdidas', valor_inicial: 40, meta: 20, unidad: '%' }, GE)).d.codigo; await call('POST', `/api/negocios/indicadores/${dec}/mediciones`, { valor: 30, fuente: 'Informe' }, GE);
  assert.equal((await call('GET', '/api/negocios/indicadores/' + dec, null, GE)).d.progreso, 50, 'indicadores que deben bajar también se miden');
});
test('NEG-05 los indicadores de origen «sistema» muestran datos reales y no admiten valores manuales', async () => {
  const L = (await call('GET', '/api/negocios/indicadores', null, GE)).d.items, g = (c) => L.find((i) => i.codigo === c);
  assert.equal(g('IND-0001').valor_actual, db.prepare('SELECT COUNT(*) n FROM reportes WHERE ejemplo=0').get().n);
  assert.equal(g('IND-0003').valor_actual, db.prepare("SELECT COUNT(*) n FROM solicitudes WHERE estado IN ('Entregada','Cerrada')").get().n);
  const tot = db.prepare('SELECT COUNT(*) n FROM lic_software WHERE activo=1').get().n, conf = db.prepare('SELECT COUNT(*) n FROM lic_software WHERE activo=1 AND licencia_id IS NOT NULL AND licencia_pendiente=0').get().n;
  assert.equal(g('IND-0004').valor_actual, Math.round(conf * 10000 / tot) / 100); assert.match(g('IND-0004').formula, /licencia confirmada/);
  assert.match((await call('POST', '/api/negocios/indicadores/IND-0001/mediciones', { valor: 999, fuente: 'manual' }, GE)).d.error, /automáticamente/);
  assert.equal(g('IND-0005').estado, 'Sin mediciones', 'un indicador manual sin mediciones no inventa cifras');
});
test('NEG-06 asociar un ODS no implica cumplimiento; no se quitan ODS con indicadores', async () => {
  const o = (await call('GET', '/api/negocios/ods', null, AU)).d; assert.equal(o.items.length, 17); assert.match(o.aviso, /no implica que se cumpla/);
  const o12 = o.items.find((x) => x.id === 12); assert.ok(o12.proyectos.length >= 1); assert.equal(o12.indicadores, 0); assert.equal(o12.avance_promedio, null);
  const o6 = o.items.find((x) => x.id === 6); assert.ok(o6.indicadores >= 3);
  assert.match((await call('PUT', '/api/negocios/proyectos/PRY-0001', { ods: [9, 11] }, GE)).d.error, /indicadores asociados/);
  assert.equal((await call('GET', '/api/negocios/indicadores?ods=6&dimension=Social', null, AU)).d.items.every((i) => i.ods.id === 6 && i.dimension === 'Social'), true);
});
test('NEG-07 el dashboard coincide con la base de datos y respeta permisos', async () => {
  const r = (await call('GET', '/api/negocios/resumen', null, GE)).d, n = (t, w = '') => db.prepare(`SELECT COUNT(*) n FROM ${t} ${w}`).get().n;
  assert.equal(r.proyectos.total, n('proyectos')); assert.equal(r.proyectos.activos, n('proyectos', "WHERE estado='Activo'")); assert.equal(r.productos_servicios.total, n('productos_servicios')); assert.equal(r.indicadores.total, n('indicadores_ods'));
  assert.equal(r.licencias.vencidas, 1); assert.ok(r.licencias.por_vencer >= 2); assert.ok(Array.isArray(r.actividad) && r.actividad.length);
  assert.equal(r.ods_cubiertos, db.prepare('SELECT COUNT(DISTINCT ods_id) n FROM proyecto_ods').get().n);
  assert.equal((await call('GET', '/api/negocios/resumen', null, ING)).s, 403); assert.equal((await call('GET', '/api/negocios/resumen')).s, 401);
  assert.equal((await call('POST', '/api/negocios/proyectos', proy(), AU)).s, 403); assert.equal((await call('PUT', '/api/negocios/proyectos/PRY-0001', { area: 'X' }, AU)).s, 403);
  assert.equal((await call('DELETE', '/api/negocios/proyectos/PRY-0001', null, AD)).s, 403); assert.equal((await call('DELETE', '/api/negocios/proyectos/PRY-0001', null, await sesion('super'))).s, 409, 'un proyecto con dependencias no se elimina');
});
