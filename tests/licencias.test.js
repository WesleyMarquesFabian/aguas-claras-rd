// Pruebas de la Épica 4 - Licenciamiento de software (HU-4.1 a HU-4.8). Ejecutar con: npm test
process.env.NODE_ENV = 'test';
const test = require('node:test'), assert = require('node:assert/strict');
const os = require('os'), path = require('path'), fs = require('fs');
const { createApp } = require('../server/index.js');
const { open } = require('../server/db.js');

let R, G, AU, ING, ADM;
const file = path.join(os.tmpdir(), `ac-e4-${process.pid}-${Date.now()}.db`);
const db = open(file, { seedDemo: true });
let server, base;
test.before(() => new Promise((ok) => { server = createApp(db, { modoDemo: true, alertas: false }).listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; ok(); }); }).then(async () => {
  R = await sesion('licencias'); G = await sesion('gerente'); AU = await sesion('auditor'); ING = await sesion('ingeniero'); ADM = await sesion('admin');
}));
test.after(() => { server.close(); db.close(); ['', '-wal', '-shm', '.key'].forEach((s) => fs.rmSync(file + s, { force: true })); });

async function call(method, url, body, cookie) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'), ct = r.headers.get('content-type') || '';
  const buf = ct.includes('json') ? null : Buffer.from(await r.arrayBuffer());
  return { s: r.status, d: ct.includes('json') ? await r.json().catch(() => ({})) : {}, buf, text: buf && /text|csv/.test(ct) ? buf.toString('utf8') : '', cookie: sc ? sc.split(';')[0] : null, ct };
}
const sesion = async (u) => (await call('POST', '/api/login', { correo: `${u}@aguaclara.do`, clave: 'Demo123*' })).cookie;
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; // hora local, igual que el servidor
const bitUlt = (accion) => db.prepare('SELECT * FROM bitacora WHERE accion=? ORDER BY id DESC LIMIT 1').get(accion);
const adq = async (cod, c = R) => (await call('GET', '/api/lic/adquiridas/' + cod, null, c)).d;
const nuevaAdq = async (extra = {}) => (await call('POST', '/api/lic/adquiridas', { proveedor: 'PRV-0101', producto: 'Producto de prueba', edicion: 'Std', modalidad: 'Por usuario', cantidad: 2, fecha_adquisicion: dia(-5), fecha_vencimiento: dia(200), condiciones: 'Condiciones de prueba', ...extra }, R));

/* ---------------- HU-4.1 Catálogo ---------------- */
test('LIC-01 registrar licencia Open Source con condiciones y fuente (HU-4.1)', async () => {
  const r = await call('POST', '/api/lic/catalogo', { nombre: 'Zlib', version: '', tipo: 'Open Source', categoria: 'Permisiva', fuente: 'https://spdx.org/licenses/Zlib.html', resumen_obligaciones: 'No tergiversar el origen; marcar versiones modificadas.', atribucion: 'No exigida en binarios', fecha_verificacion: dia(-1) }, R);
  assert.equal(r.s, 200); assert.match(r.d.codigo, /^LIC-\d{4}$/);
  const d = (await call('GET', '/api/lic/catalogo/' + r.d.codigo, null, R)).d; assert.equal(d.nombre, 'Zlib'); assert.equal(d.fecha_verificacion, dia(-1)); assert.equal(d.estado_revision, 'Pendiente');
  assert.ok(bitUlt('Licencia registrada'));
});
test('LIC-02 registrar licencia propietaria y validar campos obligatorios', async () => {
  const ok = await call('POST', '/api/lic/catalogo', { nombre: 'Licencia comercial de prueba', version: '2', tipo: 'Propietaria', categoria: 'Comercial', fuente: 'Contrato CT-77', resumen_obligaciones: 'Uso limitado a las unidades adquiridas.', fecha_verificacion: dia(0) }, R);
  assert.equal(ok.s, 200);
  const vacio = await call('POST', '/api/lic/catalogo', {}, R); assert.equal(vacio.s, 400); assert.match(vacio.d.error, /nombre/i); assert.match(vacio.d.error, /fuente/i); assert.match(vacio.d.error, /resumen/i);
  assert.equal(bitUlt('Alta de licencia').resultado, 'Rechazado');
});
test('LIC-03 la categoría debe corresponder al tipo y la fuente URL debe ser válida; no se duplican licencias', async () => {
  const base = { nombre: 'X-Prueba', tipo: 'Open Source', fuente: 'https://spdx.org/licenses/X.html', resumen_obligaciones: 'Resumen suficiente de obligaciones.', fecha_verificacion: dia(0) };
  assert.match((await call('POST', '/api/lic/catalogo', { ...base, categoria: 'Comercial' }, R)).d.error, /no corresponde al tipo/);
  assert.match((await call('POST', '/api/lic/catalogo', { ...base, categoria: 'Permisiva', fuente: 'ftp://malo.example/x' }, R)).d.error, /http/);
  assert.match((await call('POST', '/api/lic/catalogo', { ...base, categoria: 'Permisiva', fecha_verificacion: dia(5) }, R)).d.error, /futura/);
  const dup = await call('POST', '/api/lic/catalogo', { ...base, nombre: 'MIT', categoria: 'Permisiva' }, R); assert.equal(dup.s, 409);
});

/* ---------------- HU-4.2 Inventario ---------------- */
test('SW-01 registrar software asociando proyecto y licencia (operación 1)', async () => {
  const r = await call('POST', '/api/lic/software', { nombre: 'Biblioteca de prueba', version: '1.0.0', tipo: 'Librería', repositorio: 'https://github.com/ejemplo/lib', proyecto: 'PRY-0001', licencia: 'LIC-0001' }, R);
  assert.equal(r.s, 200); const d = (await call('GET', '/api/lic/software/' + r.d.codigo, null, R)).d;
  assert.equal(d.licencia.codigo, 'LIC-0001'); assert.equal(d.proyecto.codigo, 'PRY-0001'); assert.equal(d.sin_licencia_confirmada, false); assert.equal(d.fecha_incorporacion, dia(0));
});
test('SW-02 exige licencia o marca de revisión pendiente, y valida repositorio', async () => {
  const b = { nombre: 'Otro componente', version: '2.0', tipo: 'Librería' };
  assert.match((await call('POST', '/api/lic/software', b, R)).d.error, /licencia/i);
  assert.equal((await call('POST', '/api/lic/software', { ...b, repositorio: 'no-es-url', licencia_pendiente: true }, R)).s, 400);
  const p = await call('POST', '/api/lic/software', { ...b, licencia_pendiente: true }, R); assert.equal(p.s, 200);
  const d = (await call('GET', '/api/lic/software/' + p.d.codigo, null, R)).d; assert.equal(d.licencia_pendiente, true); assert.equal(d.sin_licencia_confirmada, true);
});
test('SW-03 detecta posibles duplicados por nombre y versión sin borrar nada', async () => {
  const antes = db.prepare('SELECT COUNT(*) n FROM lic_software').get().n, b = { nombre: 'EXPRESS', version: '4.22.3', tipo: 'Framework', licencia: 'LIC-0001' };
  const r = await call('POST', '/api/lic/software', b, R); assert.equal(r.s, 409); assert.equal(r.d.requiere_confirmacion, true); assert.ok(r.d.duplicados.includes('SW-0001'));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM lic_software').get().n, antes);
  const ok = await call('POST', '/api/lic/software', { ...b, confirmar_duplicado: true }, R); assert.equal(ok.s, 200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM lic_software').get().n, antes + 1);
  const lista = (await call('GET', '/api/lic/software?duplicados=1', null, R)).d.items; assert.ok(lista.length >= 2 && lista.every((s) => s.posible_duplicado));
});

/* ---------------- HU-4.3 Licencias adquiridas ---------------- */
test('ADQ-01 registrar licencia comercial; la clave se guarda cifrada y se muestra enmascarada (operación 1)', async () => {
  const r = await nuevaAdq({ clave: 'CLAVE-SECRETA-123456', contrato_ref: 'CONT-77' }); assert.equal(r.s, 200);
  const lista = (await call('GET', '/api/lic/adquiridas', null, R)).d.items.find((x) => x.codigo === r.d.codigo);
  assert.equal(lista.clave_mascara, '••••-••••-3456'); assert.ok(!JSON.stringify(lista).includes('CLAVE-SECRETA'));
  const fila = db.prepare('SELECT clave_cifrada FROM lic_adquiridas WHERE codigo=?').get(r.d.codigo); assert.ok(fila.clave_cifrada && !fila.clave_cifrada.includes('CLAVE-SECRETA'));
  const k = await call('POST', `/api/lic/adquiridas/${r.d.codigo}/clave`, null, R); assert.equal(k.d.clave, 'CLAVE-SECRETA-123456');
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM bitacora').all()).includes('CLAVE-SECRETA'), 'la clave no debe aparecer en la bitácora');
  assert.ok(bitUlt('Clave de activación consultada'));
});
test('ADQ-02 valida cantidad, fechas, proveedor y condiciones', async () => {
  assert.match((await nuevaAdq({ cantidad: 0 })).d.error, /cantidad/i);
  assert.match((await nuevaAdq({ fecha_vencimiento: dia(-30) })).d.error, /anterior/i);
  assert.match((await nuevaAdq({ fecha_vencimiento: '' })).d.error, /vencimiento es obligatoria/i);
  assert.match((await nuevaAdq({ proveedor: 'PRV-9999' })).d.error, /proveedor/i);
  assert.match((await nuevaAdq({ condiciones: '' })).d.error, /condiciones/i);
  assert.equal((await nuevaAdq({ modalidad: 'Perpetua', fecha_vencimiento: '' })).s, 200);
});
test('ADQ-03 contratos y claves quedan restringidos para roles sin permiso de modificación', async () => {
  const g = (await call('GET', '/api/lic/adquiridas/ADQ-0001', null, G)).d; assert.equal(g.contrato_ref, 'Restringido'); assert.equal(g.contrato_restringido, true);
  const r = (await call('GET', '/api/lic/adquiridas/ADQ-0001', null, R)).d; assert.equal(r.contrato_ref, 'CONT-EJ-2026-001');
  assert.equal((await call('POST', '/api/lic/adquiridas/ADQ-0001/clave', null, G)).s, 403); assert.equal((await call('POST', '/api/lic/adquiridas/ADQ-0001/clave', null, AU)).s, 403);
});

/* ---------------- HU-4.4 Asignación y conciliación ---------------- */
test('ASG-01 asignar a usuario, equipo, aplicación y área actualiza cantidades (operación 2)', async () => {
  const a = (await nuevaAdq({ cantidad: 4 })).d.codigo, uid = db.prepare("SELECT id FROM usuarios WHERE correo='ingeniero@aguaclara.do'").get().id;
  assert.equal((await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Usuario', destino_ref: uid }, R)).d.disponibles, 3);
  assert.equal((await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Equipo', destino_nombre: 'PC-TEST-01' }, R)).d.disponibles, 2);
  assert.equal((await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Aplicación', destino_nombre: 'express' }, R)).d.disponibles, 1);
  assert.equal((await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Área', destino_nombre: 'Finanzas' }, R)).d.disponibles, 0);
  const d = await adq(a); assert.equal(d.asignadas, 4); assert.equal(d.disponibles, 0); assert.equal(d.asignaciones.length, 4);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM notificaciones WHERE usuario_id=? AND tipo=?').get(uid, 'Licencia').n, 1);
});
test('ASG-02 impide asignar más licencias que las disponibles y evita asignaciones duplicadas', async () => {
  const a = (await nuevaAdq({ cantidad: 2 })).d.codigo;
  assert.equal((await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Equipo', destino_nombre: 'PC-A' }, R)).s, 200);
  const dup = await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Equipo', destino_nombre: 'pc-a' }, R); assert.equal(dup.s, 409); assert.match(dup.d.error, /duplicad/i);
  const exceso = await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Área', destino_nombre: 'Compras', cantidad: 2 }, R); assert.equal(exceso.s, 409); assert.match(exceso.d.error, /No hay licencias suficientes/);
  assert.equal((await adq(a)).asignadas, 1, 'el rechazo no debe cambiar las cantidades'); assert.equal(bitUlt('Asignación de licencia').resultado, 'Rechazado');
});
test('ASG-03 una licencia vencida no admite asignaciones; la cantidad no puede bajar de lo asignado', async () => {
  const v = await call('POST', '/api/lic/asignaciones', { licencia: 'ADQ-0002', destino_tipo: 'Equipo', destino_nombre: 'PC-NUEVO' }, R); assert.equal(v.s, 409); assert.match(v.d.error, /venció/);
  assert.match((await call('PUT', '/api/lic/adquiridas/ADQ-0001', { cantidad: 2 }, R)).d.error, /asignada/);
});
test('ASG-04 liberar exige motivo, conserva historial y devuelve disponibilidad; reasignar mantiene trazabilidad', async () => {
  const a = (await nuevaAdq({ cantidad: 2 })).d.codigo; const id = (await call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Equipo', destino_nombre: 'PC-X' }, R)).d.id;
  assert.equal((await call('POST', `/api/lic/asignaciones/${id}/liberar`, {}, R)).s, 400);
  const re = await call('POST', `/api/lic/asignaciones/${id}/reasignar`, { destino_tipo: 'Área', destino_nombre: 'Soporte', motivo: 'Cambio de equipo' }, R); assert.equal(re.s, 200);
  let d = await adq(a); assert.equal(d.asignadas, 1); const viejo = d.asignaciones.find((g) => g.id === id), nuevo = d.asignaciones.find((g) => g.reasignada_de === id);
  assert.equal(viejo.estado, 'Liberada'); assert.match(viejo.motivo_liberacion, /Reasignada/); assert.equal(nuevo.destino, 'Soporte'); assert.equal(nuevo.estado, 'Activa');
  assert.equal((await call('POST', `/api/lic/asignaciones/${nuevo.id}/liberar`, { motivo: 'Equipo dado de baja' }, R)).s, 200);
  d = await adq(a); assert.equal(d.asignadas, 0); assert.equal(d.disponibles, 2); assert.equal(d.asignaciones.length, 2, 'el historial se conserva');
  assert.equal((await call('POST', `/api/lic/asignaciones/${nuevo.id}/liberar`, { motivo: 'otra vez' }, R)).s, 409);
});
test('ASG-05 la conciliación cuadra (adquiridas = asignadas + disponibles) y respeta la concurrencia', async () => {
  const a = (await nuevaAdq({ cantidad: 2 })).d.codigo;
  const rs = await Promise.all(['A', 'B', 'C', 'D', 'E'].map((x) => call('POST', '/api/lic/asignaciones', { licencia: a, destino_tipo: 'Equipo', destino_nombre: 'PC-' + x }, R)));
  assert.equal(rs.filter((r) => r.s === 200).length, 2, 'solo dos asignaciones simultáneas pueden prosperar'); assert.equal(rs.filter((r) => r.s === 409).length, 3);
  const c = (await call('GET', '/api/lic/conciliacion', null, R)).d; assert.ok(c.items.every((i) => i.consistente)); const fila = c.items.find((i) => i.codigo === a); assert.deepEqual([fila.adquiridas, fila.asignadas, fila.disponibles], [2, 2, 0]);
  assert.equal(c.totales.adquiridas, c.totales.asignadas + c.totales.disponibles);
});

/* ---------------- Vigencias (operaciones 3 y 4) ---------------- */
test('VIG-01 consulta activas, vencidas y próximas a vencer con disponibilidad correcta (operaciones 3 y 4)', async () => {
  const v = (await call('GET', '/api/lic/adquiridas?estado=Vencida', null, R)).d.items.map((x) => x.codigo); assert.ok(v.includes('ADQ-0002')); assert.ok(!v.includes('ADQ-0001'));
  const p = (await call('GET', '/api/lic/adquiridas?dias=30', null, R)).d.items.map((x) => x.codigo); assert.ok(p.includes('ADQ-0001') && p.includes('ADQ-0004')); assert.ok(!p.includes('ADQ-0002') && !p.includes('ADQ-0003'));
  const x = (await call('GET', '/api/lic/adquiridas/ADQ-0001', null, R)).d; assert.equal(x.cantidad, 10); assert.equal(x.asignadas, 5); assert.equal(x.disponibles, 5); assert.equal(x.dias_restantes, 25); assert.equal(x.estado, 'Por vencer');
  const ilim = (await call('GET', '/api/lic/adquiridas/ADQ-0004', null, R)).d; assert.equal(ilim.limitada, false); assert.equal(ilim.disponibles, null);
  const fut = (await call('GET', `/api/lic/adquiridas?corte=${dia(60)}`, null, R)).d.items.find((i) => i.codigo === 'ADQ-0001'); assert.equal(fut.estado, 'Vencida', 'la fecha de corte cambia el cálculo');
});

/* ---------------- HU-4.6 Alertas ---------------- */
test('ALE-01 genera alertas de vencimiento sin duplicarlas dentro de la ventana configurada', async () => {
  const l1 = (await call('GET', '/api/lic/alertas', null, R)).d; const venc = l1.items.filter((a) => a.tipo === 'Vencimiento');
  assert.ok(venc.some((a) => a.referencia === 'ADQ-0004' && a.criticidad === 'Alta')); assert.ok(venc.some((a) => a.referencia === 'ADQ-0002' && a.estado_vista === 'Vencida'));
  const r = await call('POST', '/api/lic/alertas/generar', null, R); assert.equal(r.d.creadas, 0, 'regenerar no debe crear duplicados'); assert.ok(r.d.omitidas > 0);
  const l2 = (await call('GET', '/api/lic/alertas', null, R)).d; assert.equal(l2.items.length, l1.items.length);
  const claves = db.prepare('SELECT clave FROM lic_alertas').all().map((x) => x.clave); assert.equal(new Set(claves).size, claves.length);
});
test('ALE-02 períodos de aviso configurables y validados; atender exige seguimiento', async () => {
  assert.equal((await call('PUT', '/api/lic/alertas/config', { ventanas: [0, 500] }, R)).s, 400); assert.equal((await call('PUT', '/api/lic/alertas/config', { ventanas: [] }, R)).s, 400);
  const ok = await call('PUT', '/api/lic/alertas/config', { ventanas: [90, 30, 7] }, R); assert.deepEqual(ok.d.ventanas, [90, 30, 7]);
  assert.ok((await call('GET', '/api/lic/alertas', null, R)).d.items.some((a) => a.referencia === 'ADQ-0003' ? false : a.tipo === 'Vencimiento'));
  await call('PUT', '/api/lic/alertas/config', { ventanas: [60, 30, 15, 7] }, R);
  const a = (await call('GET', '/api/lic/alertas?estado=Pendiente', null, R)).d.items[0];
  assert.equal((await call('PUT', '/api/lic/alertas/' + a.id, { estado: 'Atendida' }, R)).s, 400);
  assert.equal((await call('PUT', '/api/lic/alertas/' + a.id, { estado: 'Atendida', seguimiento: 'Se inició la renovación con el proveedor.' }, R)).s, 200);
  const l = (await call('GET', '/api/lic/alertas?estado=Atendida', null, R)).d; assert.ok(l.items.some((x) => x.id === a.id)); assert.ok(l.contadores.Atendida >= 1);
  assert.equal((await call('POST', '/api/lic/alertas/generar', null, R)).d.creadas, 0, 'una alerta atendida no se vuelve a crear');
});

/* ---------------- HU-4.5 Cumplimiento Open Source ---------------- */
test('OSS-01 revisión: sin licencia confirmada no se aprueba; incompatibilidad exige revisión humana; historial acumulado', async () => {
  const sin = (await call('GET', '/api/lic/cumplimiento?sin_licencia=1', null, R)).d.items.find((s) => s.codigo === 'SW-0006'); assert.ok(sin);
  const rv = (b, cod = 'SW-0006') => call('POST', `/api/lic/software/${cod}/revisiones`, b, R);
  assert.match((await rv({ estado: 'Revisado', evaluacion: 'Evaluación completa del componente.', decision: 'Aprobar' })).d.error, /sin licencia confirmada/);
  assert.equal((await rv({ estado: 'En revisión', evaluacion: 'Corta' })).s, 400);
  assert.match((await rv({ estado: 'Revisado', evaluacion: 'Evaluación completa del componente.', decision: 'Aprobar', incompatibilidad: true, nota_incompatibilidad: 'Posible conflicto de licencias con el código propietario.' }, 'SW-0003')).d.error, /Requiere atención/);
  assert.equal((await rv({ estado: 'Requiere atención', evaluacion: 'GPL en proyecto con partes propietarias.', incompatibilidad: true }, 'SW-0007')).s, 400, 'la incompatibilidad exige descripción');
  const ok = await rv({ estado: 'Requiere atención', evaluacion: 'GPL en proyecto con partes propietarias.', incompatibilidad: true, nota_incompatibilidad: 'Posible incompatibilidad; derivar a revisión humana.' }, 'SW-0007'); assert.equal(ok.s, 200);
  const aprobado = await rv({ estado: 'Revisado', evaluacion: 'Licencia BSD-3-Clause confirmada en el repositorio.', decision: 'Aprobado para uso.' }, 'SW-0003'); assert.equal(aprobado.s, 200);
  const h = (await call('GET', '/api/lic/software/SW-0007/cumplimiento', null, R)).d; assert.ok(h.revisiones.length >= 2); assert.equal(h.revisiones[0].revisor, 'Rosa Responsable'); assert.ok(h.revisiones[0].incompatibilidad);
  const lista = (await call('GET', '/api/lic/cumplimiento', null, R)).d; assert.match(lista.aviso, /no constituyen un dictamen legal/); assert.equal(lista.items.find((s) => s.codigo === 'SW-0003').revision, 'Revisado');
});
test('OSS-02 registrar y actualizar obligaciones por componente', async () => {
  const o = await call('POST', '/api/lic/software/SW-0002/obligaciones', { tipo: 'Atribución', descripcion: 'Incluir aviso MIT en la documentación.' }, R); assert.equal(o.s, 200);
  assert.equal((await call('POST', '/api/lic/software/SW-0002/obligaciones', { tipo: 'Inventada', descripcion: 'x' }, R)).s, 400);
  assert.equal((await call('PUT', '/api/lic/obligaciones/' + o.d.id, { estado: 'Cumplida' }, R)).s, 200);
  assert.equal((await call('GET', '/api/lic/software/SW-0002/cumplimiento', null, R)).d.obligaciones[0].estado, 'Cumplida');
});

/* ---------------- HU-4.7 Evidencias ---------------- */
const PDF_B64 = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
test('EVD-01 adjuntar evidencias (enlace y archivo) con autor, fecha, versión y relaciones; archivos validados', async () => {
  const enl = await call('POST', '/api/lic/evidencias', { titulo: 'Aviso de atribución', tipo: 'Atribución', enlace: 'https://ejemplo.invalid/aviso', version: '2.1', componente: 'SW-0002', clasificacion: 'Interna' }, R); assert.equal(enl.s, 200);
  const arc = await call('POST', '/api/lic/evidencias', { titulo: 'Informe PDF', tipo: 'Informe', archivo: 'data:application/pdf;base64,' + PDF_B64, archivo_nombre: 'informe.pdf', proyecto: 'PRY-0001' }, R); assert.equal(arc.s, 200);
  const falso = await call('POST', '/api/lic/evidencias', { titulo: 'Falso', tipo: 'Informe', archivo: 'data:application/pdf;base64,' + Buffer.from('MZ ejecutable').toString('base64'), archivo_nombre: 'falso.pdf', proyecto: 'PRY-0001' }, R); assert.equal(falso.s, 400);
  assert.equal((await call('POST', '/api/lic/evidencias', { titulo: 'Script', tipo: 'Otro', archivo: 'data:text/html;base64,PGI+', archivo_nombre: 'x.html', proyecto: 'PRY-0001' }, R)).s, 400);
  assert.equal((await call('POST', '/api/lic/evidencias', { titulo: 'Sin relación', tipo: 'Otro', enlace: 'https://ejemplo.invalid/x' }, R)).s, 400);
  const e = (await call('GET', '/api/lic/evidencias?componente=SW-0002', null, R)).d.items.find((x) => x.codigo === enl.d.codigo); assert.equal(e.version, '2.1'); assert.equal(e.autor, 'Rosa Responsable'); assert.ok(e.fecha);
  const c = (await call('GET', `/api/lic/evidencias/${arc.d.codigo}/contenido`, null, R)).d; assert.equal(c.mime, 'application/pdf');
});
test('EVD-02 los documentos confidenciales se restringen por rol y los contratos no pueden ser públicos', async () => {
  const lg = (await call('GET', '/api/lic/evidencias', null, G)).d.items.find((e) => e.codigo === 'EVD-0002'); assert.equal(lg.restringida, true); assert.equal(lg.enlace, null);
  assert.equal((await call('GET', '/api/lic/evidencias/EVD-0002/contenido', null, G)).s, 403); assert.equal((await call('GET', '/api/lic/evidencias/EVD-0002/contenido', null, AU)).s, 403);
  assert.equal(bitUlt('Consulta de evidencia').resultado, 'Rechazado');
  assert.equal((await call('GET', '/api/lic/evidencias/EVD-0002/contenido', null, R)).s, 200); assert.equal((await call('GET', '/api/lic/evidencias/EVD-0003/contenido', null, AU)).s, 200, 'el auditor sí consulta evidencias internas');
  assert.match((await call('POST', '/api/lic/evidencias', { titulo: 'Contrato público', tipo: 'Contrato', enlace: 'https://ejemplo.invalid/c', proyecto: 'PRY-0001', clasificacion: 'Pública' }, R)).d.error, /contrato/i);
  assert.equal((await call('POST', '/api/lic/evidencias', { titulo: 'X', tipo: 'Otro', enlace: 'https://e.invalid', proyecto: 'PRY-0001' }, AU)).s, 403, 'el auditor no registra evidencias');
});
test('EVD-03 buscar evidencias por proyecto o componente', async () => {
  assert.ok((await call('GET', '/api/lic/evidencias?proyecto=PRY-0002', null, R)).d.items.every((e) => e.proyecto && e.proyecto.codigo === 'PRY-0002'));
  assert.equal((await call('GET', '/api/lic/evidencias?componente=SW-0007', null, R)).d.items[0].codigo, 'EVD-0003');
});

/* ---------------- HU-4.8 Reportes (operación 5) ---------------- */
test('REP-01 el reporte muestra título, fecha de corte, filtros y datos que coinciden con la base', async () => {
  const r = (await call('GET', '/api/lic/reportes/disponibilidad?proveedor=PRV-0101&corte=' + dia(0), null, G)).d;
  assert.equal(r.titulo, 'Licencias asignadas y disponibles'); assert.equal(r.fecha_corte, dia(0)); assert.match(r.filtros, /Proveedor: PRV-0101/); assert.ok(r.fecha_generacion);
  const esperado = db.prepare("SELECT COUNT(*) n FROM lic_adquiridas a JOIN proveedores p ON p.id=a.proveedor_id WHERE p.codigo='PRV-0101' AND a.activo=1").get().n; assert.equal(r.filas.length, esperado);
  const ent = db.prepare("SELECT COALESCE(SUM(g.cantidad),0) s FROM lic_asignaciones g JOIN lic_adquiridas a ON a.id=g.adquirida_id JOIN proveedores p ON p.id=a.proveedor_id WHERE p.codigo='PRV-0101' AND g.estado='Activa' AND a.limitada=1").get().s;
  assert.equal(r.resumen.find(([k]) => k === 'Unidades asignadas')[1], ent);
  const sl = (await call('GET', '/api/lic/reportes/sin-licencia', null, G)).d; assert.ok(sl.filas.some((f) => f[0] === 'SW-0006'));
  const rp = (await call('GET', '/api/lic/reportes/revisiones?proyecto=PRY-0002', null, G)).d; assert.ok(rp.filas.every((f) => f[4].includes('Programa')));
  for (const t of ['vencimientos', 'uso', 'tipo-licencia', 'inventario']) assert.equal((await call('GET', '/api/lic/reportes/' + t, null, G)).s, 200);
  assert.equal((await call('GET', '/api/lic/reportes/inexistente', null, G)).s, 404);
});
test('REP-02 exporta CSV, Excel y PDF con los mismos datos; solo usuarios autorizados exportan', async () => {
  const j = (await call('GET', '/api/lic/reportes/vencimientos', null, G)).d;
  const csv = await call('GET', '/api/lic/reportes/vencimientos?formato=csv', null, G); assert.equal(csv.s, 200); assert.match(csv.ct, /text\/csv/); assert.match(csv.text, /Fecha de corte/); assert.ok(csv.text.includes('ADQ-0001') && csv.text.includes('Resumen'));
  assert.equal(csv.text.split('\n').filter((l) => /^ADQ-/.test(l)).length, j.filas.length);
  const x = await call('GET', '/api/lic/reportes/vencimientos?formato=xlsx', null, G); assert.equal(x.buf.slice(0, 2).toString(), 'PK'); assert.ok(x.buf.includes(Buffer.from('xl/workbook.xml'))); assert.match(x.ct, /spreadsheetml/);
  const p = await call('GET', '/api/lic/reportes/vencimientos?formato=pdf', null, G); assert.equal(p.buf.slice(0, 5).toString(), '%PDF-'); assert.ok(p.buf.slice(-6).toString().includes('%%EOF'));
  assert.equal((await call('GET', '/api/lic/reportes/vencimientos?formato=csv', null, AU)).s, 403, 'el auditor consulta pero no exporta');
  assert.equal((await call('GET', '/api/lic/reportes/vencimientos?formato=doc', null, G)).s, 400);
  assert.ok(bitUlt('Reporte exportado'));
});

/* ---------------- Permisos, auditoría y regresión ---------------- */
test('PER-01 permisos por rol y sesión obligatoria en los endpoints de licenciamiento', async () => {
  for (const u of ['/api/lic/catalogo', '/api/lic/adquiridas', '/api/lic/alertas', '/api/lic/reportes/vencimientos']) assert.equal((await call('GET', u)).s, 401);
  assert.equal((await call('GET', '/api/lic/adquiridas', null, ING)).s, 403); assert.equal((await call('GET', '/api/lic/catalogo', null, ING)).s, 200);
  assert.equal((await call('POST', '/api/lic/catalogo', { nombre: 'X' }, ING)).s, 403); assert.equal((await call('POST', '/api/lic/asignaciones', { licencia: 'ADQ-0001' }, AU)).s, 403);
  assert.equal((await call('DELETE', '/api/lic/catalogo/LIC-0001', null, ADM)).s, 403, 'el administrador no elimina del catálogo');
  assert.equal((await call('DELETE', '/api/lic/catalogo/LIC-0001', null, await sesion('super'))).s, 409, 'una licencia en uso no se elimina');
});
test('AUD-01 las acciones relevantes y los rechazos quedan en la bitácora inmutable', async () => {
  for (const a of ['Licencia registrada', 'Software registrado', 'Licencia adquirida registrada', 'Licencia asignada', 'Licencia liberada', 'Licencia reasignada', 'Evidencia registrada', 'Revisión de cumplimiento registrada']) assert.ok(bitUlt(a), 'falta en bitácora: ' + a);
  assert.ok(db.prepare("SELECT 1 FROM bitacora WHERE resultado='Rechazado' AND entidad LIKE 'licencia%'").get());
  assert.throws(() => db.prepare('DELETE FROM bitacora WHERE id=1').run(), /no se puede eliminar/);
});
test('DAT-01 integridad: restricciones de la base de datos impiden estados inconsistentes', async () => {
  assert.throws(() => db.prepare("INSERT INTO lic_software(codigo,nombre,version,tipo,fecha_incorporacion,creado,actualizado) VALUES('SW-X','x','1','Librería','2026-01-01',1,1)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO lic_asignaciones(adquirida_id,destino_tipo,destino_ref,destino_nombre,cantidad,fecha_asignacion,creado) VALUES(1,'Usuario','999','x',0,'2026-01-01',1)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO lic_asignaciones(adquirida_id,destino_tipo,destino_ref,destino_nombre,cantidad,fecha_asignacion,creado) SELECT adquirida_id,destino_tipo,destino_ref,destino_nombre,cantidad,fecha_asignacion,creado FROM lic_asignaciones WHERE estado='Activa' LIMIT 1").run(), /UNIQUE/);
  assert.throws(() => db.prepare('DELETE FROM lic_catalogo WHERE id=1').run(), /FOREIGN KEY/);
});
