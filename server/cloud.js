// Épica 5 – Gestión de implementación en cloud (HU-5.1 a HU-5.10).
// Reglas clave:
//  · Los secretos se guardan cifrados (AES-256-GCM) y NUNCA se devuelven por la API, la bitácora ni los logs.
//  · El sistema controla y registra la publicación (aprobaciones, verificación, rollback, historial); la publicación en sí la hace el CI/CD o el proveedor.
//  · Las verificaciones y comprobaciones de disponibilidad son peticiones HTTP reales; los costos son datos que se registran con su fuente (no se inventan).
const crypto = require('crypto');
const { AMBIENTES } = require('./epica5');

const SECRETO_RE = /(pass(word)?|clave|token|secret|private|api[_-]?key|credential|auth|cert)/i;
const PATRONES_SECRETO = [
  [/(authorization|bearer)\s*[:=]?\s*[A-Za-z0-9._~+\/=-]{8,}/gi, '$1 [oculto]'],
  [/\b([\w.-]*(?:password|passwd|pwd|clave|contrase(?:ñ|n)a|token|secret|api[_-]?key|access[_-]?key))\s*[:=]\s*("[^"]*"|'[^']*'|\S+)/gi, '$1=[oculto]'],
  [/\b(?:ghp|gho|ghs|ghu|github_pat|sk|rk|xox[abp]|glpat)[-_][A-Za-z0-9_-]{10,}/g, '[token oculto]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[clave oculta]'],
  [/:\/\/[^\s:@\/]+:[^\s@\/]+@/g, '://[credenciales ocultas]@'],
  [/\b[A-Fa-f0-9]{40,}\b/g, '[valor largo oculto]'],
];
const limpiar = (s, n = 4000) => PATRONES_SECRETO.reduce((t, [re, r]) => t.replace(re, r), String(s == null ? '' : s)).slice(0, n);
const pareceSecreto = (v) => /^(ghp|gho|ghs|github_pat|sk|rk|glpat|xox[abp])[-_]\S{10,}/.test(v) || /^AKIA[0-9A-Z]{16}$/.test(v) || /(password|token|secret|api[_-]?key)\s*[=:]\s*\S+/i.test(v) || /^[A-Za-z0-9+\/=_-]{40,}$/.test(v);

// ---- métricas propias del proceso (reales): solicitudes, errores 5xx y latencia ----
const M = { desde: Date.now(), total: 0, e5xx: 0, e4xx: 0, msSuma: 0, ultimos: [] };
function middleware(req, res, next) {
  const t = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - t) / 1e6; M.total++; M.msSuma += ms;
    if (res.statusCode >= 500) M.e5xx++; else if (res.statusCode >= 400) M.e4xx++;
    M.ultimos.push(ms); if (M.ultimos.length > 500) M.ultimos.shift();
  });
  next();
}
const metricas = () => { const o = [...M.ultimos].sort((a, b) => a - b); return { iniciado: M.desde, uptime_s: Math.round((Date.now() - M.desde) / 1000), solicitudes: M.total, errores_5xx: M.e5xx, errores_4xx: M.e4xx,
  latencia_media_ms: M.total ? Math.round((M.msSuma / M.total) * 10) / 10 : 0, latencia_p95_ms: o.length ? Math.round(o[Math.floor(o.length * 0.95) - (o.length * 0.95 === Math.floor(o.length * 0.95) ? 1 : 0)] || o[o.length - 1]) : 0,
  memoria_mb: Math.round(process.memoryUsage().rss / 1048576), node: process.version }; };

function urlSegura(v) { // devuelve la URL normalizada o null (solo http/https, sin credenciales)
  try { const u = new URL(String(v)); if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null; return u; } catch (e) { return null; }
}
function destinoPermitido(u) { // evita usar la comprobación como puente hacia metadatos/red interna del servidor en producción
  const h = u.hostname.toLowerCase();
  if (/^169\.254\./.test(h) || h === 'metadata.google.internal' || h === '0.0.0.0') return false;
  const local = h === 'localhost' || h === '::1' || h === '[::1]' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  if (local && process.env.NODE_ENV === 'production' && process.env.CLOUD_PERMITIR_LOCAL !== '1') return false;
  return true;
}
async function comprobar(url, ms = 5000) { // petición HTTP real con tiempo máximo
  const u = urlSegura(url); if (!u) return { ok: false, http: null, ms: 0, detalle: 'URL no válida (solo http/https, sin credenciales).' };
  if (!destinoPermitido(u)) return { ok: false, http: null, ms: 0, detalle: 'Destino no permitido desde el servidor.' };
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms), t = Date.now();
  try { const r = await fetch(u, { signal: ac.signal, redirect: 'follow', headers: { 'User-Agent': 'AguaClaraRD-verificacion/1.0' } }); await r.arrayBuffer().catch(() => {});
    const dt = Date.now() - t; return { ok: r.status >= 200 && r.status < 400, http: r.status, ms: dt, detalle: `HTTP ${r.status} en ${dt} ms` };
  } catch (e) { return { ok: false, http: null, ms: Date.now() - t, detalle: e.name === 'AbortError' ? `Sin respuesta en ${ms / 1000} s` : 'No se pudo conectar: ' + limpiar(e.cause && e.cause.code ? e.cause.code : e.message, 120) };
  } finally { clearTimeout(tm); }
}

module.exports = function registrar(app, c) {
  const { db, need, auth, bad, txt, now } = c;
  const cr = require('./cripto')(db), json = (o) => (o ? JSON.stringify(o) : null);
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const siguiente = (tabla, pref) => pref + String(db.prepare(`SELECT COALESCE(MAX(id),0)+1 n FROM ${tabla}`).get().n).padStart(4, '0');
  const cod = (v) => txt(v, 20).toUpperCase();
  const iso = (t) => (t ? new Date(t).toISOString() : null);
  const puede = (req, m, a) => !!(req.u && req.u.perms && req.u.perms[m] && req.u.perms[m][a]);
  function bit(req, entidad, ref, accion, resultado, antes, despues, detalle) {
    db.prepare('INSERT INTO bitacora(fecha,actor_id,actor,entidad,entidad_id,operacion,accion,resultado,antes,despues,detalle) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(now(), req.u ? req.u.id : null, req.u ? req.u.correo : 'sistema', entidad, String(ref), String(ref), accion, resultado || 'Exitoso', json(antes), json(despues), limpiar(detalle || '', 400));
  }
  const rechazar = (req, res, entidad, ref, accion, msg, code = 400) => { bit(req, entidad, ref, accion, 'Rechazado', null, null, msg); return res.status(code).json({ error: msg }); };
  const usuario = (id) => db.prepare("SELECT id, nombre, correo FROM usuarios WHERE id=? AND estado='Activo'").get(+id || 0);
  const nombreU = (id) => { const u = id && db.prepare('SELECT nombre FROM usuarios WHERE id=?').get(id); return u ? u.nombre : ''; };
  const listaIds = (v) => [...new Set(String(v || '').split(',').map((x) => +x).filter((x) => x > 0))];
  const idsOk = (arr) => arr.every((i) => usuario(i));
  const env = (id) => db.prepare('SELECT a.*, p.codigo prov_codigo, p.estado prov_estado, p.ambiente prov_ambiente, p.proveedor prov_nombre, p.servicio prov_servicio FROM cl_ambientes a LEFT JOIN cl_proveedores p ON p.id=a.proveedor_id WHERE a.id=?').get(+id || 0);
  const appCod = (codigo) => db.prepare('SELECT * FROM cl_apps WHERE codigo=?').get(cod(codigo));
  const ENV = (a) => ({ id: a.id, tipo: a.tipo, url: a.url, ruta_salud: a.ruta_salud, estado: a.estado, version_actual: a.version_actual, ultima_publicacion: iso(a.ultima_publicacion),
    proveedor: a.proveedor_id ? { id: a.proveedor_id, codigo: a.prov_codigo, nombre: `${a.prov_nombre} · ${a.prov_servicio}`, estado: a.prov_estado } : null,
    requiere_aprobacion: !!a.requiere_aprobacion, aprobaciones_min: a.aprobaciones_min, aprobadores: listaIds(a.aprobadores), ejecutores: listaIds(a.ejecutores), requiere_pipeline: !!a.requiere_pipeline,
    umbral_latencia_ms: a.umbral_latencia_ms, umbral_fallos: a.umbral_fallos, presupuesto_mensual: a.presupuesto_mensual, moneda: a.moneda, ejemplo: !!a.ejemplo });
  const APP = (a) => ({ codigo: a.codigo, nombre: a.nombre, repositorio: a.repositorio, tecnologia: a.tecnologia, responsable: a.responsable_id ? { id: a.responsable_id, nombre: nombreU(a.responsable_id) } : null,
    estado: a.estado, descripcion: a.descripcion, ejemplo: !!a.ejemplo, ambientes: db.prepare('SELECT a.*, p.codigo prov_codigo, p.estado prov_estado, p.proveedor prov_nombre, p.servicio prov_servicio FROM cl_ambientes a LEFT JOIN cl_proveedores p ON p.id=a.proveedor_id WHERE a.app_id=? ORDER BY CASE a.tipo WHEN \'Desarrollo\' THEN 0 WHEN \'Pruebas\' THEN 1 ELSE 2 END').all(a.id).map(ENV) });
  const fechaDia = (v) => { v = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };

  /* ================= HU-5.2 Proveedores ================= */
  const PRV = (p) => ({ id: p.id, codigo: p.codigo, proveedor: p.proveedor, servicio: p.servicio, region: p.region, ambiente: p.ambiente, responsable: p.responsable_id ? { id: p.responsable_id, nombre: nombreU(p.responsable_id) } : null,
    credencial_ref: p.credencial_ref, estado: p.estado, notas: p.notas, ejemplo: !!p.ejemplo, actualizado: iso(p.actualizado) });
  function validarProv(b, parcial) {
    const e = [], o = {};
    for (const [k, n] of [['proveedor', 'proveedor'], ['servicio', 'servicio'], ['region', 'región']]) { if (b[k] !== undefined || !parcial) { o[k] = txt(b[k], 80); if (!o[k]) e.push(`Indica el ${n}.`); } }
    if (b.ambiente !== undefined || !parcial) { if (!AMBIENTES.includes(b.ambiente)) e.push('El ambiente debe ser Desarrollo, Pruebas o Producción.'); else o.ambiente = b.ambiente; }
    if (b.responsable_id !== undefined || !parcial) { if (!usuario(b.responsable_id)) e.push('Selecciona un responsable activo.'); else o.responsable_id = +b.responsable_id; }
    if (b.credencial_ref !== undefined) { o.credencial_ref = txt(b.credencial_ref, 160); if (pareceSecreto(o.credencial_ref)) e.push('Parece una clave real. Guarda solo una REFERENCIA (por ejemplo, el nombre de la variable o del gestor de secretos), nunca el valor.'); }
    if (b.notas !== undefined) o.notas = txt(b.notas, 400);
    return { e, o };
  }
  app.get('/api/cloud/proveedores', need('cloud_prov', 'r'), (req, res) => res.json({ items: db.prepare('SELECT * FROM cl_proveedores ORDER BY codigo').all().map(PRV) }));
  app.post('/api/cloud/proveedores', need('cloud_prov', 'c'), (req, res) => {
    const { e, o } = validarProv(req.body || {}, false); if (e.length) return rechazar(req, res, 'cloud_proveedor', 'nuevo', 'Crear proveedor', e.join(' '));
    if (db.prepare('SELECT 1 FROM cl_proveedores WHERE proveedor=? COLLATE NOCASE AND servicio=? COLLATE NOCASE AND region=? COLLATE NOCASE AND ambiente=?').get(o.proveedor, o.servicio, o.region, o.ambiente)) return rechazar(req, res, 'cloud_proveedor', 'nuevo', 'Crear proveedor', 'Ya existe ese servicio del proveedor en esa región y ambiente.', 409);
    const t = now(), codigo = siguiente('cl_proveedores', 'PRV-');
    db.prepare('INSERT INTO cl_proveedores(codigo,proveedor,servicio,region,ambiente,responsable_id,credencial_ref,estado,notas,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(codigo, o.proveedor, o.servicio, o.region, o.ambiente, o.responsable_id, o.credencial_ref || '', 'Borrador', o.notas || '', t, t);
    bit(req, 'cloud_proveedor', codigo, 'Crear proveedor', 'Exitoso', null, { proveedor: o.proveedor, servicio: o.servicio, region: o.region, ambiente: o.ambiente }); res.json({ ok: true, codigo });
  });
  app.put('/api/cloud/proveedores/:codigo', need('cloud_prov', 'u'), (req, res) => {
    const p = db.prepare('SELECT * FROM cl_proveedores WHERE codigo=?').get(cod(req.params.codigo)); if (!p) return bad(res, 'Proveedor no encontrado.', 404);
    const b = req.body || {}, { e, o } = validarProv(b, true); if (e.length) return rechazar(req, res, 'cloud_proveedor', p.codigo, 'Modificar proveedor', e.join(' '));
    let estado = p.estado;
    if (b.estado !== undefined) {
      if (!['Borrador', 'Habilitado', 'Deshabilitado'].includes(b.estado)) return rechazar(req, res, 'cloud_proveedor', p.codigo, 'Cambiar estado', 'Estado no válido.');
      if (b.estado === 'Habilitado') { // configuración mínima antes de habilitar despliegues
        const m = { ...p, ...o }, f = [];
        if (!m.credencial_ref) f.push('la referencia de credenciales'); if (!usuario(m.responsable_id)) f.push('un responsable activo');
        if (f.length) return rechazar(req, res, 'cloud_proveedor', p.codigo, 'Habilitar proveedor', `Falta ${f.join(' y ')} para habilitar el proveedor.`, 409);
      }
      estado = b.estado;
    }
    const n = { ...p, ...o, estado };
    db.prepare('UPDATE cl_proveedores SET proveedor=?,servicio=?,region=?,ambiente=?,responsable_id=?,credencial_ref=?,estado=?,notas=?,actualizado=? WHERE id=?').run(n.proveedor, n.servicio, n.region, n.ambiente, n.responsable_id, n.credencial_ref, n.estado, n.notas, now(), p.id);
    bit(req, 'cloud_proveedor', p.codigo, estado !== p.estado ? `Estado: ${estado}` : 'Modificar proveedor', 'Exitoso', { estado: p.estado, region: p.region, ambiente: p.ambiente }, { estado: n.estado, region: n.region, ambiente: n.ambiente }); res.json({ ok: true });
  });

  /* ================= HU-5.1 Aplicaciones y ambientes ================= */
  app.get('/api/cloud/apps', need('cloud_apps', 'r'), (req, res) => {
    const q = `%${txt(req.query.q, 60)}%`; res.json({ items: db.prepare('SELECT * FROM cl_apps WHERE (nombre LIKE ? OR repositorio LIKE ? OR tecnologia LIKE ?) ORDER BY codigo').all(q, q, q).map(APP) });
  });
  app.get('/api/cloud/apps/:codigo', need('cloud_apps', 'r'), (req, res) => { const a = appCod(req.params.codigo); return a ? res.json(APP(a)) : bad(res, 'Aplicación no encontrada.', 404); });
  function validarApp(b, parcial) {
    const e = [], o = {};
    if (b.nombre !== undefined || !parcial) { o.nombre = txt(b.nombre, 80); if (o.nombre.length < 3) e.push('Indica el nombre de la aplicación (mínimo 3 caracteres).'); }
    if (b.repositorio !== undefined || !parcial) { o.repositorio = txt(b.repositorio, 200); const u = urlSegura(o.repositorio); if (!u) e.push('El repositorio debe ser una URL http(s) sin credenciales.'); }
    if (b.tecnologia !== undefined || !parcial) { o.tecnologia = txt(b.tecnologia, 100); if (!o.tecnologia) e.push('Indica la tecnología.'); }
    if (b.responsable_id !== undefined || !parcial) { if (!usuario(b.responsable_id)) e.push('Selecciona un responsable activo.'); else o.responsable_id = +b.responsable_id; }
    if (b.descripcion !== undefined) o.descripcion = txt(b.descripcion, 300);
    if (b.estado !== undefined) { if (!['Activa', 'En mantenimiento', 'Retirada'].includes(b.estado)) e.push('Estado no válido.'); else o.estado = b.estado; }
    return { e, o };
  }
  app.post('/api/cloud/apps', need('cloud_apps', 'c'), (req, res) => {
    const { e, o } = validarApp(req.body || {}, false); if (e.length) return rechazar(req, res, 'cloud_app', 'nueva', 'Registrar aplicación', e.join(' '));
    if (db.prepare('SELECT 1 FROM cl_apps WHERE nombre=?').get(o.nombre)) return rechazar(req, res, 'cloud_app', 'nueva', 'Registrar aplicación', 'Ya existe una aplicación con ese nombre.', 409);
    const t = now(), codigo = siguiente('cl_apps', 'APP-');
    db.transaction(() => {
      const id = db.prepare('INSERT INTO cl_apps(codigo,nombre,repositorio,tecnologia,responsable_id,descripcion,creado,actualizado) VALUES(?,?,?,?,?,?,?,?)').run(codigo, o.nombre, o.repositorio, o.tecnologia, o.responsable_id, o.descripcion || '', t, t).lastInsertRowid;
      AMBIENTES.forEach((tp) => db.prepare('INSERT INTO cl_ambientes(app_id,tipo,requiere_aprobacion,requiere_pipeline,creado,actualizado) VALUES(?,?,?,?,?,?)').run(id, tp, tp === 'Producción' ? 1 : 0, tp === 'Desarrollo' ? 0 : 1, t, t));
    })();
    bit(req, 'cloud_app', codigo, 'Registrar aplicación', 'Exitoso', null, { nombre: o.nombre, repositorio: o.repositorio, tecnologia: o.tecnologia }); res.json({ ok: true, codigo });
  });
  app.put('/api/cloud/apps/:codigo', need('cloud_apps', 'u'), (req, res) => {
    const a = appCod(req.params.codigo); if (!a) return bad(res, 'Aplicación no encontrada.', 404);
    const { e, o } = validarApp(req.body || {}, true); if (e.length) return rechazar(req, res, 'cloud_app', a.codigo, 'Modificar aplicación', e.join(' '));
    if (o.nombre && db.prepare('SELECT 1 FROM cl_apps WHERE nombre=? AND id<>?').get(o.nombre, a.id)) return rechazar(req, res, 'cloud_app', a.codigo, 'Modificar aplicación', 'Ya existe una aplicación con ese nombre.', 409);
    const n = { ...a, ...o }; db.prepare('UPDATE cl_apps SET nombre=?,repositorio=?,tecnologia=?,responsable_id=?,descripcion=?,estado=?,actualizado=? WHERE id=?').run(n.nombre, n.repositorio, n.tecnologia, n.responsable_id, n.descripcion, n.estado, now(), a.id);
    bit(req, 'cloud_app', a.codigo, 'Modificar aplicación', 'Exitoso', { nombre: a.nombre, estado: a.estado, tecnologia: a.tecnologia }, { nombre: n.nombre, estado: n.estado, tecnologia: n.tecnologia }); res.json({ ok: true });
  });
  app.put('/api/cloud/ambientes/:id', need('cloud_apps', 'u'), (req, res) => {
    const a = env(req.params.id); if (!a) return bad(res, 'Ambiente no encontrado.', 404); const b = req.body || {}, e = [], o = {};
    if (b.url !== undefined) { o.url = txt(b.url, 200); if (o.url && !urlSegura(o.url)) e.push('La URL debe ser http(s) y sin credenciales.'); }
    if (b.ruta_salud !== undefined) { o.ruta_salud = txt(b.ruta_salud, 100); if (!/^\/[\w\-./]*$/.test(o.ruta_salud)) e.push('La ruta de salud debe empezar con «/» (por ejemplo /health).'); }
    if (b.proveedor_id !== undefined) { if (b.proveedor_id === null || b.proveedor_id === '') o.proveedor_id = null; else { const p = db.prepare('SELECT * FROM cl_proveedores WHERE id=?').get(+b.proveedor_id); if (!p) e.push('Proveedor no encontrado.'); else if (p.ambiente !== a.tipo) e.push(`El proveedor seleccionado es del ambiente ${p.ambiente}, no de ${a.tipo}.`); else o.proveedor_id = p.id; } }
    for (const k of ['requiere_aprobacion', 'requiere_pipeline']) if (b[k] !== undefined) o[k] = b[k] ? 1 : 0;
    if (b.aprobaciones_min !== undefined) { o.aprobaciones_min = +b.aprobaciones_min; if (!Number.isInteger(o.aprobaciones_min) || o.aprobaciones_min < 1 || o.aprobaciones_min > 5) e.push('Las aprobaciones requeridas deben ser entre 1 y 5.'); }
    for (const k of ['aprobadores', 'ejecutores']) if (b[k] !== undefined) { const ids = Array.isArray(b[k]) ? b[k].map(Number).filter((x) => x > 0) : listaIds(b[k]); if (!idsOk(ids)) e.push(`${k === 'aprobadores' ? 'Los aprobadores' : 'Los ejecutores'} deben ser usuarios activos.`); else o[k] = ids.join(','); }
    if (b.umbral_latencia_ms !== undefined) { o.umbral_latencia_ms = +b.umbral_latencia_ms; if (!Number.isInteger(o.umbral_latencia_ms) || o.umbral_latencia_ms < 50 || o.umbral_latencia_ms > 60000) e.push('El umbral de latencia debe estar entre 50 y 60000 ms.'); }
    if (b.umbral_fallos !== undefined) { o.umbral_fallos = +b.umbral_fallos; if (!Number.isInteger(o.umbral_fallos) || o.umbral_fallos < 1 || o.umbral_fallos > 10) e.push('Los fallos consecutivos para alertar deben ser entre 1 y 10.'); }
    if (b.presupuesto_mensual !== undefined) { if (b.presupuesto_mensual === '' || b.presupuesto_mensual === null) o.presupuesto_mensual = null; else { o.presupuesto_mensual = +b.presupuesto_mensual; if (!(o.presupuesto_mensual >= 0)) e.push('El presupuesto debe ser un número mayor o igual a 0.'); } }
    if (b.moneda !== undefined) { o.moneda = txt(b.moneda, 10).toUpperCase(); if (!/^[A-Z]{3}$/.test(o.moneda)) e.push('La moneda debe ser un código de 3 letras (USD, DOP…).'); }
    if (e.length) return rechazar(req, res, 'cloud_ambiente', `${a.id}`, 'Modificar ambiente', e.join(' '));
    const n = { ...a, ...o };
    db.prepare('UPDATE cl_ambientes SET proveedor_id=?,url=?,ruta_salud=?,requiere_aprobacion=?,aprobaciones_min=?,aprobadores=?,ejecutores=?,requiere_pipeline=?,umbral_latencia_ms=?,umbral_fallos=?,presupuesto_mensual=?,moneda=?,actualizado=? WHERE id=?')
      .run(n.proveedor_id, n.url, n.ruta_salud, n.requiere_aprobacion, n.aprobaciones_min, n.aprobadores, n.ejecutores, n.requiere_pipeline, n.umbral_latencia_ms, n.umbral_fallos, n.presupuesto_mensual, n.moneda, now(), a.id);
    const campos = Object.keys(o).filter((k) => String(a[k]) !== String(o[k]));
    bit(req, 'cloud_ambiente', `${a.id}`, `Modificar ambiente ${a.tipo}`, 'Exitoso', Object.fromEntries(campos.map((k) => [k, a[k]])), Object.fromEntries(campos.map((k) => [k, o[k]]))); res.json({ ok: true });
  });

  /* ================= HU-5.4 Variables y secretos ================= */
  const CFG = (r) => ({ id: r.id, clave: r.clave, secreto: !!r.secreto, valor: r.secreto ? null : r.valor, valor_oculto: !!r.secreto, version: r.version, rotado: iso(r.rotado), actualizado: iso(r.actualizado), huella: r.secreto ? r.huella.slice(0, 8) : '' , ejemplo: !!r.ejemplo });
  app.get('/api/cloud/ambientes/:id/config', need('cloud_cfg', 'r'), (req, res) => {
    const a = env(req.params.id); if (!a) return bad(res, 'Ambiente no encontrado.', 404);
    res.json({ ambiente: { id: a.id, tipo: a.tipo }, items: db.prepare('SELECT * FROM cl_config WHERE ambiente_id=? ORDER BY clave').all(a.id).map(CFG) });
  });
  app.get('/api/cloud/apps/:codigo/config', need('cloud_cfg', 'r'), (req, res) => { // matriz de separación por ambiente: solo claves y estado, nunca valores secretos
    const a = appCod(req.params.codigo); if (!a) return bad(res, 'Aplicación no encontrada.', 404);
    const ambs = db.prepare('SELECT id,tipo FROM cl_ambientes WHERE app_id=?').all(a.id), filas = {};
    db.prepare('SELECT c.*, e.tipo FROM cl_config c JOIN cl_ambientes e ON e.id=c.ambiente_id WHERE e.app_id=? ORDER BY c.clave').all(a.id).forEach((r) => { (filas[r.clave] = filas[r.clave] || { clave: r.clave, secreto: !!r.secreto, ambientes: {} }).ambientes[r.tipo] = r.secreto ? '••••••' : r.valor; });
    res.json({ ambientes: ambs.map((x) => x.tipo), items: Object.values(filas) });
  });
  app.put('/api/cloud/ambientes/:id/config', need('cloud_cfg', 'c'), (req, res) => {
    const a = env(req.params.id); if (!a) return bad(res, 'Ambiente no encontrado.', 404); const b = req.body || {}, clave = txt(b.clave, 64), secreto = b.secreto ? 1 : 0, valor = String(b.valor == null ? '' : b.valor).slice(0, 2000);
    const ref = `${a.id}:${clave}`;
    if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(clave)) return rechazar(req, res, 'cloud_config', ref, 'Guardar variable', 'La clave debe estar en MAYÚSCULAS, con letras, números o guion bajo (ej. DATABASE_URL).');
    if (!valor.trim()) return rechazar(req, res, 'cloud_config', ref, 'Guardar variable', 'Indica un valor.');
    if (!secreto && (SECRETO_RE.test(clave) || pareceSecreto(valor))) return rechazar(req, res, 'cloud_config', ref, 'Guardar variable', 'Esta variable parece contener un secreto. Márcala como «Secreto» para guardarla cifrada.');
    const ex = db.prepare('SELECT * FROM cl_config WHERE ambiente_id=? AND clave=?').get(a.id, clave), t = now();
    if (ex && ex.secreto && !secreto) return rechazar(req, res, 'cloud_config', ref, 'Guardar variable', 'Un secreto no puede pasar a variable visible. Elimínalo y créalo de nuevo si es necesario.', 409);
    const v = secreto ? { valor: null, valor_cifrado: cr.cifrar(valor), huella: cr.huella(valor) } : { valor, valor_cifrado: null, huella: '' };
    if (ex) { if (ex.secreto && cr.huella(valor) === ex.huella) return rechazar(req, res, 'cloud_config', ref, 'Guardar variable', 'El valor es igual al actual.', 409);
      db.prepare('UPDATE cl_config SET secreto=?,valor=?,valor_cifrado=?,huella=?,version=version+1,actualizado=? WHERE id=?').run(secreto, v.valor, v.valor_cifrado, v.huella, t, ex.id); }
    else db.prepare('INSERT INTO cl_config(ambiente_id,clave,secreto,valor,valor_cifrado,huella,creado,actualizado) VALUES(?,?,?,?,?,?,?,?)').run(a.id, clave, secreto, v.valor, v.valor_cifrado, v.huella, t, t);
    // La bitácora guarda solo metadatos (clave, tipo, versión); jamás el valor de un secreto.
    bit(req, 'cloud_config', ref, ex ? 'Modificar variable' : 'Crear variable', 'Exitoso', ex ? { secreto: !!ex.secreto, version: ex.version } : null, { clave, ambiente: a.tipo, secreto: !!secreto, version: ex ? ex.version + 1 : 1 }, secreto ? 'Valor secreto no registrado' : '');
    res.json({ ok: true });
  });
  app.post('/api/cloud/ambientes/:id/config/:clave/rotar', need('cloud_cfg', 'u'), (req, res) => {
    const a = env(req.params.id); if (!a) return bad(res, 'Ambiente no encontrado.', 404); const clave = txt(req.params.clave, 64).toUpperCase(), ref = `${a.id}:${clave}`;
    const r = db.prepare('SELECT * FROM cl_config WHERE ambiente_id=? AND clave=?').get(a.id, clave); if (!r) return bad(res, 'Variable no encontrada.', 404);
    if (!r.secreto) return rechazar(req, res, 'cloud_config', ref, 'Rotar secreto', 'Solo se rotan secretos.', 409);
    const valor = String((req.body || {}).valor || ''); if (valor.length < 8) return rechazar(req, res, 'cloud_config', ref, 'Rotar secreto', 'El nuevo valor debe tener al menos 8 caracteres.');
    if (cr.huella(valor) === r.huella) return rechazar(req, res, 'cloud_config', ref, 'Rotar secreto', 'El nuevo valor es igual al actual: una rotación debe cambiarlo.', 409);
    const t = now(); db.prepare('UPDATE cl_config SET valor_cifrado=?,huella=?,version=version+1,rotado=?,actualizado=? WHERE id=?').run(cr.cifrar(valor), cr.huella(valor), t, t, r.id);
    bit(req, 'cloud_config', ref, 'Rotar secreto', 'Exitoso', { version: r.version, rotado: iso(r.rotado) }, { version: r.version + 1, rotado: iso(t) }, 'Valor secreto no registrado'); res.json({ ok: true, version: r.version + 1 });
  });
  app.delete('/api/cloud/ambientes/:id/config/:clave', need('cloud_cfg', 'd'), (req, res) => {
    const a = env(req.params.id); if (!a) return bad(res, 'Ambiente no encontrado.', 404); const clave = txt(req.params.clave, 64).toUpperCase();
    const r = db.prepare('SELECT * FROM cl_config WHERE ambiente_id=? AND clave=?').get(a.id, clave); if (!r) return bad(res, 'Variable no encontrada.', 404);
    db.prepare('DELETE FROM cl_config WHERE id=?').run(r.id); bit(req, 'cloud_config', `${a.id}:${clave}`, 'Eliminar variable', 'Exitoso', { secreto: !!r.secreto, version: r.version }, null, `Ambiente ${a.tipo}`); res.json({ ok: true });
  });

  /* ================= HU-5.3 Pipelines CI/CD ================= */
  const PIPE = (p) => ({ id: p.id, nombre: p.nombre, app: db.prepare('SELECT codigo, nombre FROM cl_apps WHERE id=?').get(p.app_id), etapas: JSON.parse(p.etapas), ejemplo: !!p.ejemplo });
  function validarEtapas(et) {
    if (!Array.isArray(et) || et.length < 3 || et.length > 12) return 'Define entre 3 y 12 etapas.';
    const nombres = new Set(); for (const x of et) { const n = txt(x && x.nombre, 80); if (!n) return 'Cada etapa necesita un nombre.'; if (nombres.has(n.toLowerCase())) return `La etapa «${n}» está repetida.`; nombres.add(n.toLowerCase()); if (!['compilacion', 'analisis', 'pruebas', 'despliegue'].includes(x.tipo)) return `La etapa «${n}» debe ser de tipo compilación, análisis, pruebas o despliegue.`; }
    for (const t of ['compilacion', 'analisis', 'pruebas']) if (!et.some((x) => x.tipo === t)) return 'El pipeline debe incluir etapas de compilación, análisis y pruebas.';
    if (!et.some((x) => x.tipo === 'pruebas' && x.obligatoria)) return 'La etapa de pruebas debe ser obligatoria.';
    return null;
  }
  const normEtapas = (et) => et.map((x) => ({ nombre: txt(x.nombre, 80), tipo: x.tipo, obligatoria: x.obligatoria ? 1 : 0 }));
  app.get('/api/cloud/pipelines', need('cloud_pipe', 'r'), (req, res) => res.json({ items: db.prepare('SELECT * FROM cl_pipelines ORDER BY id').all().map(PIPE) }));
  app.post('/api/cloud/pipelines', need('cloud_pipe', 'u'), (req, res) => {
    const b = req.body || {}, a = appCod(b.app); if (!a) return rechazar(req, res, 'cloud_pipeline', 'nuevo', 'Definir pipeline', 'Selecciona una aplicación.', 404);
    const nombre = txt(b.nombre, 80); if (!nombre) return rechazar(req, res, 'cloud_pipeline', 'nuevo', 'Definir pipeline', 'Indica el nombre del pipeline.');
    const er = validarEtapas(b.etapas); if (er) return rechazar(req, res, 'cloud_pipeline', 'nuevo', 'Definir pipeline', er);
    if (db.prepare('SELECT 1 FROM cl_pipelines WHERE app_id=? AND nombre=?').get(a.id, nombre)) return rechazar(req, res, 'cloud_pipeline', 'nuevo', 'Definir pipeline', 'Esa aplicación ya tiene un pipeline con ese nombre.', 409);
    const t = now(), id = db.prepare('INSERT INTO cl_pipelines(app_id,nombre,etapas,creado,actualizado) VALUES(?,?,?,?,?)').run(a.id, nombre, JSON.stringify(normEtapas(b.etapas)), t, t).lastInsertRowid;
    bit(req, 'cloud_pipeline', id, 'Definir pipeline', 'Exitoso', null, { app: a.codigo, nombre, etapas: b.etapas.length }); res.json({ ok: true, id });
  });
  // Registro de una ejecución: se detiene en la primera etapa obligatoria fallida y las siguientes quedan «Omitida».
  function registrarEjecucion(req, res, p, b, origen, ejecutor) {
    const version = txt(b.version, 40), commit = txt(b.commit, 64), ref = `${p.id}:${version}`;
    if (!/^[\w.\-+]{1,40}$/.test(version)) return rechazar(req, res, 'cloud_ejecucion', ref, 'Registrar ejecución', 'Indica la versión (por ejemplo 2.1.0).');
    if (commit && !/^[0-9a-f]{7,64}$/i.test(commit)) return rechazar(req, res, 'cloud_ejecucion', ref, 'Registrar ejecución', 'El commit debe ser un hash hexadecimal (7 a 64 caracteres).');
    const res_ = Array.isArray(b.resultados) ? b.resultados : []; const etapas = [], def = JSON.parse(p.etapas); let corte = false, ms = 0, log = [];
    for (const d of def) {
      if (corte) { etapas.push({ nombre: d.nombre, tipo: d.tipo, obligatoria: d.obligatoria, estado: 'Omitida', ms: 0 }); continue; }
      const r = res_.find((x) => txt(x && x.nombre, 80).toLowerCase() === d.nombre.toLowerCase());
      if (!r) return rechazar(req, res, 'cloud_ejecucion', ref, 'Registrar ejecución', `Falta el resultado de la etapa «${d.nombre}».`);
      if (!['Exitosa', 'Fallida'].includes(r.resultado)) return rechazar(req, res, 'cloud_ejecucion', ref, 'Registrar ejecución', `El resultado de «${d.nombre}» debe ser Exitosa o Fallida.`);
      const m = Math.max(0, Math.min(36e5, parseInt(r.ms, 10) || 0)); ms += m; etapas.push({ nombre: d.nombre, tipo: d.tipo, obligatoria: d.obligatoria, estado: r.resultado, ms: m });
      if (r.log) log.push(`[${d.nombre}] ${limpiar(r.log, 1200)}`);
      if (r.resultado === 'Fallida' && d.obligatoria) corte = true;
    }
    const estado = etapas.some((e) => e.estado === 'Fallida' && e.obligatoria) ? 'Fallida' : 'Exitosa', t = now(), codigo = siguiente('cl_ejecuciones', 'EJE-');
    db.prepare('INSERT INTO cl_ejecuciones(codigo,pipeline_id,app_id,version,commit_id,estado,etapas,duracion_ms,log,origen,ejecutor,fecha) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(codigo, p.id, p.app_id, version, commit, estado, JSON.stringify(etapas), ms, limpiar(log.join('\n'), 6000), origen, ejecutor, t);
    bit(req, 'cloud_ejecucion', codigo, 'Registrar ejecución', estado === 'Exitosa' ? 'Exitoso' : 'Fallido', null, { version, commit, estado, duracion_ms: ms }, `Origen ${origen}`);
    return res.json({ ok: true, codigo, estado, etapas });
  }
  app.post('/api/cloud/pipelines/:id/ejecuciones', need('cloud_pipe', 'c'), (req, res) => {
    const p = db.prepare('SELECT * FROM cl_pipelines WHERE id=?').get(+req.params.id); if (!p) return bad(res, 'Pipeline no encontrado.', 404);
    registrarEjecucion(req, res, p, req.body || {}, 'Manual', req.u.correo);
  });
  // Entrada para el CI real (GitHub Actions): token compartido en CLOUD_CI_TOKEN, comparado en tiempo constante. Sin token configurado, queda deshabilitada.
  app.post('/api/cloud/ci/ejecuciones', (req, res) => {
    const tk = process.env.CLOUD_CI_TOKEN || '', recibido = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const ok = tk.length >= 16 && recibido.length === tk.length && crypto.timingSafeEqual(Buffer.from(recibido), Buffer.from(tk));
    if (!tk) return res.status(404).json({ error: 'Ruta no encontrada.' });
    if (!ok) return res.status(401).json({ error: 'Token de CI no válido.' });
    const b = req.body || {}, a = appCod(b.app), p = a && db.prepare('SELECT * FROM cl_pipelines WHERE app_id=? AND nombre=?').get(a.id, txt(b.pipeline, 80));
    if (!p) return res.status(404).json({ error: 'Aplicación o pipeline no encontrado.' });
    req.u = { id: null, correo: 'ci@pipeline', perms: {} }; registrarEjecucion(req, res, p, b, 'CI', 'CI (GitHub Actions)');
  });
  app.get('/api/cloud/ejecuciones', need('cloud_pipe', 'r'), (req, res) => {
    const w = [], pr = []; if (req.query.app) { const a = appCod(req.query.app); w.push('e.app_id=?'); pr.push(a ? a.id : 0); } if (['Exitosa', 'Fallida'].includes(req.query.estado)) { w.push('e.estado=?'); pr.push(req.query.estado); }
    const rows = db.prepare(`SELECT e.*, a.codigo app_codigo, p.nombre pipeline FROM cl_ejecuciones e JOIN cl_apps a ON a.id=e.app_id JOIN cl_pipelines p ON p.id=e.pipeline_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY e.id DESC LIMIT 100`).all(...pr);
    res.json({ items: rows.map((e) => ({ codigo: e.codigo, app: e.app_codigo, pipeline: e.pipeline, version: e.version, commit: e.commit_id, estado: e.estado, duracion_ms: e.duracion_ms, etapas: JSON.parse(e.etapas), log: e.log, origen: e.origen, ejecutor: e.ejecutor, fecha: iso(e.fecha), ejemplo: !!e.ejemplo })) });
  });

  /* ================= HU-5.5 / 5.6 / 5.8 / 5.10 Despliegues ================= */
  const DEP = (d) => ({ codigo: d.codigo, tipo: d.tipo, app: { codigo: d.app_codigo, nombre: d.app_nombre }, ambiente: { id: d.ambiente_id, tipo: d.amb_tipo }, version: d.version, commit: d.commit_id, estado: d.estado,
    solicitante: nombreU(d.solicitante_id), ejecutor: nombreU(d.ejecutor_id), motivo: d.motivo, resultado: d.resultado, solicitado: iso(d.solicitado), publicado: iso(d.publicado), origen: d.origen_codigo || null, ejemplo: !!d.ejemplo });
  const SQL_DEP = 'SELECT d.*, a.codigo app_codigo, a.nombre app_nombre, e.tipo amb_tipo, o.codigo origen_codigo FROM cl_despliegues d JOIN cl_apps a ON a.id=d.app_id JOIN cl_ambientes e ON e.id=d.ambiente_id LEFT JOIN cl_despliegues o ON o.id=d.origen_id';
  const depPorCodigo = (c0) => db.prepare(`${SQL_DEP} WHERE d.codigo=?`).get(cod(c0));
  function filtrosDep(q) {
    const w = [], p = [];
    if (q.app) { const a = appCod(q.app); w.push('d.app_id=?'); p.push(a ? a.id : 0); }
    if (AMBIENTES.includes(q.ambiente)) { w.push('e.tipo=?'); p.push(q.ambiente); }
    if (['Solicitado', 'Aprobado', 'Rechazado', 'Cancelado', 'Publicado', 'Verificado', 'Fallido', 'Revertido'].includes(q.estado)) { w.push('d.estado=?'); p.push(q.estado); }
    if (['Despliegue', 'Rollback'].includes(q.tipo)) { w.push('d.tipo=?'); p.push(q.tipo); }
    const d1 = fechaDia(q.desde), d2 = fechaDia(q.hasta); if (d1) { w.push('d.solicitado>=?'); p.push(new Date(d1 + 'T00:00:00').getTime()); } if (d2) { w.push('d.solicitado<?'); p.push(new Date(d2 + 'T00:00:00').getTime() + 86400e3); }
    return { sql: w.length ? ' WHERE ' + w.join(' AND ') : '', p };
  }
  app.get('/api/cloud/despliegues', need('cloud_desp', 'r'), (req, res) => { const f = filtrosDep(req.query); res.json({ items: db.prepare(`${SQL_DEP}${f.sql} ORDER BY d.id DESC LIMIT 300`).all(...f.p).map(DEP) }); });
  const csvCel = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  app.get('/api/cloud/despliegues/exportar', need('cloud_desp', 'r'), (req, res) => {
    const f = filtrosDep(req.query), rows = db.prepare(`${SQL_DEP}${f.sql} ORDER BY d.id DESC LIMIT 5000`).all(...f.p).map(DEP), fm = req.query.formato === 'json' ? 'json' : 'csv';
    bit(req, 'cloud_reporte', 'despliegues', 'Exportar historial de despliegues', 'Exitoso', null, { filas: rows.length, formato: fm });
    if (fm === 'json') { res.setHeader('Content-Disposition', `attachment; filename="despliegues-${hoy()}.json"`); return res.json({ generado: iso(now()), filas: rows.length, items: rows }); }
    const cab = ['Código', 'Tipo', 'Aplicación', 'Ambiente', 'Versión', 'Commit', 'Estado', 'Solicitante', 'Ejecutor', 'Solicitado', 'Publicado', 'Resultado'];
    const lin = rows.map((d) => [d.codigo, d.tipo, d.app.nombre, d.ambiente.tipo, d.version, d.commit, d.estado, d.solicitante, d.ejecutor, d.solicitado, d.publicado, d.resultado].map(csvCel).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="despliegues-${hoy()}.csv"`); res.send('﻿' + [cab.join(','), ...lin].join('\r\n'));
  });
  app.get('/api/cloud/despliegues/:codigo', need('cloud_desp', 'r'), (req, res) => {
    const d = depPorCodigo(req.params.codigo); if (!d) return bad(res, 'Despliegue no encontrado.', 404);
    const ej = d.ejecucion_id && db.prepare('SELECT codigo, estado, version, duracion_ms, fecha FROM cl_ejecuciones WHERE id=?').get(d.ejecucion_id);
    res.json({ ...DEP(d), ejecucion: ej ? { ...ej, fecha: iso(ej.fecha) } : null,
      aprobaciones: db.prepare('SELECT usuario, decision, comentario, fecha FROM cl_aprobaciones WHERE despliegue_id=? ORDER BY id').all(d.id).map((a) => ({ ...a, fecha: iso(a.fecha) })),
      verificaciones: db.prepare('SELECT nombre, url, obligatoria, resultado, http, ms, detalle, fecha FROM cl_verificaciones WHERE despliegue_id=? ORDER BY id').all(d.id).map((v) => ({ ...v, obligatoria: !!v.obligatoria, fecha: iso(v.fecha) })) });
  });
  app.post('/api/cloud/despliegues', need('cloud_desp', 'c'), (req, res) => {
    const b = req.body || {}, a = env(b.ambiente_id), version = txt(b.version, 40), commit = txt(b.commit, 64), ref = `${b.ambiente_id}:${version}`;
    if (!a) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', 'Selecciona un ambiente.', 404);
    const ap = db.prepare('SELECT * FROM cl_apps WHERE id=?').get(a.app_id);
    if (!/^[\w.\-+]{1,40}$/.test(version)) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', 'Indica la versión (por ejemplo 2.1.0).');
    if (commit && !/^[0-9a-f]{7,64}$/i.test(commit)) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', 'El commit debe ser un hash hexadecimal (7 a 64 caracteres).');
    if (ap.estado === 'Retirada') return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', 'La aplicación está retirada.', 409);
    if (a.tipo !== 'Desarrollo' && (!a.proveedor_id || a.prov_estado !== 'Habilitado')) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', `El ambiente ${a.tipo} no tiene un proveedor HABILITADO. Configúralo antes de desplegar.`, 409);
    if (!a.url) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', `Configura la URL del ambiente ${a.tipo}: es necesaria para verificar la publicación.`, 409);
    let ej = null;
    if (a.requiere_pipeline) { ej = db.prepare("SELECT * FROM cl_ejecuciones WHERE app_id=? AND version=? AND estado='Exitosa' ORDER BY id DESC LIMIT 1").get(a.app_id, version);
      if (!ej) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', `Este ambiente exige un pipeline exitoso para la versión ${version}. No hay ninguno registrado.`, 409);
      if (commit && ej.commit_id && !ej.commit_id.toLowerCase().startsWith(commit.toLowerCase().slice(0, 7))) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', 'El commit no coincide con el del pipeline exitoso.', 409); }
    if (db.prepare("SELECT 1 FROM cl_despliegues WHERE ambiente_id=? AND version=? AND estado IN ('Solicitado','Aprobado')").get(a.id, version)) return rechazar(req, res, 'cloud_despliegue', ref, 'Solicitar despliegue', 'Ya hay una solicitud pendiente para esa versión en este ambiente.', 409);
    const t = now(), codigo = siguiente('cl_despliegues', 'DEP-'), estado = a.requiere_aprobacion ? 'Solicitado' : 'Aprobado';
    db.prepare('INSERT INTO cl_despliegues(codigo,app_id,ambiente_id,version,commit_id,ejecucion_id,estado,solicitante_id,motivo,solicitado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(codigo, a.app_id, a.id, version, commit || (ej && ej.commit_id) || '', ej ? ej.id : null, estado, req.u.id, txt(b.motivo, 300), t, t);
    bit(req, 'cloud_despliegue', codigo, 'Solicitar despliegue', 'Exitoso', null, { app: ap.codigo, ambiente: a.tipo, version, estado }); res.json({ ok: true, codigo, estado });
  });
  app.post('/api/cloud/despliegues/:codigo/aprobar', need('cloud_aprob', 'u'), (req, res) => {
    const d = depPorCodigo(req.params.codigo); if (!d) return bad(res, 'Despliegue no encontrado.', 404); const b = req.body || {}, dec = b.decision;
    if (!['Aprobado', 'Rechazado'].includes(dec)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Decidir aprobación', 'La decisión debe ser Aprobado o Rechazado.');
    if (d.estado !== 'Solicitado') return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Decidir aprobación', `El despliegue está en estado ${d.estado}; solo se decide sobre los solicitados.`, 409);
    const a = env(d.ambiente_id), lista = listaIds(a.aprobadores);
    if (lista.length && !lista.includes(req.u.id)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Decidir aprobación', 'No estás en la lista de aprobadores de este ambiente.', 403);
    if (d.solicitante_id === req.u.id) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Decidir aprobación', 'No puedes aprobar un despliegue que tú solicitaste (separación de funciones).', 403);
    const com = txt(b.comentario, 300); if (dec === 'Rechazado' && com.length < 5) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Decidir aprobación', 'Explica el motivo del rechazo.');
    if (db.prepare('SELECT 1 FROM cl_aprobaciones WHERE despliegue_id=? AND usuario_id=?').get(d.id, req.u.id)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Decidir aprobación', 'Ya registraste tu decisión para este despliegue.', 409);
    const t = now(); let nuevo = d.estado;
    db.transaction(() => {
      db.prepare('INSERT INTO cl_aprobaciones(despliegue_id,usuario_id,usuario,decision,comentario,fecha) VALUES(?,?,?,?,?,?)').run(d.id, req.u.id, req.u.correo, dec, com, t);
      const n = db.prepare("SELECT COUNT(*) n FROM cl_aprobaciones WHERE despliegue_id=? AND decision='Aprobado'").get(d.id).n;
      nuevo = dec === 'Rechazado' ? 'Rechazado' : n >= a.aprobaciones_min ? 'Aprobado' : 'Solicitado';
      db.prepare('UPDATE cl_despliegues SET estado=?, resultado=?, actualizado=? WHERE id=?').run(nuevo, dec === 'Rechazado' ? `Rechazado: ${com}` : d.resultado, t, d.id);
    })();
    bit(req, 'cloud_despliegue', d.codigo, `Aprobación: ${dec}`, 'Exitoso', { estado: d.estado }, { estado: nuevo }, com); res.json({ ok: true, estado: nuevo });
  });
  app.post('/api/cloud/despliegues/:codigo/cancelar', need('cloud_desp', 'r'), (req, res) => {
    const d = depPorCodigo(req.params.codigo); if (!d) return bad(res, 'Despliegue no encontrado.', 404);
    if (d.solicitante_id !== req.u.id && !puede(req, 'cloud_desp', 'u')) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Cancelar despliegue', 'Solo quien lo solicitó o un rol autorizado puede cancelarlo.', 403);
    if (!['Solicitado', 'Aprobado'].includes(d.estado)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Cancelar despliegue', `Un despliegue ${d.estado} ya no se puede cancelar: solo antes de ejecutarse.`, 409);
    const motivo = txt((req.body || {}).motivo, 300); if (motivo.length < 5) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Cancelar despliegue', 'Indica el motivo de la cancelación.');
    db.prepare("UPDATE cl_despliegues SET estado='Cancelado', resultado=?, actualizado=? WHERE id=?").run(`Cancelado: ${motivo}`, now(), d.id);
    bit(req, 'cloud_despliegue', d.codigo, 'Cancelar despliegue', 'Exitoso', { estado: d.estado }, { estado: 'Cancelado' }, motivo); res.json({ ok: true });
  });
  app.post('/api/cloud/despliegues/:codigo/publicar', need('cloud_desp', 'u'), (req, res) => {
    const d = depPorCodigo(req.params.codigo); if (!d) return bad(res, 'Despliegue no encontrado.', 404); const a = env(d.ambiente_id);
    if (d.estado !== 'Aprobado') { const falta = d.estado === 'Solicitado' ? `Faltan aprobaciones (se requieren ${a.aprobaciones_min}).` : `Estado actual: ${d.estado}.`; return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Publicar', `No se puede publicar en ${a.tipo}. ${falta}`, 409); }
    const ej = listaIds(a.ejecutores); if (ej.length && !ej.includes(req.u.id)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Publicar', 'No estás autorizado para ejecutar despliegues en este ambiente.', 403);
    const t = now();
    db.transaction(() => { db.prepare("UPDATE cl_despliegues SET estado='Publicado', ejecutor_id=?, publicado=?, actualizado=? WHERE id=?").run(req.u.id, t, t, d.id);
      db.prepare("UPDATE cl_ambientes SET version_actual=?, ultima_publicacion=?, estado='Operativo', actualizado=? WHERE id=?").run(d.version, t, t, a.id); })();
    bit(req, 'cloud_despliegue', d.codigo, 'Publicar', 'Exitoso', { version: a.version_actual }, { version: d.version, ambiente: a.tipo }, 'Publicación registrada; pendiente de verificación'); res.json({ ok: true, estado: 'Publicado' });
  });
  const alerta = (req, a, tipo, sev, msg) => { // crea una alerta salvo que ya haya una abierta del mismo tipo en el ambiente
    if (db.prepare("SELECT 1 FROM cl_alertas WHERE ambiente_id=? AND tipo=? AND estado<>'Resuelta'").get(a.id, tipo)) return null;
    const t = now(), codigo = siguiente('cl_alertas', 'ALT-'); db.prepare('INSERT INTO cl_alertas(codigo,ambiente_id,tipo,severidad,mensaje,responsable_id,fecha,actualizado) VALUES(?,?,?,?,?,?,?,?)').run(codigo, a.id, tipo, sev, limpiar(msg, 300), db.prepare('SELECT responsable_id r FROM cl_apps WHERE id=?').get(a.app_id).r, t, t);
    bit(req, 'cloud_alerta', codigo, `Alerta: ${tipo}`, 'Exitoso', null, { ambiente: a.tipo, severidad: sev }, msg); return codigo;
  };
  async function verificar(a, extra) {
    const base = urlSegura(a.url), r = [];
    const lista = [{ nombre: 'Disponibilidad (salud)', ruta: a.ruta_salud || '/', obligatoria: true }, ...(Array.isArray(extra) ? extra : []).slice(0, 8).map((x) => ({ nombre: `Endpoint ${txt(x.ruta, 100)}`, ruta: txt(x.ruta, 100), obligatoria: x.obligatoria !== false }))];
    for (const x of lista) {
      if (!/^\/[\w\-./?=&%]*$/.test(x.ruta)) { r.push({ ...x, url: a.url, ok: false, http: null, ms: 0, detalle: 'Ruta no válida.' }); continue; }
      const url = new URL(x.ruta, base).toString(), q = await comprobar(url); r.push({ ...x, url, ...q });
    } return r;
  }
  app.post('/api/cloud/despliegues/:codigo/verificar', need('cloud_desp', 'u'), async (req, res) => {
    try {
      const d = depPorCodigo(req.params.codigo); if (!d) return bad(res, 'Despliegue no encontrado.', 404); const a = env(d.ambiente_id);
      if (!['Publicado', 'Verificado', 'Fallido'].includes(d.estado)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Verificar', 'Solo se verifica un despliegue ya publicado.', 409);
      if (!urlSegura(a.url)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Verificar', 'El ambiente no tiene una URL válida.', 409);
      const r = await verificar(a, (req.body || {}).endpoints), t = now(), fallo = r.some((x) => x.obligatoria && !x.ok), lento = r.find((x) => x.ok && x.ms > a.umbral_latencia_ms);
      db.transaction(() => {
        r.forEach((x) => db.prepare('INSERT INTO cl_verificaciones(despliegue_id,ambiente_id,nombre,url,obligatoria,resultado,http,ms,detalle,fecha) VALUES(?,?,?,?,?,?,?,?,?,?)').run(d.id, a.id, x.nombre, x.url, x.obligatoria ? 1 : 0, x.ok ? 'Correcta' : 'Fallida', x.http, x.ms, limpiar(x.detalle, 200), t));
        db.prepare('UPDATE cl_despliegues SET estado=?, resultado=?, actualizado=? WHERE id=?').run(fallo ? 'Fallido' : 'Verificado', fallo ? 'Falló una verificación obligatoria' : 'Verificaciones correctas', t, d.id);
        db.prepare('UPDATE cl_ambientes SET estado=?, actualizado=? WHERE id=?').run(fallo ? 'Degradado' : 'Operativo', t, a.id);
      })();
      if (fallo) alerta(req, a, 'Despliegue fallido', 'Alta', `${d.codigo} (${d.version}) no pasó la verificación obligatoria en ${a.tipo}.`);
      else if (lento) alerta(req, a, 'Latencia alta', 'Media', `${lento.nombre}: ${lento.ms} ms supera el umbral de ${a.umbral_latencia_ms} ms.`);
      bit(req, 'cloud_despliegue', d.codigo, 'Verificar', fallo ? 'Fallido' : 'Exitoso', { estado: d.estado }, { estado: fallo ? 'Fallido' : 'Verificado', comprobaciones: r.length });
      res.json({ ok: true, estado: fallo ? 'Fallido' : 'Verificado', resultados: r.map((x) => ({ nombre: x.nombre, obligatoria: x.obligatoria, resultado: x.ok ? 'Correcta' : 'Fallida', http: x.http, ms: x.ms, detalle: x.detalle })) });
    } catch (e) { console.error('verificar:', e.message); bad(res, 'No se pudo completar la verificación.', 500); }
  });
  app.post('/api/cloud/despliegues/:codigo/rollback', need('cloud_desp', 'u'), async (req, res) => {
    try {
      const d = depPorCodigo(req.params.codigo); if (!d) return bad(res, 'Despliegue no encontrado.', 404); const a = env(d.ambiente_id), motivo = txt((req.body || {}).motivo, 300);
      if (motivo.length < 10) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Rollback', 'Explica el motivo del rollback (mínimo 10 caracteres).');
      if (d.tipo !== 'Despliegue' || !['Publicado', 'Verificado', 'Fallido'].includes(d.estado)) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Rollback', 'Solo se revierte un despliegue publicado (no un rollback ni uno pendiente).', 409);
      const est = db.prepare(`SELECT * FROM cl_despliegues WHERE ambiente_id=? AND estado='Verificado' AND id<>? AND version<>? AND publicado<? ORDER BY publicado DESC LIMIT 1`).get(a.id, d.id, d.version, d.publicado);
      if (!est) return rechazar(req, res, 'cloud_despliegue', d.codigo, 'Rollback', 'No hay una versión estable previa (verificada) en este ambiente. La recuperación debe hacerse manualmente: ver procedimiento en docs/epica-5.', 409);
      const t = now(), codigo = siguiente('cl_despliegues', 'DEP-');
      db.transaction(() => {
        db.prepare("INSERT INTO cl_despliegues(codigo,app_id,ambiente_id,tipo,version,commit_id,estado,solicitante_id,ejecutor_id,origen_id,motivo,solicitado,publicado,actualizado) VALUES(?,?,?,'Rollback',?,?,'Publicado',?,?,?,?,?,?,?)").run(codigo, d.app_id, a.id, est.version, est.commit_id, req.u.id, req.u.id, d.id, motivo, t, t, t);
        db.prepare("UPDATE cl_despliegues SET estado='Revertido', resultado=?, actualizado=? WHERE id=?").run(`Revertido a ${est.version}: ${motivo}`, t, d.id);
        db.prepare('UPDATE cl_ambientes SET version_actual=?, ultima_publicacion=?, actualizado=? WHERE id=?').run(est.version, t, t, a.id);
      })();
      bit(req, 'cloud_despliegue', d.codigo, 'Rollback', 'Exitoso', { version: d.version }, { version: est.version, rollback: codigo }, motivo);
      const r = urlSegura(a.url) ? await verificar(a, null) : [], fallo = r.length ? r.some((x) => x.obligatoria && !x.ok) : null, nuevo = db.prepare('SELECT id FROM cl_despliegues WHERE codigo=?').get(codigo);
      if (r.length) { db.transaction(() => { r.forEach((x) => db.prepare('INSERT INTO cl_verificaciones(despliegue_id,ambiente_id,nombre,url,obligatoria,resultado,http,ms,detalle,fecha) VALUES(?,?,?,?,?,?,?,?,?,?)').run(nuevo.id, a.id, x.nombre, x.url, x.obligatoria ? 1 : 0, x.ok ? 'Correcta' : 'Fallida', x.http, x.ms, limpiar(x.detalle, 200), now()));
        db.prepare('UPDATE cl_despliegues SET estado=?, resultado=?, actualizado=? WHERE id=?').run(fallo ? 'Fallido' : 'Verificado', fallo ? 'La salud no se recuperó tras el rollback' : 'Salud verificada tras el rollback', now(), nuevo.id);
        db.prepare('UPDATE cl_ambientes SET estado=?, actualizado=? WHERE id=?').run(fallo ? 'Caído' : 'Operativo', now(), a.id); })();
        if (fallo) alerta(req, a, 'Rollback sin recuperación', 'Crítica', `Tras revertir a ${est.version} la salud de ${a.tipo} sigue fallando.`); }
      res.json({ ok: true, rollback: codigo, version_restaurada: est.version, salud: fallo === null ? 'No verificada (sin URL)' : fallo ? 'Con fallos' : 'Correcta' });
    } catch (e) { console.error('rollback:', e.message); bad(res, 'No se pudo completar el rollback.', 500); }
  });

  /* ================= HU-5.7 Monitoreo y alertas ================= */
  app.post('/api/cloud/ambientes/:id/comprobar', need('cloud_mon', 'c'), async (req, res) => {
    try {
      const a = env(req.params.id); if (!a) return bad(res, 'Ambiente no encontrado.', 404);
      if (!urlSegura(a.url)) return rechazar(req, res, 'cloud_ambiente', `${a.id}`, 'Comprobar disponibilidad', 'El ambiente no tiene una URL válida configurada.', 409);
      const [x] = await verificar(a, null), t = now();
      db.prepare('INSERT INTO cl_verificaciones(despliegue_id,ambiente_id,nombre,url,obligatoria,resultado,http,ms,detalle,fecha) VALUES(NULL,?,?,?,1,?,?,?,?,?)').run(a.id, 'Comprobación periódica', x.url, x.ok ? 'Correcta' : 'Fallida', x.http, x.ms, limpiar(x.detalle, 200), t);
      const ult = db.prepare('SELECT resultado FROM cl_verificaciones WHERE ambiente_id=? AND despliegue_id IS NULL ORDER BY id DESC LIMIT ?').all(a.id, a.umbral_fallos), consecutivos = ult.length >= a.umbral_fallos && ult.every((v) => v.resultado === 'Fallida');
      let al = null;
      if (consecutivos) { al = alerta(req, a, 'Servicio no disponible', 'Crítica', `${a.tipo}: ${a.umbral_fallos} comprobación(es) fallida(s) seguida(s). ${x.detalle}`); db.prepare("UPDATE cl_ambientes SET estado='Caído', actualizado=? WHERE id=?").run(t, a.id); }
      else if (x.ok && x.ms > a.umbral_latencia_ms) al = alerta(req, a, 'Latencia alta', 'Media', `${x.ms} ms supera el umbral de ${a.umbral_latencia_ms} ms.`);
      else if (x.ok && a.estado !== 'Sin publicar') db.prepare("UPDATE cl_ambientes SET estado='Operativo', actualizado=? WHERE id=? AND estado IN ('Caído','Degradado')").run(t, a.id);
      res.json({ ok: true, resultado: x.ok ? 'Correcta' : 'Fallida', http: x.http, ms: x.ms, detalle: x.detalle, alerta: al });
    } catch (e) { console.error('comprobar:', e.message); bad(res, 'No se pudo completar la comprobación.', 500); }
  });
  app.get('/api/cloud/monitoreo', need('cloud_mon', 'r'), (req, res) => {
    const filas = db.prepare('SELECT e.*, a.codigo app_codigo, a.nombre app_nombre, a.estado app_estado FROM cl_ambientes e JOIN cl_apps a ON a.id=e.app_id ORDER BY a.codigo, e.id').all().map((e) => {
      const v = db.prepare('SELECT resultado, ms, http, detalle, fecha FROM cl_verificaciones WHERE ambiente_id=? ORDER BY id DESC LIMIT 20').all(e.id), ok = v.filter((x) => x.resultado === 'Correcta').length;
      return { ambiente_id: e.id, app: e.app_codigo, app_nombre: e.app_nombre, tipo: e.tipo, estado: e.estado, version: e.version_actual, url: e.url, umbral_latencia_ms: e.umbral_latencia_ms, umbral_fallos: e.umbral_fallos,
        ultima: v[0] ? { ...v[0], fecha: iso(v[0].fecha) } : null, comprobaciones: v.length, disponibilidad_pct: v.length ? Math.round((ok * 1000) / v.length) / 10 : null,
        alertas_abiertas: db.prepare("SELECT COUNT(*) n FROM cl_alertas WHERE ambiente_id=? AND estado<>'Resuelta'").get(e.id).n };
    });
    res.json({ items: filas, local: metricas(), actualizado: iso(now()) });
  });
  app.get('/api/cloud/alertas', need('cloud_mon', 'r'), (req, res) => {
    const w = [], p = []; if (['Abierta', 'Reconocida', 'Resuelta'].includes(req.query.estado)) { w.push('l.estado=?'); p.push(req.query.estado); }
    res.json({ items: db.prepare(`SELECT l.*, a.codigo app_codigo, e.tipo amb_tipo FROM cl_alertas l JOIN cl_ambientes e ON e.id=l.ambiente_id JOIN cl_apps a ON a.id=e.app_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY l.id DESC LIMIT 200`).all(...p)
      .map((l) => ({ codigo: l.codigo, app: l.app_codigo, ambiente: l.amb_tipo, tipo: l.tipo, severidad: l.severidad, mensaje: l.mensaje, estado: l.estado, responsable: l.responsable_id ? { id: l.responsable_id, nombre: nombreU(l.responsable_id) } : null, fecha: iso(l.fecha), actualizado: iso(l.actualizado), ejemplo: !!l.ejemplo })) });
  });
  app.put('/api/cloud/alertas/:codigo', need('cloud_mon', 'u'), (req, res) => {
    const l = db.prepare('SELECT * FROM cl_alertas WHERE codigo=?').get(cod(req.params.codigo)); if (!l) return bad(res, 'Alerta no encontrada.', 404); const b = req.body || {};
    const ESTADOS = { Abierta: ['Reconocida', 'Resuelta'], Reconocida: ['Resuelta'], Resuelta: [] };
    let estado = l.estado, resp = l.responsable_id;
    if (b.estado !== undefined && b.estado !== l.estado) { if (!ESTADOS[l.estado].includes(b.estado)) return rechazar(req, res, 'cloud_alerta', l.codigo, 'Atender alerta', `No se puede pasar de ${l.estado} a ${b.estado}.`, 409); estado = b.estado; }
    if (b.responsable_id !== undefined) { if (!usuario(b.responsable_id)) return rechazar(req, res, 'cloud_alerta', l.codigo, 'Atender alerta', 'El responsable debe ser un usuario activo.'); resp = +b.responsable_id; }
    db.prepare('UPDATE cl_alertas SET estado=?, responsable_id=?, actualizado=? WHERE id=?').run(estado, resp, now(), l.id);
    bit(req, 'cloud_alerta', l.codigo, `Alerta: ${estado}`, 'Exitoso', { estado: l.estado, responsable_id: l.responsable_id }, { estado, responsable_id: resp }); res.json({ ok: true });
  });
  app.get('/api/cloud/errores', need('cloud_mon', 'r'), (req, res) => res.json({ items: db.prepare('SELECT fecha, metodo, ruta, codigo, mensaje FROM cl_errores ORDER BY id DESC LIMIT 100').all().map((e) => ({ ...e, fecha: iso(e.fecha) })) }));

  /* ================= HU-5.9 Costos y consumo ================= */
  app.post('/api/cloud/costos', need('cloud_costos', 'c'), (req, res) => {
    const b = req.body || {}, a = env(b.ambiente_id), servicio = txt(b.servicio, 80), periodo = txt(b.periodo, 7), monto = +b.monto, moneda = txt(b.moneda || (a && a.moneda) || 'USD', 10).toUpperCase(), fuente = txt(b.fuente, 200), ref = `${b.ambiente_id}:${periodo}`;
    if (!a) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'Selecciona un ambiente.', 404);
    if (!servicio) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'Indica el servicio.');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'El periodo debe tener formato AAAA-MM.');
    if (!(monto >= 0) || monto > 1e9 || b.monto === '' || b.monto == null) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'El monto debe ser un número mayor o igual a 0.');
    if (!/^[A-Z]{3}$/.test(moneda)) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'La moneda debe ser un código de 3 letras (USD, DOP…).');
    if (fuente.length < 5) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'Indica la fuente del dato (factura, consola del proveedor o «estimación manual»): no se aceptan costos sin origen.');
    if (db.prepare('SELECT 1 FROM cl_costos WHERE ambiente_id=? AND servicio=? COLLATE NOCASE AND periodo=? AND moneda=?').get(a.id, servicio, periodo, moneda)) return rechazar(req, res, 'cloud_costo', ref, 'Registrar costo', 'Ya hay un costo de ese servicio en ese ambiente y periodo.', 409);
    const t = now(); db.prepare('INSERT INTO cl_costos(ambiente_id,servicio,periodo,monto,moneda,consumo,fuente,registrado_por,fecha) VALUES(?,?,?,?,?,?,?,?,?)').run(a.id, servicio, periodo, monto, moneda, txt(b.consumo, 120), fuente, req.u.id, t);
    let al = null; if (a.presupuesto_mensual != null && moneda === a.moneda) { const tot = db.prepare('SELECT SUM(monto) s FROM cl_costos WHERE ambiente_id=? AND periodo=? AND moneda=?').get(a.id, periodo, moneda).s;
      if (tot > a.presupuesto_mensual) al = alerta(req, a, 'Presupuesto excedido', 'Alta', `${periodo}: ${tot.toFixed(2)} ${moneda} supera el presupuesto de ${a.presupuesto_mensual} ${moneda}.`);
      else if (tot >= a.presupuesto_mensual * 0.8) al = alerta(req, a, 'Presupuesto al 80%', 'Media', `${periodo}: ${tot.toFixed(2)} ${moneda} alcanzó el 80% del presupuesto (${a.presupuesto_mensual} ${moneda}).`); }
    bit(req, 'cloud_costo', ref, 'Registrar costo', 'Exitoso', null, { servicio, periodo, monto, moneda, fuente }); res.json({ ok: true, alerta: al });
  });
  app.get('/api/cloud/costos', need('cloud_costos', 'r'), (req, res) => {
    const w = [], p = [];
    if (req.query.app) { const a = appCod(req.query.app); w.push('e.app_id=?'); p.push(a ? a.id : 0); } if (AMBIENTES.includes(req.query.ambiente)) { w.push('e.tipo=?'); p.push(req.query.ambiente); }
    if (req.query.servicio) { w.push('c.servicio LIKE ?'); p.push(`%${txt(req.query.servicio, 60)}%`); } if (/^\d{4}-\d{2}$/.test(req.query.desde || '')) { w.push('c.periodo>=?'); p.push(req.query.desde); } if (/^\d{4}-\d{2}$/.test(req.query.hasta || '')) { w.push('c.periodo<=?'); p.push(req.query.hasta); }
    const rows = db.prepare(`SELECT c.*, e.tipo amb_tipo, e.presupuesto_mensual, e.moneda mon_pres, a.codigo app_codigo FROM cl_costos c JOIN cl_ambientes e ON e.id=c.ambiente_id JOIN cl_apps a ON a.id=e.app_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY c.periodo DESC, c.id DESC LIMIT 500`).all(...p);
    const totales = {}; rows.forEach((r) => { totales[r.moneda] = Math.round(((totales[r.moneda] || 0) + r.monto) * 100) / 100; });
    res.json({ items: rows.map((r) => ({ id: r.id, app: r.app_codigo, ambiente: r.amb_tipo, servicio: r.servicio, periodo: r.periodo, monto: r.monto, moneda: r.moneda, consumo: r.consumo, fuente: r.fuente, actualizado: iso(r.fecha), ejemplo: !!r.ejemplo })), totales,
      nota: 'Los costos se registran manualmente con su fuente; el sistema no consulta la facturación del proveedor.', actualizado: rows.length ? iso(Math.max(...rows.map((r) => r.fecha))) : null });
  });

  /* ================= Resumen y estado local ================= */
  app.get('/api/cloud/resumen', need('cloud_apps', 'r'), (req, res) => {
    const n = (s, ...p) => db.prepare(s).get(...p).n;
    res.json({ apps: n("SELECT COUNT(*) n FROM cl_apps WHERE estado<>'Retirada'"), ambientes: n('SELECT COUNT(*) n FROM cl_ambientes'), operativos: n("SELECT COUNT(*) n FROM cl_ambientes WHERE estado='Operativo'"),
      proveedores_habilitados: n("SELECT COUNT(*) n FROM cl_proveedores WHERE estado='Habilitado'"), pendientes_aprobacion: n("SELECT COUNT(*) n FROM cl_despliegues WHERE estado='Solicitado'"), alertas_abiertas: n("SELECT COUNT(*) n FROM cl_alertas WHERE estado<>'Resuelta'"),
      despliegues_30d: n("SELECT COUNT(*) n FROM cl_despliegues WHERE tipo='Despliegue' AND solicitado>?", now() - 30 * 86400e3), fallidos_30d: n("SELECT COUNT(*) n FROM cl_despliegues WHERE estado IN ('Fallido','Revertido') AND solicitado>?", now() - 30 * 86400e3),
      usuarios: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all() });
  });
  void auth;
};
module.exports.middleware = middleware;
module.exports.limpiar = limpiar;
module.exports.metricas = metricas;
