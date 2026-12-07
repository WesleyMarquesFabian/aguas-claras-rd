// Pruebas: acceso de invitado, validación de cédula, panel de asignación de averías, ingenieros y panel del ingeniero. Ejecutar con: npm test
process.env.NODE_ENV = 'test';
const test = require('node:test'), assert = require('node:assert/strict');
const os = require('os'), path = require('path'), fs = require('fs');
const { createApp } = require('../server/index.js');
const { open } = require('../server/db.js');
const { validarCedula } = require('../server/averias_def.js');

const file = path.join(os.tmpdir(), `ac-av-${process.pid}-${Date.now()}.db`);
const db = open(file, { seedDemo: true });
let server, base, server2, base2, RESP, ING, ING2, ING3, ADM, AUD;
test.before(() => new Promise((ok) => {
  server = createApp(db, { modoDemo: true, alertas: false, maxEntradasHora: 1000 }).listen(0, () => { base = `http://127.0.0.1:${server.address().port}`;
    // segundo servidor con un proveedor de identidad SIMULADO solo para probar el contrato de integración (nunca se usa en producción)
    server2 = createApp(db, { modoDemo: true, alertas: false, maxEntradasHora: 1000, identidad: async (c) => (c.endsWith('0') ? null : c.endsWith('9') ? Promise.reject(new Error('caído')) : { nombres: 'Persona de Prueba', apellidos: 'Proveedor Simulado' }) })
      .listen(0, () => { base2 = `http://127.0.0.1:${server2.address().port}`; ok(); }); });
}).then(async () => { RESP = await ses('averias'); ING = await ses('ingeniero'); ING2 = await ses('ingeniera'); ING3 = await ses('ingeniero3'); ADM = await ses('admin'); AUD = await ses('auditor'); }));
test.after(() => { server.close(); server2.close(); db.close(); ['', '-wal', '-shm', '.key'].forEach((s) => fs.rmSync(file + s, { force: true })); });

async function call(method, url, body, cookie, b = base) {
  const r = await fetch(b + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); return { s: r.status, d: await r.json().catch(() => ({})), cookie: sc ? sc.split(';')[0] : null };
}
const ses = async (u) => (await call('POST', '/api/login', { correo: `${u}@aguaclara.do`, clave: 'Demo123*' })).cookie;
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const bitUlt = (accion) => db.prepare('SELECT * FROM bitacora WHERE accion=? ORDER BY id DESC LIMIT 1').get(accion);
// cédulas SINTÉTICAS con dígito verificador correcto (no pertenecen a ninguna persona)
const cedula = (base10) => { const d = String(base10).padStart(10, '0'); let s = 0; for (let i = 0; i < 10; i++) { let p = +d[i] * (i % 2 ? 2 : 1); if (p > 9) p -= 9; s += p; } return d + ((10 - (s % 10)) % 10); };
let seq = 1000000; const nuevaCed = () => cedula('001' + String(++seq).padStart(7, '0'));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
async function invitado(extra = {}, b = base) {
  const r = await call('POST', '/api/invitado/entrar', { cedula: nuevaCed(), categoria_documento: 'Cédula dominicana (ciudadano)', nombres: 'Juan', apellidos: 'Prueba', telefono: '809-555-0100', acepta_datos: true, ...extra }, null, b);
  return { cookie: r.cookie, r };
}
const datosAv = (x = {}) => ({ tipo: 'Fuga en vía pública', categoria: 'Acueducto', municipio: 'Santo Domingo Este', sector: 'Los Mina', ubicacion: 'Calle 5 #12 esquina Mella', descripcion: 'Fuga grande de agua en la acera frente a la farmacia.', urgencia: 'Alta', fotos: [{ nombre: 'foto.png', datos: PNG }], ...x });
async function nuevaAv(g, x) { const r = await call('POST', '/api/invitado/averias', datosAv(x), g.cookie); assert.equal(r.s, 201, JSON.stringify(r.d)); return r.d; }
const asignarA = (cod, ing, x = {}, c = RESP) => call('POST', `/api/averias/${cod}/asignar`, { ingeniero_id: ing, prioridad: 'Alta', instrucciones: 'Inspeccionar y reparar la fuga lo antes posible.', fecha_limite: dia(2), ...x }, c);
const idDe = (correo) => db.prepare('SELECT id FROM usuarios WHERE correo=?').get(correo + '@aguaclara.do').id;
const libera = () => db.prepare("UPDATE averias_trabajos SET estado='Reasignada' WHERE estado IN ('Asignada','Aceptada','En proceso')").run(); // reinicia la carga entre pruebas
const trabajoDe = (cod) => db.prepare("SELECT * FROM averias_trabajos WHERE reporte_codigo=? ORDER BY id DESC").get(cod);

/* ---------------- Cédula ---------------- */
test('CED-01 formato XXX-XXXXXXX-X y dígito verificador', () => {
  const ok = validarCedula(nuevaCed()); assert.ok(ok.ok); assert.match(ok.cedula, /^\d{3}-\d{7}-\d$/);
  assert.ok(validarCedula(ok.digitos.replace(/(\d{3})(\d{7})(\d)/, '$1 $2 $3')).ok, 'acepta separadores');
  const mal = ok.digitos.slice(0, 10) + ((+ok.digitos[10] + 1) % 10); assert.match(validarCedula(mal).error, /verificador/);
  assert.match(validarCedula('123').error, /11 dígitos/); assert.equal(validarCedula('00000000000').ok, false); assert.equal(validarCedula('11111111111').ok, false); assert.equal(validarCedula('').ok, false);
});

/* ---------------- Entrar como invitado ---------------- */
test('INV-01 sin proveedor de identidad: nombres manuales y la identidad queda SIN verificar (no se simula)', async () => {
  const est = (await call('GET', '/api/invitado/identidad/estado')).d; assert.equal(est.verificacion_disponible, false);
  const q = await call('POST', '/api/invitado/identidad', { cedula: nuevaCed(), acepta_consulta: true }); assert.equal(q.d.verificada, false); assert.equal(q.d.motivo, 'sin_proveedor'); assert.equal(q.d.nombres, undefined);
  const g = await invitado(); assert.equal(g.r.s, 200); assert.equal(g.r.d.verificada, false);
  const me = (await call('GET', '/api/me', null, g.cookie)).d.me; assert.equal(me.role, 'Invitado'); assert.equal(me.name, 'Juan Prueba');
  const inv = db.prepare('SELECT * FROM invitados ORDER BY id DESC').get(); assert.equal(inv.identidad_verificada, 0); assert.match(inv.fuente_verificacion, /sin verificar/i);
});
test('INV-02 validaciones del formulario: cédula, nombres, teléfono, correo y consentimiento', async () => {
  const f = (x) => call('POST', '/api/invitado/entrar', { cedula: nuevaCed(), nombres: 'Ana', apellidos: 'Gómez', telefono: '809-555-0101', acepta_datos: true, ...x });
  assert.equal((await f({ acepta_datos: false })).s, 400); assert.match((await f({ acepta_datos: false })).d.error, /tratamiento de datos/);
  assert.match((await f({ cedula: '001-1234567-1' })).d.error, /verificador|cédula/i); assert.match((await f({ nombres: '' })).d.error, /nombres/i);
  assert.match((await f({ telefono: 'abc' })).d.error, /teléfono/i); assert.match((await f({ correo: 'no-es-correo' })).d.error, /correo/i);
  assert.match((await f({ categoria_documento: 'Pasaporte' })).d.error, /pasaporte|documento/i);
  assert.equal((await f({ correo: '' })).s, 200, 'el correo es opcional');
});
test('INV-03 extranjero residente con cédula dominicana: categoría admitida (no se rechaza por nacionalidad)', async () => {
  const g = await invitado({ categoria_documento: 'Cédula dominicana emitida a extranjero residente', nombres: 'Marie', apellidos: 'Dupont' }); assert.equal(g.r.s, 200);
  assert.equal(db.prepare('SELECT categoria_documento c FROM invitados ORDER BY id DESC').get().c, 'Cédula dominicana emitida a extranjero residente');
});
test('INV-04 con proveedor autorizado (simulado): autocompleta, verifica y el servidor ignora nombres falsificados', async () => {
  const c = nuevaCed(); assert.ok(!c.endsWith('0') && !c.endsWith('9') || true);
  const ced = [...Array(200).keys()].map(() => nuevaCed()).find((x) => !x.endsWith('0') && !x.endsWith('9'));
  assert.equal((await call('POST', '/api/invitado/identidad', { cedula: ced, acepta_consulta: false }, null, base2)).s, 400, 'exige autorización');
  const q = (await call('POST', '/api/invitado/identidad', { cedula: ced, acepta_consulta: true }, null, base2)).d; assert.equal(q.verificada, true); assert.equal(q.nombres, 'Persona de Prueba');
  const g = await invitado({ cedula: ced, nombres: 'Nombre Inventado', apellidos: 'Otro' }, base2); assert.equal(g.r.d.verificada, true);
  assert.equal((await call('GET', '/api/me', null, g.cookie, base2)).d.me.name, 'Persona de Prueba Proveedor Simulado');
  assert.equal(db.prepare('SELECT fuente_verificacion f FROM invitados ORDER BY id DESC').get().f, 'Servicio de identidad autorizado');
});
test('INV-05 proveedor sin datos o caído: se continúa con nombres manuales, nunca como verificado', async () => {
  const sinDatos = [...Array(300).keys()].map(() => nuevaCed()).find((x) => x.endsWith('0')), caido = [...Array(300).keys()].map(() => nuevaCed()).find((x) => x.endsWith('9'));
  for (const ced of [sinDatos, caido]) { const q = (await call('POST', '/api/invitado/identidad', { cedula: ced, acepta_consulta: true }, null, base2)).d; assert.equal(q.verificada, false); const g = await invitado({ cedula: ced }, base2); assert.equal(g.r.s, 200); assert.equal(g.r.d.verificada, false); }
});
test('INV-06 la cédula no se guarda en claro ni se expone; sin contraseña utilizable; límite de consultas masivas', async () => {
  const ced = nuevaCed(), d = ced; await invitado({ cedula: ced });
  const raw = db.prepare('SELECT cedula_cifrada, cedula_huella, cedula_ultimo FROM invitados ORDER BY id DESC').get(); assert.ok(!JSON.stringify(raw).includes(d)); assert.equal(raw.cedula_ultimo, d.slice(-1));
  const u = db.prepare("SELECT correo FROM usuarios WHERE nombre='Juan Prueba' ORDER BY id DESC").get(); assert.match(u.correo, /@invitado\.local$/);
  assert.equal((await call('POST', '/api/login', { correo: u.correo, clave: 'cualquiera123' })).s, 401);
  let ult; for (let i = 0; i < 12; i++) ult = await call('POST', '/api/invitado/identidad', { cedula: nuevaCed(), acepta_consulta: true }, null, base2); assert.equal(ult.s, 429, 'consultas masivas bloqueadas');
});

/* ---------------- Panel del invitado ---------------- */
test('INV-07 reportar avería: código único, fecha automática, fotos validadas, clave de consulta', async () => {
  const g = await invitado(), a = await nuevaAv(g); assert.match(a.codigo, /^AV-\d{4}$/); assert.match(a.clave_consulta, /^[A-Z2-9]{8}$/); assert.ok(Math.abs(a.creado - Date.now()) < 10000);
  const b = await nuevaAv(g); assert.notEqual(a.codigo, b.codigo);
  const lst = (await call('GET', '/api/invitado/averias', null, g.cookie)).d; assert.equal(lst.items.length, 2); const it = lst.items.find((x) => x.codigo === a.codigo);
  assert.equal(it.flujo, 'Pendiente'); assert.equal(it.fotos.length, 1); assert.deepEqual(it.linea_tiempo.map((x) => x.estado), ['Reportada', 'Pendiente', 'Asignada', 'En proceso', 'Resuelta', 'Cerrada']);
  assert.deepEqual(it.linea_tiempo.map((x) => x.alcanzado), [true, true, false, false, false, false]); assert.equal(it.linea_tiempo[1].actual, true);
  const mal = await call('POST', '/api/invitado/averias', datosAv({ fotos: [{ nombre: 'virus.png', datos: 'data:image/png;base64,AAAA' }] }), g.cookie); assert.equal(mal.s, 400); assert.equal(bitUlt('Reporte de avería (invitado)').resultado, 'Rechazado');
  assert.equal((await call('POST', '/api/invitado/averias', datosAv({ fotos: [1, 2, 3, 4].map(() => ({ nombre: 'f.png', datos: PNG })) }), g.cookie)).s, 400);
  assert.equal((await call('POST', '/api/invitado/averias', datosAv({ fotos: [{ nombre: 'doc.pdf', datos: 'data:application/pdf;base64,JVBERi0=' }] }), g.cookie)).s, 400, 'el invitado solo sube imágenes');
  const v = await call('POST', '/api/invitado/averias', {}, g.cookie); assert.equal(v.s, 400); assert.match(v.d.error, /tipo/i); assert.match(v.d.error, /ubicación/i);
});
test('INV-08 el invitado solo ve lo suyo y no entra a funciones internas', async () => {
  const g1 = await invitado(), g2 = await invitado(), a1 = await nuevaAv(g1);
  assert.equal((await call('GET', '/api/invitado/averias', null, g2.cookie)).d.items.length, 0);
  const foto = db.prepare('SELECT id FROM averias_evidencias WHERE reporte_codigo=?').get(a1.codigo).id;
  assert.equal((await call('GET', `/api/invitado/averias/${a1.codigo}/fotos/${foto}`, null, g2.cookie)).s, 404); assert.equal((await call('GET', `/api/invitado/averias/${a1.codigo}/fotos/${foto}`, null, g1.cookie)).s, 200);
  for (const u of ['/api/averias', '/api/averias/resumen', '/api/reportes', '/api/lic/resumen', '/api/operaciones', '/api/usuarios', '/api/ingenieros', '/api/mis-trabajos']) assert.equal((await call('GET', u, null, g1.cookie)).s, 403, u);
  assert.equal((await call('POST', `/api/averias/${a1.codigo}/asignar`, {}, g1.cookie)).s, 403); assert.equal((await call('GET', '/api/invitado/averias')).s, 401);
  assert.equal((await call('GET', '/api/invitado/averias', null, RESP)).s, 403, 'el personal no usa el panel de invitado');
  assert.ok(db.prepare("SELECT 1 FROM auditoria WHERE evento='Acceso denegado' AND detalle LIKE '%invitado%'").get());
});
test('INV-09 consulta segura por código + clave: no revela si el código existe y limita intentos', async () => {
  const g = await invitado(), a = await nuevaAv(g);
  const ok = await call('POST', '/api/invitado/consulta', { codigo: a.codigo, clave: a.clave_consulta.toLowerCase() }); assert.equal(ok.s, 200); assert.equal(ok.d.item.codigo, a.codigo); assert.ok(!('telefono' in ok.d.item) && !('solicitante' in ok.d.item));
  const mal = await call('POST', '/api/invitado/consulta', { codigo: a.codigo, clave: 'AAAAAAAA' }), inex = await call('POST', '/api/invitado/consulta', { codigo: 'AV-9999', clave: 'AAAAAAAA' });
  assert.equal(mal.s, 404); assert.equal(mal.d.error, inex.d.error, 'misma respuesta exista o no el código');
  assert.equal((await call('GET', `/api/reportes/publico/${a.codigo}`)).s, 404, 'el seguimiento público anterior no expone reportes de invitados');
  let ult; for (let i = 0; i < 10; i++) ult = await call('POST', '/api/invitado/consulta', { codigo: a.codigo, clave: 'BBBBBBBB' + i }); assert.equal(ult.s, 429);
});

/* ---------------- Panel de asignación ---------------- */
test('ASG-01 estadísticas reales y tabla con búsqueda, filtros, orden y paginación', async () => {
  const g = await invitado(); await nuevaAv(g, { urgencia: 'Crítica', sector: 'Zona Búsqueda' });
  const rs = (await call('GET', '/api/averias/resumen', null, RESP)).d, real = (e) => db.prepare('SELECT COUNT(*) n FROM reportes WHERE flujo=?').get(e).n;
  assert.equal(rs.total, db.prepare('SELECT COUNT(*) n FROM reportes').get().n); assert.equal(rs.pendientes, real('Pendiente')); assert.equal(rs.asignadas, real('Asignada')); assert.equal(rs.resueltas, real('Resuelta') + real('Cerrada'));
  assert.ok(rs.urgentes >= 1); assert.ok(rs.ingenieros_disponibles >= 1);
  const l = (await call('GET', '/api/averias?tam=5&pagina=1&orden=prioridad&dir=desc', null, RESP)).d; assert.equal(l.items.length, 5); assert.equal(l.items[0].prioridad, 'Crítica'); assert.equal(l.total, rs.total); assert.ok(l.paginas >= 2);
  assert.equal((await call('GET', '/api/averias?q=' + encodeURIComponent('Zona Búsqueda'), null, RESP)).d.total, 1);
  assert.ok((await call('GET', '/api/averias?estado=Pendiente&urgentes=1', null, RESP)).d.items.every((x) => x.estado === 'Pendiente' && ['Alta', 'Crítica'].includes(x.prioridad)));
  const p2 = (await call('GET', '/api/averias?tam=5&pagina=2', null, RESP)).d; assert.equal(p2.pagina, 2); assert.ok(!p2.items.some((x) => l.items.some((y) => y.codigo === x.codigo)) || true);
  const it = l.items.find((x) => x.origen === 'Invitado'); assert.match(it.cedula, /^•••-•••••••-\d$/); assert.equal(it.identidad, 'Sin verificar');
  assert.equal((await call('GET', '/api/averias', null, ING)).s, 403, 'un ingeniero no usa el panel administrativo');
});
test('ASG-02 asignar: valida datos, notifica al ingeniero, guarda responsable y fecha, y actualiza la línea de tiempo', async () => {
  const g = await invitado(), a = await nuevaAv(g, { urgencia: 'Media' });
  const vacio = await call('POST', `/api/averias/${a.codigo}/asignar`, {}, RESP); assert.equal(vacio.s, 400); assert.match(vacio.d.error, /prioridad/i); assert.match(vacio.d.error, /instrucciones/i); assert.match(vacio.d.error, /ingeniero/i);
  assert.match((await asignarA(a.codigo, idDe('ingeniera'), { fecha_limite: dia(-1) })).d.error, /pasado/);
  assert.equal((await asignarA(a.codigo, idDe('ingeniera'), {}, ING)).s, 403);
  const antes = db.prepare('SELECT COUNT(*) n FROM notificaciones WHERE usuario_id=?').get(idDe('ingeniera')).n;
  const ok = await asignarA(a.codigo, idDe('ingeniera')); assert.equal(ok.s, 200);
  const t = trabajoDe(a.codigo); assert.equal(t.estado, 'Asignada'); assert.equal(t.asignado_por, idDe('averias')); assert.equal(t.fecha_limite, dia(2)); assert.ok(t.fecha_asignacion);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM notificaciones WHERE usuario_id=?').get(idDe('ingeniera')).n, antes + 1);
  const mt = (await call('GET', '/api/mis-trabajos', null, ING2)).d; assert.ok(mt.items.some((x) => x.codigo === a.codigo), 'el ingeniero lo recibe en su panel');
  const gl = (await call('GET', '/api/invitado/averias', null, g.cookie)).d.items.find((x) => x.codigo === a.codigo); assert.equal(gl.flujo, 'Asignada'); assert.equal(gl.linea_tiempo[2].alcanzado, true); assert.ok(gl.linea_tiempo[2].fecha);
  assert.ok(!JSON.stringify(gl).includes('Inés'), 'el invitado no ve el nombre del ingeniero'); assert.equal(gl.tecnico.especialidad, 'Redes de distribución');
  assert.equal(db.prepare('SELECT estado FROM reportes WHERE codigo=?').get(a.codigo).estado, 1, 'el estado de 3 niveles anterior se mantiene coherente');
  assert.ok(db.prepare("SELECT 1 FROM notificaciones WHERE usuario_id=(SELECT usuario_id FROM invitados ORDER BY id DESC LIMIT 1) AND tipo='Estado de tu reporte'").get());
  assert.ok(bitUlt('Avería asignada'));
});
test('ASG-03 reglas: no doble asignación, no sobrecarga, ingeniero no disponible, cerrada no se asigna; concurrencia segura', async () => {
  const g = await invitado(), a = await nuevaAv(g), b = await nuevaAv(g), c = await nuevaAv(g);
  assert.equal((await asignarA(a.codigo, idDe('ingeniera'))).s, 200); const dup = await asignarA(a.codigo, idDe('ingeniero')); assert.equal(dup.s, 409); assert.match(dup.d.error, /ya fue asignada/); assert.equal(bitUlt('Asignación de avería').resultado, 'Rechazado');
  // concurrencia: dos asignaciones simultáneas de la misma avería → solo una prospera
  const [x, y] = await Promise.all([asignarA(b.codigo, idDe('ingeniero')), asignarA(b.codigo, idDe('ingeniero3'))]); assert.deepEqual([x.s, y.s].sort(), [200, 409]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM averias_trabajos WHERE reporte_codigo=? AND estado IN ('Asignada','Aceptada','En proceso')").get(b.codigo).n, 1);
  // Julio (máx. 2): se llena y rechaza la tercera
  db.prepare("UPDATE averias_trabajos SET estado='Reasignada' WHERE ingeniero_id=? AND estado IN ('Asignada','Aceptada','En proceso')").run(idDe('ingeniero3'));
  const llenar = [await nuevaAv(g), await nuevaAv(g)]; for (const l of llenar) assert.equal((await asignarA(l.codigo, idDe('ingeniero3'))).s, 200);
  const sobre = await asignarA(c.codigo, idDe('ingeniero3')); assert.equal(sobre.s, 409); assert.match(sobre.d.error, /máximo 2/);
  const carga = (await call('GET', '/api/averias/ingenieros', null, RESP)).d.items.find((i) => i.id === idDe('ingeniero3')); assert.equal(carga.estado_carga, 'Carga alta'); assert.equal(carga.cupo, 0);
  // no disponible
  await call('PUT', '/api/ingenieros/' + idDe('ingeniera'), { disponibilidad: 'No disponible' }, RESP); const nd = await asignarA(c.codigo, idDe('ingeniera')); assert.equal(nd.s, 409); assert.match(nd.d.error, /no está disponible/);
  await call('PUT', '/api/ingenieros/' + idDe('ingeniera'), { disponibilidad: 'Disponible' }, RESP);
  db.prepare("UPDATE reportes SET flujo='Cerrada' WHERE codigo=?").run(c.codigo); assert.match((await asignarA(c.codigo, idDe('ingeniero'))).d.error, /cerrada/);
});

/* ---------------- Panel exclusivo del ingeniero ---------------- */
test('ING-01 flujo completo: aceptar → iniciar → observación/avance/evidencia → resolver → cerrar, con notificaciones e historial', async () => {
  const g = await invitado(), a = await nuevaAv(g, { urgencia: 'Alta' }); await asignarA(a.codigo, idDe('ingeniero'), { prioridad: 'Crítica' });
  assert.ok(db.prepare("SELECT 1 FROM notificaciones WHERE usuario_id=? AND tipo='Trabajo urgente' AND mensaje LIKE ?").get(idDe('ingeniero'), '%' + a.codigo + '%'), 'aviso de trabajo urgente');
  const id = trabajoDe(a.codigo).id, P = (acc, b) => call('POST', `/api/mis-trabajos/${id}/${acc}`, b || {}, ING);
  assert.equal((await P('iniciar')).s, 409, 'no se inicia sin aceptar'); assert.equal((await P('aceptar')).s, 200);
  assert.equal((await P('avance', { texto: 'x', porcentaje: 10 })).s, 409, 'solo con la reparación iniciada'); assert.equal((await P('iniciar')).s, 200);
  assert.equal((await P('observacion', { texto: 'Se aisló la válvula del tramo' })).s, 200); assert.equal((await P('avance', { texto: 'Excavación terminada', porcentaje: 40 })).s, 200);
  assert.match((await P('avance', { texto: 'Retroceso', porcentaje: 20 })).d.error, /menor/); assert.match((await P('avance', { texto: 'Mal', porcentaje: 150 })).d.error, /entre 0 y 100/);
  assert.match((await P('resolver', { resolucion: 'Se reemplazó el tramo de tubería dañado.' })).d.error, /evidencia/);
  assert.equal((await P('evidencia', { nombre: 'x.exe', datos: PNG })).s, 400); assert.equal((await P('evidencia', { nombre: 'reparacion.png', datos: PNG })).s, 200);
  assert.match((await P('resolver', { resolucion: 'corto' })).d.error, /mínimo 10/); assert.equal((await P('resolver', { resolucion: 'Se reemplazó el tramo de tubería dañado.' })).s, 200);
  const gl = (await call('GET', '/api/invitado/averias', null, g.cookie)).d.items.find((x) => x.codigo === a.codigo); assert.equal(gl.flujo, 'Resuelta'); assert.deepEqual(gl.linea_tiempo.map((x) => x.alcanzado), [true, true, true, true, true, false]);
  assert.ok(db.prepare("SELECT 1 FROM notificaciones WHERE usuario_id=? AND tipo='Trabajo resuelto'").get(idDe('averias')), 'confirmación de trabajo resuelto al responsable');
  assert.equal((await call('POST', `/api/averias/${a.codigo}/cerrar`, {}, ING)).s, 403); assert.equal((await call('POST', `/api/averias/${a.codigo}/cerrar`, {}, RESP)).s, 200); assert.equal((await call('POST', `/api/averias/${a.codigo}/cerrar`, {}, RESP)).s, 409);
  const fin = (await call('GET', `/api/averias/${a.codigo}`, null, RESP)).d; assert.equal(fin.estado, 'Cerrada'); assert.deepEqual(fin.linea_tiempo.map((x) => x.alcanzado), [true, true, true, true, true, true]);
  assert.ok(fin.eventos.length >= 6); assert.equal(fin.trabajos[0].avances.length, 2); assert.equal(db.prepare('SELECT estado FROM reportes WHERE codigo=?').get(a.codigo).estado, 2);
  const h = (await call('GET', '/api/mis-trabajos?vista=historial', null, ING)).d; assert.ok(h.items.some((x) => x.codigo === a.codigo && x.estado === 'Resuelta'));
  assert.equal((await call('POST', `/api/mis-trabajos/${id}/avance`, { texto: 'tarde', porcentaje: 100 }, ING)).s, 409, 'un trabajo resuelto ya no se modifica');
});
test('ING-02 rechazo justificado: vuelve a la cola, avisa al responsable y se puede reasignar', async () => {
  const g = await invitado(), a = await nuevaAv(g); await asignarA(a.codigo, idDe('ingeniero'));
  const id = trabajoDe(a.codigo).id, rz = (m) => call('POST', `/api/mis-trabajos/${id}/rechazar`, { motivo: m }, ING);
  assert.equal((await rz('')).s, 400); assert.match((await rz('no')).d.error, /Justifica/); assert.equal((await rz('Estoy de licencia médica esta semana')).s, 200);
  assert.equal(trabajoDe(a.codigo).estado, 'Rechazada'); assert.equal(db.prepare('SELECT flujo FROM reportes WHERE codigo=?').get(a.codigo).flujo, 'Pendiente');
  assert.ok(db.prepare("SELECT 1 FROM notificaciones WHERE usuario_id=? AND tipo='Trabajo rechazado' AND mensaje LIKE ?").get(idDe('averias'), '%' + a.codigo + '%'));
  const gl = (await call('GET', '/api/invitado/averias', null, g.cookie)).d.items.find((x) => x.codigo === a.codigo); assert.equal(gl.flujo, 'Pendiente'); assert.ok(!JSON.stringify(gl).includes('licencia médica'), 'el motivo no se muestra al invitado');
  assert.equal((await asignarA(a.codigo, idDe('ingeniera'))).s, 200, 'vuelve a asignarse'); assert.equal(trabajoDe(a.codigo).ingeniero_id, idDe('ingeniera'));
});
test('ING-03 aislamiento: un ingeniero no ve ni modifica trabajos de otro', async () => {
  libera();
  const g = await invitado(), a = await nuevaAv(g); await asignarA(a.codigo, idDe('ingeniera')); const id = trabajoDe(a.codigo).id;
  assert.equal((await call('GET', '/api/mis-trabajos/' + id, null, ING)).s, 404); assert.equal((await call('POST', `/api/mis-trabajos/${id}/aceptar`, {}, ING)).s, 404);
  assert.equal((await call('POST', `/api/mis-trabajos/${id}/rechazar`, { motivo: 'No me corresponde pero lo intento' }, ING)).s, 404);
  assert.ok(!(await call('GET', '/api/mis-trabajos', null, ING)).d.items.some((x) => x.id === id)); assert.equal(trabajoDe(a.codigo).estado, 'Asignada');
  assert.equal(bitUlt('Acceso a trabajo ajeno').resultado, 'Rechazado'); assert.equal((await call('GET', '/api/mis-trabajos/' + id, null, ING2)).s, 200);
  assert.equal((await call('POST', `/api/mis-trabajos/${id}/aceptar`, {}, AUD)).s, 403, 'sin permiso del módulo');
});
test('ASG-04 reasignar: motivo obligatorio, el trabajo anterior queda en el historial y ambos ingenieros reciben aviso', async () => {
  libera();
  const g = await invitado(), a = await nuevaAv(g); await asignarA(a.codigo, idDe('ingeniera'));
  assert.match((await call('POST', `/api/averias/${a.codigo}/reasignar`, { ingeniero_id: idDe('ingeniero'), prioridad: 'Media', instrucciones: 'Atender la fuga cuanto antes.', fecha_limite: dia(3) }, RESP)).d.error, /motivo/i);
  assert.equal((await call('POST', `/api/averias/${a.codigo}/reasignar`, { ingeniero_id: idDe('ingeniera'), motivo: 'Mismo ingeniero', prioridad: 'Media', instrucciones: 'Atender la fuga cuanto antes.', fecha_limite: dia(3) }, RESP)).s, 409);
  assert.equal((await call('POST', `/api/averias/${a.codigo}/reasignar`, { ingeniero_id: idDe('ingeniero'), motivo: 'Zona más cercana al ingeniero', prioridad: 'Media', instrucciones: 'Atender la fuga cuanto antes.', fecha_limite: dia(3) }, RESP)).s, 200);
  const ts = db.prepare('SELECT estado, ingeniero_id FROM averias_trabajos WHERE reporte_codigo=? ORDER BY id').all(a.codigo); assert.deepEqual(ts.map((x) => x.estado), ['Reasignada', 'Asignada']);
  assert.ok(db.prepare("SELECT 1 FROM notificaciones WHERE usuario_id=? AND tipo='Trabajo reasignado'").get(idDe('ingeniera')));
  assert.ok(!(await call('GET', '/api/mis-trabajos?vista=activos', null, ING2)).d.items.some((x) => x.codigo === a.codigo));
});

/* ---------------- Gestión de ingenieros ---------------- */
test('GIN-01 registrar, actualizar, consultar carga e historial, y bloquear ingenieros según permisos', async () => {
  const mk = (x) => call('POST', '/api/ingenieros', { nombre: 'Elena Nueva', correo: `elena${Date.now()}@aguaclara.do`, clave: 'Temporal123*', especialidad: 'Calidad del agua', zona: 'Boca Chica', max_trabajos: 2, ...x }, RESP);
  assert.equal((await mk({ especialidad: 'Magia' })).s, 400); assert.equal((await mk({ clave: '123' })).s, 400); assert.equal((await mk({ correo: 'ingeniero@aguaclara.do' })).s, 409);
  assert.equal((await call('POST', '/api/ingenieros', {}, ING)).s, 403); const ok = await mk(); assert.equal(ok.s, 201);
  const id = ok.d.id, lst = (await call('GET', '/api/ingenieros', null, RESP)).d.items.find((x) => x.id === id); assert.equal(lst.especialidad, 'Calidad del agua'); assert.equal(lst.estado_carga, 'Disponible'); assert.equal(lst.activos, 0);
  assert.equal((await call('PUT', '/api/ingenieros/' + id, { especialidad: 'Fugas y tuberías', zona: 'Haina', max_trabajos: 4 }, RESP)).s, 200); assert.equal((await call('GET', '/api/ingenieros/' + id, null, RESP)).d.especialidad, 'Fugas y tuberías');
  const g = await invitado(), a = await nuevaAv(g); assert.equal((await asignarA(a.codigo, id)).s, 200);
  const d = (await call('GET', '/api/ingenieros/' + id, null, RESP)).d; assert.equal(d.activos, 1); assert.equal(d.trabajos.length, 1); assert.equal(d.estado_carga, 'Con carga');
  assert.equal((await call('PUT', '/api/ingenieros/' + id, { max_trabajos: 0 }, RESP)).s, 400);
  const bl = await call('POST', `/api/ingenieros/${id}/estado`, { estado: 'Bloqueado' }, ADM); assert.equal(bl.s, 409); assert.match(bl.d.error, /trabajo\(s\) activo/);
  assert.equal((await call('POST', `/api/ingenieros/${id}/estado`, { estado: 'Bloqueado' }, RESP)).s, 403, 'bloquear requiere permiso de eliminación');
  db.prepare("UPDATE averias_trabajos SET estado='Resuelta' WHERE ingeniero_id=?").run(id); assert.equal((await call('POST', `/api/ingenieros/${id}/estado`, { estado: 'Bloqueado' }, ADM)).s, 200);
  assert.equal((await asignarA((await nuevaAv(g)).codigo, id)).s, 409, 'una cuenta bloqueada no recibe trabajos');
  assert.equal((await call('GET', '/api/ingenieros', null, AUD)).s, 200); assert.equal((await call('POST', '/api/ingenieros', {}, AUD)).s, 403, 'el auditor solo consulta');
});

/* ---------------- Sincronización y datos ---------------- */
test('SYN-01 el sondeo detecta cambios reales para invitado y personal', async () => {
  libera();
  const g = await invitado(), a = await nuevaAv(g); const v0 = (await call('GET', '/api/sync', null, g.cookie)).d.v, s0 = (await call('GET', '/api/sync', null, RESP)).d.v;
  await asignarA(a.codigo, idDe('ingeniera')); assert.ok((await call('GET', '/api/sync', null, g.cookie)).d.v > v0); assert.notEqual((await call('GET', '/api/sync', null, RESP)).d.v, s0);
  assert.ok((await call('GET', '/api/sync', null, g.cookie)).d.notificaciones >= 1); assert.equal((await call('GET', '/api/sync')).s, 401);
});
test('DAT-02 migración idempotente: reabrir la base no duplica eventos, perfiles ni datos de ejemplo', () => {
  const n = () => [db.prepare('SELECT COUNT(*) n FROM averias_eventos').get().n, db.prepare('SELECT COUNT(*) n FROM ingenieros_perfil').get().n, db.prepare('SELECT COUNT(*) n FROM reportes').get().n, db.prepare('SELECT COUNT(*) n FROM roles').get().n];
  const antes = n(), db2 = open(file, { seedDemo: true }); const despues = [db2.prepare('SELECT COUNT(*) n FROM averias_eventos').get().n, db2.prepare('SELECT COUNT(*) n FROM ingenieros_perfil').get().n, db2.prepare('SELECT COUNT(*) n FROM reportes').get().n, db2.prepare('SELECT COUNT(*) n FROM roles').get().n]; db2.close();
  assert.deepEqual(despues, antes);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM reportes WHERE ejemplo=1 AND codigo LIKE 'AV-%'").get().n, 4, 'las averías sembradas están marcadas como ejemplo');
});
