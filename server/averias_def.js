// Definiciones del flujo de averías: acceso de invitado, panel de asignación, gestión de ingenieros y panel del ingeniero.
const FLUJO = ['Reportada', 'Pendiente', 'Asignada', 'En proceso', 'Resuelta', 'Cerrada'];
const FLUJO_LEGADO = { Reportada: 0, Pendiente: 0, Asignada: 1, 'En proceso': 1, Resuelta: 2, Cerrada: 2 }; // estado de 3 niveles que ya usaba el sistema
const URGENCIAS = ['Baja', 'Media', 'Alta', 'Crítica'];
const CATEGORIAS = ['Acueducto', 'Alcantarillado', 'Medidores y acometidas', 'Calidad del agua', 'Otra'];
const ESPECIALIDADES = ['Fugas y tuberías', 'Redes de distribución', 'Bombeo y presión', 'Medidores y acometidas', 'Calidad del agua', 'Alcantarillado', 'General'];
const DOCUMENTOS = ['Cédula dominicana (ciudadano)', 'Cédula dominicana emitida a extranjero residente'];

const MODULOS_AV = ['averias', 'ingenieros', 'mis_trabajos'];
const MODN_AV = { averias: 'Panel de asignación de averías', ingenieros: 'Gestión de ingenieros', mis_trabajos: 'Mis trabajos (ingeniero)' };
const ROLES_AV = ['Responsable de Averías', 'Invitado'];
const A = [1, 1, 1, 1], CRU = [1, 1, 1, 0], R_ = [0, 1, 0, 0];
const PERMISOS_AV = {
  'Super Administrador': { averias: A, ingenieros: A, mis_trabajos: A },
  'Administrador': { averias: A, ingenieros: A, mis_trabajos: R_ },
  'Responsable de Averías': { averias: CRU, ingenieros: CRU },
  'Supervisor': { averias: R_, ingenieros: R_ },
  'Auditor': { averias: R_, ingenieros: R_ },
  'Gerente': { averias: R_, ingenieros: R_ },
  'Ingeniero': { mis_trabajos: [0, 1, 1, 0] },
};

const SCHEMA_AV = `
CREATE TABLE IF NOT EXISTS invitados(
  id INTEGER PRIMARY KEY, usuario_id INTEGER UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
  cedula_cifrada TEXT NOT NULL, cedula_huella TEXT NOT NULL, cedula_ultimo TEXT NOT NULL, categoria_documento TEXT NOT NULL,
  nombres TEXT NOT NULL, apellidos TEXT NOT NULL, telefono TEXT NOT NULL, correo TEXT DEFAULT '',
  identidad_verificada INTEGER NOT NULL DEFAULT 0, fuente_verificacion TEXT NOT NULL DEFAULT 'Ingreso manual (sin verificar)',
  acepta_datos INTEGER NOT NULL, creado INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_inv_huella ON invitados(cedula_huella);
CREATE TABLE IF NOT EXISTS ingenieros_perfil(
  usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE, especialidad TEXT NOT NULL DEFAULT 'General',
  zona TEXT NOT NULL DEFAULT '', max_trabajos INTEGER NOT NULL DEFAULT 3 CHECK(max_trabajos BETWEEN 1 AND 20),
  disponibilidad TEXT NOT NULL DEFAULT 'Disponible' CHECK(disponibilidad IN ('Disponible','No disponible')), actualizado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS averias_trabajos(
  id INTEGER PRIMARY KEY, reporte_codigo TEXT NOT NULL REFERENCES reportes(codigo) ON DELETE CASCADE ON UPDATE CASCADE,
  ingeniero_id INTEGER NOT NULL REFERENCES usuarios(id), asignado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_asignacion INTEGER NOT NULL, prioridad TEXT NOT NULL CHECK(prioridad IN ('Baja','Media','Alta','Crítica')),
  instrucciones TEXT NOT NULL, fecha_limite TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'Asignada' CHECK(estado IN ('Asignada','Aceptada','En proceso','Resuelta','Rechazada','Reasignada')),
  motivo TEXT NOT NULL DEFAULT '', aceptado_en INTEGER, iniciado_en INTEGER, resuelto_en INTEGER, resolucion TEXT NOT NULL DEFAULT '', progreso INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS uq_trabajo_activo ON averias_trabajos(reporte_codigo) WHERE estado IN ('Asignada','Aceptada','En proceso');
CREATE INDEX IF NOT EXISTS idx_trabajo_ing ON averias_trabajos(ingeniero_id, estado);
CREATE TABLE IF NOT EXISTS averias_avances(
  id INTEGER PRIMARY KEY, trabajo_id INTEGER NOT NULL REFERENCES averias_trabajos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK(tipo IN ('Observación','Avance')), texto TEXT NOT NULL, porcentaje INTEGER, usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, fecha INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS averias_evidencias(
  id INTEGER PRIMARY KEY, reporte_codigo TEXT NOT NULL REFERENCES reportes(codigo) ON DELETE CASCADE ON UPDATE CASCADE,
  trabajo_id INTEGER REFERENCES averias_trabajos(id) ON DELETE CASCADE, origen TEXT NOT NULL CHECK(origen IN ('Invitado','Ingeniero')),
  nombre TEXT NOT NULL, mime TEXT NOT NULL, datos TEXT NOT NULL, usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, fecha INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS averias_eventos(
  id INTEGER PRIMARY KEY, reporte_codigo TEXT NOT NULL REFERENCES reportes(codigo) ON DELETE CASCADE ON UPDATE CASCADE,
  estado TEXT NOT NULL, fecha INTEGER NOT NULL, actor TEXT NOT NULL DEFAULT '', actor_rol TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '',
  visible_invitado INTEGER NOT NULL DEFAULT 1, texto_invitado TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_av_ev ON averias_eventos(reporte_codigo, id);
`;

// Columnas nuevas de «reportes» (se añaden de forma idempotente en db.js)
const COLS_REPORTES = [
  ['categoria', "TEXT NOT NULL DEFAULT ''"], ['ubicacion', "TEXT NOT NULL DEFAULT ''"], ['urgencia', "TEXT NOT NULL DEFAULT 'Media'"],
  ['flujo', "TEXT NOT NULL DEFAULT 'Pendiente'"], ['clave_huella', 'TEXT'], ['invitado_id', 'INTEGER REFERENCES invitados(id) ON DELETE SET NULL'],
];

/* ---- Cédula dominicana: formato XXX-XXXXXXX-X y dígito verificador (algoritmo de módulo 10 con pesos 1,2) ---- */
function validarCedula(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (d.length !== 11) return { ok: false, error: 'La cédula debe tener 11 dígitos (formato 000-0000000-0).' };
  if (/^(\d)\1{10}$/.test(d) || d.slice(0, 3) === '000') return { ok: false, error: 'El número de cédula no es válido.' };
  let s = 0; for (let i = 0; i < 10; i++) { let p = +d[i] * (i % 2 ? 2 : 1); if (p > 9) p -= 9; s += p; }
  if ((10 - (s % 10)) % 10 !== +d[10]) return { ok: false, error: 'El dígito verificador no coincide: revisa que el número esté bien escrito.' };
  return { ok: true, digitos: d, cedula: `${d.slice(0, 3)}-${d.slice(3, 10)}-${d[10]}` };
}
const mascara = (u) => `•••-•••••••-${u}`;

/* ---- Datos de demostración (reportes marcados como ejemplo) ---- */
function sembrarAvDemo(db, hash) {
  const t = Date.now(), H = 3600e3, D = 24 * H, rolId = (n) => db.prepare('SELECT id FROM roles WHERE nombre=?').get(n).id;
  const insU = db.prepare('INSERT OR IGNORE INTO usuarios(nombre,correo,telefono,clave_hash,rol_id,actualizado) VALUES(?,?,?,?,?,?)');
  insU.run('Ramón Responsable de Averías', 'averias@aguaclara.do', '809-555-0501', hash, rolId('Responsable de Averías'), t);
  insU.run('Inés Ingeniera', 'ingeniera@aguaclara.do', '809-555-0502', hash, rolId('Ingeniero'), t);
  insU.run('Julio Ingeniero', 'ingeniero3@aguaclara.do', '809-555-0503', hash, rolId('Ingeniero'), t);
  const uid = (c) => (db.prepare('SELECT id FROM usuarios WHERE correo=?').get(c + '@aguaclara.do') || {}).id;
  const per = db.prepare('INSERT OR REPLACE INTO ingenieros_perfil(usuario_id,especialidad,zona,max_trabajos,disponibilidad,actualizado) VALUES(?,?,?,?,?,?)');
  per.run(uid('ingeniero'), 'Fugas y tuberías', 'Santo Domingo Este', 3, 'Disponible', t);
  per.run(uid('ingeniera'), 'Redes de distribución', 'Distrito Nacional', 3, 'Disponible', t);
  per.run(uid('ingeniero3'), 'Bombeo y presión', 'Santo Domingo Norte', 2, 'Disponible', t);
  const rep = db.prepare("INSERT INTO reportes(codigo,municipio,sector,tipo,desde,descripcion,estado,contacto_nombre,contacto_telefono,creado,categoria,ubicacion,urgencia,flujo,ejemplo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)");
  const ev = db.prepare('INSERT INTO averias_eventos(reporte_codigo,estado,fecha,actor,actor_rol,nota,visible_invitado,texto_invitado) VALUES(?,?,?,?,?,?,?,?)');
  const hist = db.prepare('INSERT INTO reportes_historial(codigo,estado,fecha) VALUES(?,?,?)');
  const base = (cod, mun, sec, tipo, desc, urg, cat, ubi, fl, ts) => {
    rep.run(cod, mun, sec, tipo, null, desc, FLUJO_LEGADO[fl], 'Ejemplo', '809-000-0000', ts, cat, ubi, urg, fl);
    hist.run(cod, 0, ts); ev.run(cod, 'Reportada', ts, 'Sistema', 'Sistema', 'Reporte recibido', 1, 'Tu reporte fue recibido.'); ev.run(cod, 'Pendiente', ts, 'Sistema', 'Sistema', 'En cola de asignación', 1, 'Tu reporte está en cola para asignar un técnico.');
  };
  base('AV-0001', 'Santo Domingo Este', 'Los Mina', 'Falta de agua', 'Sin suministro desde hace dos días en varias calles del sector (reporte de ejemplo).', 'Alta', 'Acueducto', 'Calle 3 esq. Av. Mella', 'Pendiente', t - 5 * H);
  base('AV-0002', 'Distrito Nacional', 'Gazcue', 'Tubería dañada', 'Tubería principal rota frente a un comercio (reporte de ejemplo).', 'Crítica', 'Acueducto', 'Calle Santiago #45', 'Pendiente', t - 2 * H);
  base('AV-0003', 'Santo Domingo Este', 'Alma Rosa', 'Fuga en vía pública', 'Fuga constante en la acera; el agua corre hacia la calle (reporte de ejemplo).', 'Media', 'Acueducto', 'Av. Ecológica km 3', 'Asignada', t - 30 * H);
  const iv = uid('ingeniero'), adm = uid('averias');
  const tr = db.prepare("INSERT INTO averias_trabajos(reporte_codigo,ingeniero_id,asignado_por,fecha_asignacion,prioridad,instrucciones,fecha_limite,estado,aceptado_en,iniciado_en,progreso) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
  const dia = (n) => { const d = new Date(Date.now() + n * D); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  tr.run('AV-0003', iv, adm, t - 28 * H, 'Media', 'Inspeccionar la fuga, aislar el tramo y reparar la tubería. Confirmar presión al finalizar.', dia(2), 'Asignada', null, null, 0);
  ev.run('AV-0003', 'Asignada', t - 28 * H, 'Ramón Responsable de Averías', 'Responsable de Averías', 'Asignada a ingeniero', 1, 'Un técnico especializado fue asignado a tu reporte.');
  base('AV-0004', 'Santo Domingo Norte', 'Villa Mella', 'Fuga en vía pública', 'Fuga en la tubería de 4 pulgadas, ya reparada (reporte de ejemplo).', 'Alta', 'Acueducto', 'Calle Principal #12', 'Resuelta', t - 4 * D);
  const jr = uid('ingeniero3');
  db.prepare("INSERT INTO averias_trabajos(reporte_codigo,ingeniero_id,asignado_por,fecha_asignacion,prioridad,instrucciones,fecha_limite,estado,aceptado_en,iniciado_en,resuelto_en,resolucion,progreso) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run('AV-0004', jr, adm, t - 3.8 * D, 'Alta', 'Reparar la fuga de la tubería de 4 pulgadas.', dia(-2), 'Resuelta', t - 3.7 * D, t - 3.6 * D, t - 3.2 * D, 'Se reemplazó el tramo dañado y se verificó la presión.', 100);
  [['Asignada', 3.8, 'Un técnico especializado fue asignado a tu reporte.'], ['En proceso', 3.6, 'El técnico inició la reparación.'], ['Resuelta', 3.2, 'La reparación fue completada.']]
    .forEach(([e, d, tx]) => ev.run('AV-0004', e, t - d * D, 'Julio Ingeniero', 'Ingeniero', e, 1, tx));
  hist.run('AV-0004', 1, t - 3.8 * D); hist.run('AV-0004', 2, t - 3.2 * D); hist.run('AV-0003', 1, t - 28 * H);
  // DEMO-001 (reporte de ejemplo del sistema) entra a la cola de asignación
  if (!db.prepare("SELECT 1 FROM averias_eventos WHERE reporte_codigo='DEMO-001'").get()) {
    const r = db.prepare("SELECT creado FROM reportes WHERE codigo='DEMO-001'").get();
    if (r) { ev.run('DEMO-001', 'Reportada', r.creado, 'Sistema', 'Sistema', 'Reporte recibido', 1, 'Tu reporte fue recibido.'); ev.run('DEMO-001', 'Pendiente', r.creado, 'Sistema', 'Sistema', 'En cola de asignación', 1, 'Tu reporte está en cola para asignar un técnico.'); }
  }
}

module.exports = { FLUJO, FLUJO_LEGADO, URGENCIAS, CATEGORIAS, ESPECIALIDADES, DOCUMENTOS, MODULOS_AV, MODN_AV, ROLES_AV, PERMISOS_AV, SCHEMA_AV, COLS_REPORTES, validarCedula, mascara, sembrarAvDemo };
