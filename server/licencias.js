// Épica 4 – Licenciamiento de software (HU-4.1 a HU-4.8). Las reglas de negocio se validan aquí, en el servidor.
const exportar = require('./exportar');
const TIPOS_LIC = { 'Open Source': ['Permisiva', 'Copyleft débil', 'Copyleft fuerte', 'Dominio público'], 'Propietaria': ['Comercial', 'Gratuita con restricciones'] };
const REV_ESTADOS = ['Pendiente', 'En revisión', 'Revisado', 'Requiere atención'];
const TIPOS_SW = ['Aplicación', 'Librería', 'Componente', 'Framework', 'Herramienta'];
const MODALIDADES = ['Por usuario', 'Por equipo', 'Por dispositivo', 'Suscripción', 'Corporativa', 'Perpetua'];
const DESTINOS = ['Usuario', 'Equipo', 'Aplicación', 'Área'];
const OBLIG_TIPOS = ['Atribución', 'Redistribución', 'Modificación', 'Aviso de licencia', 'Otra'];
const EVID_TIPOS = ['Contrato', 'Aviso', 'Atribución', 'Informe', 'Documentación', 'Otro'];
const CLASIF = ['Pública', 'Interna', 'Confidencial'];
const MIMES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain' };
const D = 864e5;

module.exports = function registrar(app, c) {
  const { db, need, auth, bad, txt, now } = c;
  const cripto = require('./cripto')(db);
  const js = (o) => (o ? JSON.stringify(o) : null);
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fechaOk = (v) => { v = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v ? v : null; };
  const dias = (f, corte) => Math.round((Date.parse(f + 'T00:00:00Z') - Date.parse((corte || hoy()) + 'T00:00:00Z')) / D);
  const urlOk = (v) => { try { const u = new URL(v); return ['http:', 'https:'].includes(u.protocol); } catch (e) { return false; } };
  const cfg = (k) => (db.prepare('SELECT valor FROM config WHERE clave=?').get(k) || {}).valor;
  const ventanas = () => String(cfg('licAlertaDias') || '60,30,15,7').split(',').map(Number).filter((n) => n > 0).sort((a, b) => b - a);
  const siguiente = (tabla, pref) => pref + String(db.prepare(`SELECT COALESCE(MAX(id),0)+1 n FROM ${tabla}`).get().n).padStart(4, '0');
  const puede = (req, mod, a) => !!(req.u && req.u.perms && req.u.perms[mod] && req.u.perms[mod][a]);
  const cod = (v) => txt(v, 20).toUpperCase();
  function bit(req, entidad, ref, accion, resultado, antes, despues, detalle) {
    db.prepare('INSERT INTO bitacora(fecha,actor_id,actor,entidad,entidad_id,operacion,accion,resultado,antes,despues,detalle) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(now(), req && req.u ? req.u.id : null, req && req.u ? req.u.correo : 'sistema', entidad, String(ref), String(ref), accion, resultado || 'Exitoso', js(antes), js(despues), detalle || '');
  }
  const rechazar = (req, res, entidad, ref, accion, msg, code = 409, extra) => { bit(req, entidad, ref, accion, 'Rechazado', null, null, msg); return res.status(code).json({ error: msg, ...(extra || {}) }); };
  const notif = (uid, tipo, mensaje) => { if (uid) db.prepare('INSERT INTO notificaciones(usuario_id,tipo,mensaje,fecha) VALUES(?,?,?,?)').run(uid, tipo, mensaje, now()); };
  const quienes = (mod, a) => db.prepare("SELECT id, rol_id FROM usuarios WHERE estado='Activo'").all().filter((u) => c.permsOf(u.rol_id)[mod] && c.permsOf(u.rol_id)[mod][a]);
  const nombreUsuario = (id) => (db.prepare('SELECT nombre FROM usuarios WHERE id=?').get(id) || {}).nombre || null;

  /* ====================== HU-4.1 Catálogo de licencias ====================== */
  const LIC = (l) => ({ codigo: l.codigo, nombre: l.nombre, version: l.version, tipo: l.tipo, categoria: l.categoria, fuente: l.fuente, resumen_obligaciones: l.resumen_obligaciones,
    atribucion: l.atribucion, redistribucion: l.redistribucion, modificacion: l.modificacion, restricciones: l.restricciones, fecha_verificacion: l.fecha_verificacion,
    estado_revision: l.estado_revision, activo: !!l.activo, ejemplo: !!l.ejemplo, componentes: l.componentes === undefined ? undefined : l.componentes });
  const getLic = (codigo) => db.prepare('SELECT * FROM lic_catalogo WHERE codigo=?').get(cod(codigo));
  function validarLic(b, parcial) {
    const o = {}, e = [];
    const t = (k, n, min, msg) => { if (b[k] !== undefined || !parcial) { o[k] = txt(b[k], n); if (o[k].length < min) e.push(msg); } };
    t('nombre', 80, 2, 'El nombre de la licencia es obligatorio (mínimo 2 caracteres).');
    if (b.version !== undefined || !parcial) o.version = txt(b.version, 20);
    if (b.tipo !== undefined || !parcial) { o.tipo = txt(b.tipo, 20); if (!TIPOS_LIC[o.tipo]) e.push('El tipo debe ser Open Source o Propietaria.'); }
    if (b.categoria !== undefined || !parcial) o.categoria = txt(b.categoria, 40);
    t('fuente', 300, 5, 'La fuente verificable es obligatoria (enlace al texto de la licencia o referencia del contrato).');
    if (o.fuente && /^[a-z]+:\/\//i.test(o.fuente) && !urlOk(o.fuente)) e.push('La fuente debe ser un enlace http o https válido.');
    t('resumen_obligaciones', 1000, 10, 'El resumen de obligaciones es obligatorio (mínimo 10 caracteres).');
    ['atribucion', 'redistribucion', 'modificacion', 'restricciones'].forEach((k) => { if (b[k] !== undefined || !parcial) o[k] = txt(b[k], 600); });
    if (b.fecha_verificacion !== undefined || !parcial) { o.fecha_verificacion = fechaOk(b.fecha_verificacion); if (!o.fecha_verificacion) e.push('La fecha de verificación es obligatoria (AAAA-MM-DD).'); else if (o.fecha_verificacion > hoy()) e.push('La fecha de verificación no puede ser futura.'); }
    if (o.tipo && o.categoria !== undefined && TIPOS_LIC[o.tipo] && !TIPOS_LIC[o.tipo].includes(o.categoria)) e.push(`La categoría «${o.categoria}» no corresponde al tipo ${o.tipo}. Opciones: ${TIPOS_LIC[o.tipo].join(', ')}.`);
    if (b.estado_revision !== undefined) { o.estado_revision = txt(b.estado_revision, 20); if (!REV_ESTADOS.includes(o.estado_revision)) e.push('Estado de revisión no válido.'); }
    return { o, e };
  }
  app.get('/api/lic/catalogo', need('lic_catalogo', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(l.codigo LIKE ? OR l.nombre LIKE ? OR l.fuente LIKE ?)'); a.push(l, l, l); }
    if (TIPOS_LIC[q.tipo]) { w.push('l.tipo=?'); a.push(q.tipo); }
    if (q.categoria) { w.push('l.categoria=?'); a.push(txt(q.categoria, 40)); }
    if (REV_ESTADOS.includes(q.estado)) { w.push('l.estado_revision=?'); a.push(q.estado); }
    if (q.activo !== 'todos') { w.push('l.activo=?'); a.push(q.activo === '0' ? 0 : 1); }
    const items = db.prepare(`SELECT l.*, (SELECT COUNT(*) FROM lic_software s WHERE s.licencia_id=l.id AND s.activo=1) componentes FROM lic_catalogo l ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY l.tipo, l.nombre, l.version`).all(...a).map(LIC);
    res.json({ items, tipos: TIPOS_LIC, estados: REV_ESTADOS });
  });
  app.get('/api/lic/catalogo/:codigo', need('lic_catalogo', 'r'), (req, res) => {
    const l = getLic(req.params.codigo); if (!l) return bad(res, 'Licencia no encontrada.', 404);
    res.json({ ...LIC(l), software: db.prepare('SELECT codigo, nombre, version, tipo FROM lic_software WHERE licencia_id=? AND activo=1 ORDER BY nombre').all(l.id),
      adquiridas: db.prepare('SELECT codigo, producto, edicion FROM lic_adquiridas WHERE licencia_id=? AND activo=1').all(l.id) });
  });
  app.post('/api/lic/catalogo', need('lic_catalogo', 'c'), (req, res) => {
    const { o, e } = validarLic(req.body || {}, false);
    if (e.length) return rechazar(req, res, 'licencia', o.nombre || '(sin nombre)', 'Alta de licencia', e.join(' '), 400);
    if (db.prepare('SELECT 1 FROM lic_catalogo WHERE nombre=? AND version=?').get(o.nombre, o.version || '')) return rechazar(req, res, 'licencia', o.nombre, 'Alta de licencia', `Ya existe la licencia ${o.nombre}${o.version ? ' ' + o.version : ''} en el catálogo.`);
    const t = now(), codigo = siguiente('lic_catalogo', 'LIC-');
    db.prepare('INSERT INTO lic_catalogo(codigo,nombre,version,tipo,categoria,fuente,resumen_obligaciones,atribucion,redistribucion,modificacion,restricciones,fecha_verificacion,estado_revision,creado_por,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(codigo, o.nombre, o.version || '', o.tipo, o.categoria, o.fuente, o.resumen_obligaciones, o.atribucion || '', o.redistribucion || '', o.modificacion || '', o.restricciones || '', o.fecha_verificacion, o.estado_revision || 'Pendiente', req.u.id, t, t);
    bit(req, 'licencia', codigo, 'Licencia registrada', 'Exitoso', null, { nombre: o.nombre, version: o.version, tipo: o.tipo, categoria: o.categoria }, '');
    res.json({ ok: true, codigo });
  });
  app.put('/api/lic/catalogo/:codigo', need('lic_catalogo', 'u'), (req, res) => {
    const l = getLic(req.params.codigo); if (!l) return bad(res, 'Licencia no encontrada.', 404);
    const { o, e } = validarLic(req.body || {}, true);
    if (e.length) return rechazar(req, res, 'licencia', l.codigo, 'Modificación de licencia', e.join(' '), 400);
    if (req.body.activo !== undefined) o.activo = req.body.activo ? 1 : 0;
    if (!Object.keys(o).length) return bad(res, 'No hay cambios que guardar.');
    if (o.categoria !== undefined || o.tipo !== undefined) { const tp = o.tipo || l.tipo, ct = o.categoria !== undefined ? o.categoria : l.categoria; if (!TIPOS_LIC[tp].includes(ct)) return rechazar(req, res, 'licencia', l.codigo, 'Modificación de licencia', `La categoría «${ct}» no corresponde al tipo ${tp}.`, 400); }
    const nn = o.nombre !== undefined ? o.nombre : l.nombre, nv = o.version !== undefined ? o.version : l.version;
    if (db.prepare('SELECT 1 FROM lic_catalogo WHERE nombre=? AND version=? AND id!=?').get(nn, nv, l.id)) return rechazar(req, res, 'licencia', l.codigo, 'Modificación de licencia', 'Ya existe otra licencia con ese nombre y versión.');
    const ks = Object.keys(o); db.prepare(`UPDATE lic_catalogo SET ${ks.map((k) => k + '=?').join(',')}, actualizado=? WHERE id=?`).run(...ks.map((k) => o[k]), now(), l.id);
    bit(req, 'licencia', l.codigo, 'Licencia modificada', 'Exitoso', Object.fromEntries(ks.map((k) => [k, l[k]])), o, '');
    res.json({ ok: true });
  });
  app.delete('/api/lic/catalogo/:codigo', need('lic_catalogo', 'd'), (req, res) => {
    const l = getLic(req.params.codigo); if (!l) return bad(res, 'Licencia no encontrada.', 404);
    const usos = db.prepare('SELECT (SELECT COUNT(*) FROM lic_software WHERE licencia_id=?) + (SELECT COUNT(*) FROM lic_adquiridas WHERE licencia_id=?) n').get(l.id, l.id).n;
    if (usos) return rechazar(req, res, 'licencia', l.codigo, 'Eliminación de licencia', `No se puede eliminar: tiene ${usos} componente(s) o licencia(s) adquirida(s) asociados. Puedes desactivarla.`);
    db.prepare('DELETE FROM lic_catalogo WHERE id=?').run(l.id);
    bit(req, 'licencia', l.codigo, 'Licencia eliminada', 'Exitoso', { nombre: l.nombre }, null, ''); res.json({ ok: true });
  });

  /* ====================== HU-4.2 Inventario de software ====================== */
  const SW_SQL = `SELECT s.*, l.codigo lic_codigo, l.nombre lic_nombre, l.version lic_version, l.categoria lic_categoria, p.codigo proy_codigo, p.nombre proy_nombre, u.nombre responsable,
    (SELECT estado FROM lic_revisiones r WHERE r.software_id=s.id ORDER BY r.id DESC LIMIT 1) revision, (SELECT incompatibilidad FROM lic_revisiones r WHERE r.software_id=s.id ORDER BY r.id DESC LIMIT 1) incompat
    FROM lic_software s LEFT JOIN lic_catalogo l ON l.id=s.licencia_id LEFT JOIN proyectos p ON p.id=s.proyecto_id LEFT JOIN usuarios u ON u.id=s.responsable_id`;
  const SW = (s) => ({ codigo: s.codigo, nombre: s.nombre, version: s.version, tipo: s.tipo, repositorio: s.repositorio, licencia: s.lic_codigo ? { codigo: s.lic_codigo, nombre: s.lic_nombre + (s.lic_version ? ' ' + s.lic_version : ''), categoria: s.lic_categoria } : null,
    licencia_pendiente: !!s.licencia_pendiente, sin_licencia_confirmada: !s.licencia_id || !!s.licencia_pendiente, proyecto: s.proy_codigo ? { codigo: s.proy_codigo, nombre: s.proy_nombre } : null,
    fecha_incorporacion: s.fecha_incorporacion, responsable: s.responsable, responsable_id: s.responsable_id, notas: s.notas, activo: !!s.activo, ejemplo: !!s.ejemplo,
    revision: s.revision || 'Pendiente', incompatibilidad: !!s.incompat });
  const getSw = (codigo) => db.prepare('SELECT * FROM lic_software WHERE codigo=?').get(cod(codigo));
  const duplicadosDe = (nombre, version, excluir) => db.prepare('SELECT codigo FROM lic_software WHERE nombre=? COLLATE NOCASE AND version=? COLLATE NOCASE AND id!=? AND activo=1').all(nombre, version, excluir || 0).map((x) => x.codigo);
  function resolverSw(b, req, parcial, actual) {
    const o = {}, e = [];
    if (b.nombre !== undefined || !parcial) { o.nombre = txt(b.nombre, 100); if (o.nombre.length < 2) e.push('El nombre del software es obligatorio (mínimo 2 caracteres).'); }
    if (b.version !== undefined || !parcial) { o.version = txt(b.version, 30); if (!o.version) e.push('La versión es obligatoria.'); }
    if (b.tipo !== undefined || !parcial) { o.tipo = txt(b.tipo, 20); if (!TIPOS_SW.includes(o.tipo)) e.push('Selecciona el tipo: ' + TIPOS_SW.join(', ') + '.'); }
    if (b.repositorio !== undefined || !parcial) { o.repositorio = txt(b.repositorio, 300); if (o.repositorio && !urlOk(o.repositorio)) e.push('El repositorio debe ser un enlace http o https válido.'); }
    if (b.proyecto !== undefined) { const cp = txt(b.proyecto, 20).toUpperCase(); if (!cp) o.proyecto_id = null; else { const p = db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(cp); if (!p) e.push('El proyecto indicado no existe.'); else o.proyecto_id = p.id; } }
    if (b.licencia !== undefined || b.licencia_pendiente !== undefined || !parcial) {
      const cl = txt(b.licencia, 20).toUpperCase();
      if (cl) { const l = getLic(cl); if (!l) e.push('La licencia indicada no existe en el catálogo.'); else if (!l.activo) e.push('La licencia indicada está desactivada.'); else { o.licencia_id = l.id; o.licencia_pendiente = 0; } }
      else if (b.licencia_pendiente) { o.licencia_id = null; o.licencia_pendiente = 1; }
      else if (!parcial || b.licencia !== undefined) e.push('Asocia una licencia del catálogo o marca la licencia como pendiente de revisión.');
    }
    if (b.fecha_incorporacion !== undefined || !parcial) { o.fecha_incorporacion = b.fecha_incorporacion ? fechaOk(b.fecha_incorporacion) : hoy(); if (!o.fecha_incorporacion) e.push('La fecha de incorporación no es válida (AAAA-MM-DD).'); }
    if (b.responsable_id !== undefined || !parcial) { const id = +b.responsable_id || (parcial ? 0 : req.u.id); if (id) { if (!nombreUsuario(id)) e.push('El responsable indicado no existe.'); else o.responsable_id = id; } }
    if (b.notas !== undefined) o.notas = txt(b.notas, 500);
    return { o, e };
  }
  app.get('/api/lic/software', need('lic_software', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(s.codigo LIKE ? OR s.nombre LIKE ? OR s.repositorio LIKE ?)'); a.push(l, l, l); }
    if (TIPOS_SW.includes(q.tipo)) { w.push('s.tipo=?'); a.push(q.tipo); }
    if (q.proyecto) { w.push('p.codigo=?'); a.push(cod(q.proyecto)); }
    if (q.licencia) { w.push('l.codigo=?'); a.push(cod(q.licencia)); }
    if (q.pendiente === '1') w.push('(s.licencia_id IS NULL OR s.licencia_pendiente=1)');
    if (q.activo !== 'todos') { w.push('s.activo=?'); a.push(q.activo === '0' ? 0 : 1); }
    let items = db.prepare(`${SW_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY s.nombre, s.version`).all(...a).map(SW);
    const dup = {}; db.prepare('SELECT lower(nombre) n, lower(version) v, group_concat(codigo) cs FROM lic_software WHERE activo=1 GROUP BY 1,2 HAVING COUNT(*)>1').all().forEach((d) => (dup[d.n + '|' + d.v] = d.cs.split(',')));
    items = items.map((s) => ({ ...s, posible_duplicado: dup[s.nombre.toLowerCase() + '|' + s.version.toLowerCase()] || null }));
    if (q.duplicados === '1') items = items.filter((s) => s.posible_duplicado);
    res.json({ items, tipos: TIPOS_SW, proyectos: db.prepare('SELECT codigo, nombre FROM proyectos ORDER BY nombre').all(), licencias: db.prepare('SELECT codigo, nombre, version FROM lic_catalogo WHERE activo=1 ORDER BY nombre, version').all(),
      responsables: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all() });
  });
  app.get('/api/lic/software/:codigo', need('lic_software', 'r'), (req, res) => {
    const s = db.prepare(SW_SQL + ' WHERE s.codigo=?').get(cod(req.params.codigo)); if (!s) return bad(res, 'Componente no encontrado.', 404);
    const lic = s.licencia_id ? LIC(db.prepare('SELECT * FROM lic_catalogo WHERE id=?').get(s.licencia_id)) : null;
    res.json({ ...SW(s), licencia_detalle: lic, posibles_duplicados: duplicadosDe(s.nombre, s.version, s.id),
      adquiridas: db.prepare('SELECT codigo, producto FROM lic_adquiridas WHERE software_id=? AND activo=1').all(s.id) });
  });
  app.post('/api/lic/software', need('lic_software', 'c'), (req, res) => {
    const b = req.body || {}, { o, e } = resolverSw(b, req, false);
    if (e.length) return rechazar(req, res, 'software', o.nombre || '(sin nombre)', 'Alta de software', e.join(' '), 400);
    const dup = duplicadosDe(o.nombre, o.version);
    if (dup.length && !b.confirmar_duplicado) return rechazar(req, res, 'software', o.nombre, 'Alta de software', `Posible duplicado: ya existe ${o.nombre} ${o.version} (${dup.join(', ')}). Confirma para registrarlo de todos modos; no se elimina nada.`, 409, { duplicados: dup, requiere_confirmacion: true });
    const t = now(), codigo = siguiente('lic_software', 'SW-');
    db.prepare('INSERT INTO lic_software(codigo,nombre,version,tipo,repositorio,proyecto_id,licencia_id,licencia_pendiente,fecha_incorporacion,responsable_id,notas,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(codigo, o.nombre, o.version, o.tipo, o.repositorio || '', o.proyecto_id || null, o.licencia_id || null, o.licencia_pendiente ? 1 : 0, o.fecha_incorporacion, o.responsable_id || req.u.id, o.notas || '', t, t);
    bit(req, 'software', codigo, 'Software registrado', 'Exitoso', null, { nombre: o.nombre, version: o.version, tipo: o.tipo, licencia_pendiente: !!o.licencia_pendiente }, dup.length ? 'Registrado con posible duplicado ' + dup.join(', ') : '');
    res.json({ ok: true, codigo, duplicados: dup });
  });
  app.put('/api/lic/software/:codigo', need('lic_software', 'u'), (req, res) => {
    const s = getSw(req.params.codigo); if (!s) return bad(res, 'Componente no encontrado.', 404);
    const b = req.body || {}, { o, e } = resolverSw(b, req, true, s);
    if (b.activo !== undefined) o.activo = b.activo ? 1 : 0;
    if (e.length) return rechazar(req, res, 'software', s.codigo, 'Modificación de software', e.join(' '), 400);
    if (!Object.keys(o).length) return bad(res, 'No hay cambios que guardar.');
    const nn = o.nombre !== undefined ? o.nombre : s.nombre, nv = o.version !== undefined ? o.version : s.version, dup = (o.nombre !== undefined || o.version !== undefined) ? duplicadosDe(nn, nv, s.id) : [];
    if (dup.length && !b.confirmar_duplicado) return rechazar(req, res, 'software', s.codigo, 'Modificación de software', `Posible duplicado de ${dup.join(', ')}. Confirma para guardar de todos modos.`, 409, { duplicados: dup, requiere_confirmacion: true });
    const ks = Object.keys(o); db.prepare(`UPDATE lic_software SET ${ks.map((k) => k + '=?').join(',')}, actualizado=? WHERE id=?`).run(...ks.map((k) => o[k]), now(), s.id);
    bit(req, 'software', s.codigo, 'Software modificado', 'Exitoso', Object.fromEntries(ks.map((k) => [k, s[k]])), o, ''); res.json({ ok: true });
  });

  /* ====================== HU-4.3 Licencias adquiridas ====================== */
  const ADQ_SQL = `SELECT a.*, p.codigo prov_codigo, p.nombre proveedor, l.codigo lic_codigo, l.nombre lic_nombre, py.codigo proy_codigo, py.nombre proy_nombre, sw.codigo sw_codigo, sw.nombre sw_nombre,
    COALESCE((SELECT SUM(cantidad) FROM lic_asignaciones g WHERE g.adquirida_id=a.id AND g.estado='Activa'),0) asignadas
    FROM lic_adquiridas a JOIN proveedores p ON p.id=a.proveedor_id LEFT JOIN lic_catalogo l ON l.id=a.licencia_id LEFT JOIN proyectos py ON py.id=a.proyecto_id LEFT JOIN lic_software sw ON sw.id=a.software_id`;
  const vigencia = (a, corte) => {
    if (!a.activo) return 'Cancelada'; if (!a.fecha_vencimiento) return 'Sin vencimiento';
    const d = dias(a.fecha_vencimiento, corte); return d < 0 ? 'Vencida' : d <= Math.max(0, ...ventanas()) ? 'Por vencer' : 'Vigente';
  };
  const ADQ = (a, req, corte) => {
    const lim = !!a.limitada, disp = lim ? Math.max(0, a.cantidad - a.asignadas) : null, conf = req ? puede(req, 'lic_adquiridas', 'u') : false;
    return { codigo: a.codigo, proveedor: a.proveedor, proveedor_codigo: a.prov_codigo, producto: a.producto, edicion: a.edicion, modalidad: a.modalidad, limitada: lim, cantidad: lim ? a.cantidad : null,
      asignadas: a.asignadas, disponibles: disp, fecha_adquisicion: a.fecha_adquisicion, fecha_vencimiento: a.fecha_vencimiento, dias_restantes: a.fecha_vencimiento ? dias(a.fecha_vencimiento, corte) : null,
      estado: vigencia(a, corte), condiciones: a.condiciones, contrato_ref: conf ? a.contrato_ref : (a.contrato_ref ? 'Restringido' : ''), contrato_restringido: !conf && !!a.contrato_ref,
      clave_mascara: a.clave_ultimos ? '••••-••••-' + a.clave_ultimos : '', licencia: a.lic_codigo ? { codigo: a.lic_codigo, nombre: a.lic_nombre } : null,
      software: a.sw_codigo ? { codigo: a.sw_codigo, nombre: a.sw_nombre } : null, proyecto: a.proy_codigo ? { codigo: a.proy_codigo, nombre: a.proy_nombre } : null, activo: !!a.activo, ejemplo: !!a.ejemplo };
  };
  const getAdq = (codigo) => db.prepare(ADQ_SQL + ' WHERE a.codigo=?').get(cod(codigo));
  function resolverAdq(b, parcial, actual) {
    const o = {}, e = [];
    if (b.proveedor !== undefined || !parcial) { const p = db.prepare('SELECT id, estado FROM proveedores WHERE codigo=? OR id=?').get(cod(b.proveedor), +b.proveedor || 0); if (!p) e.push('Selecciona un proveedor registrado.'); else if (p.estado !== 'Activo') e.push('El proveedor seleccionado está inactivo.'); else o.proveedor_id = p.id; }
    if (b.producto !== undefined || !parcial) { o.producto = txt(b.producto, 100); if (o.producto.length < 2) e.push('El producto es obligatorio.'); }
    if (b.edicion !== undefined || !parcial) o.edicion = txt(b.edicion, 60);
    if (b.modalidad !== undefined || !parcial) { o.modalidad = txt(b.modalidad, 20); if (!MODALIDADES.includes(o.modalidad)) e.push('Selecciona la modalidad: ' + MODALIDADES.join(', ') + '.'); }
    const mod = o.modalidad || (actual && actual.modalidad);
    if (b.limitada !== undefined || !parcial) o.limitada = b.limitada === false || b.limitada === 0 || b.limitada === '0' ? 0 : (['Corporativa'].includes(mod) && b.limitada === undefined ? 0 : 1);
    const lim = o.limitada !== undefined ? o.limitada : actual ? actual.limitada : 1;
    if (b.cantidad !== undefined || !parcial) { const n = Number(b.cantidad); if (lim && (!Number.isInteger(n) || n < 1)) e.push('La cantidad adquirida debe ser un entero mayor o igual a 1.'); else o.cantidad = Number.isInteger(n) && n >= 0 ? n : 0; }
    if (b.fecha_adquisicion !== undefined || !parcial) { o.fecha_adquisicion = fechaOk(b.fecha_adquisicion); if (!o.fecha_adquisicion) e.push('La fecha de adquisición es obligatoria (AAAA-MM-DD).'); }
    if (b.fecha_vencimiento !== undefined || !parcial) { const f = b.fecha_vencimiento ? fechaOk(b.fecha_vencimiento) : null; if (b.fecha_vencimiento && !f) e.push('La fecha de vencimiento no es válida (AAAA-MM-DD).'); o.fecha_vencimiento = f; if (!f && mod && mod !== 'Perpetua' && !b.fecha_vencimiento) e.push('La fecha de vencimiento es obligatoria salvo en licencias perpetuas.'); }
    const fa = o.fecha_adquisicion || (actual && actual.fecha_adquisicion), fv = o.fecha_vencimiento !== undefined ? o.fecha_vencimiento : actual && actual.fecha_vencimiento;
    if (fa && fv && fv < fa) e.push('La fecha de vencimiento no puede ser anterior a la fecha de adquisición.');
    if (b.condiciones !== undefined || !parcial) { o.condiciones = txt(b.condiciones, 600); if (!parcial && o.condiciones.length < 5) e.push('Registra las condiciones aplicables de la licencia.'); }
    if (b.contrato_ref !== undefined) o.contrato_ref = txt(b.contrato_ref, 120);
    if (b.licencia !== undefined) { const cl = cod(b.licencia); if (!cl) o.licencia_id = null; else { const l = getLic(cl); if (!l) e.push('La licencia del catálogo indicada no existe.'); else o.licencia_id = l.id; } }
    if (b.software !== undefined) { const cs = cod(b.software); if (!cs) o.software_id = null; else { const s = getSw(cs); if (!s) e.push('El software indicado no existe.'); else o.software_id = s.id; } }
    if (b.proyecto !== undefined) { const cp = cod(b.proyecto); if (!cp) o.proyecto_id = null; else { const p = db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(cp); if (!p) e.push('El proyecto indicado no existe.'); else o.proyecto_id = p.id; } }
    if (b.clave !== undefined && b.clave !== '') { const k = String(b.clave).trim(); if (k.length < 6 || k.length > 200) e.push('La clave de activación debe tener entre 6 y 200 caracteres.'); else { o.clave_cifrada = cripto.cifrar(k); o.clave_ultimos = k.slice(-4); } }
    return { o, e };
  }
  app.get('/api/lic/adquiridas', need('lic_adquiridas', 'r'), (req, res) => {
    const q = req.query, w = [], a = [], corte = fechaOk(q.corte) || hoy();
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(a.codigo LIKE ? OR a.producto LIKE ? OR p.nombre LIKE ?)'); a.push(l, l, l); }
    if (q.proveedor) { w.push('p.codigo=?'); a.push(cod(q.proveedor)); }
    if (q.proyecto) { w.push('py.codigo=?'); a.push(cod(q.proyecto)); }
    if (MODALIDADES.includes(q.modalidad)) { w.push('a.modalidad=?'); a.push(q.modalidad); }
    let items = db.prepare(`${ADQ_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY a.fecha_vencimiento IS NULL, a.fecha_vencimiento, a.codigo`).all(...a).map((x) => ADQ(x, req, corte));
    if (q.estado) items = items.filter((x) => x.estado === q.estado);
    if (+q.dias > 0) items = items.filter((x) => x.dias_restantes !== null && x.dias_restantes >= 0 && x.dias_restantes <= +q.dias);
    if (q.disponibles === '1') items = items.filter((x) => x.limitada === false || x.disponibles > 0);
    const tot = items.reduce((t, x) => { t.adquiridas += x.limitada ? x.cantidad : 0; t.asignadas += x.limitada ? x.asignadas : 0; t.disponibles += x.limitada ? x.disponibles : 0; return t; }, { adquiridas: 0, asignadas: 0, disponibles: 0 });
    res.json({ items, totales: tot, corte, ventanas: ventanas(), modalidades: MODALIDADES,
      proveedores: db.prepare("SELECT codigo, nombre FROM proveedores WHERE estado='Activo' ORDER BY nombre").all(), proyectos: db.prepare('SELECT codigo, nombre FROM proyectos ORDER BY nombre').all() });
  });
  app.get('/api/lic/adquiridas/:codigo', need('lic_adquiridas', 'r'), (req, res) => {
    const a = getAdq(req.params.codigo); if (!a) return bad(res, 'Licencia adquirida no encontrada.', 404);
    res.json({ ...ADQ(a, req), asignaciones: db.prepare('SELECT g.*, u.nombre responsable FROM lic_asignaciones g LEFT JOIN usuarios u ON u.id=g.responsable_id WHERE g.adquirida_id=? ORDER BY g.id DESC').all(a.id)
      .map((g) => ({ id: g.id, destino_tipo: g.destino_tipo, destino: g.destino_nombre, cantidad: g.cantidad, fecha: g.fecha_asignacion, responsable: g.responsable, estado: g.estado, fecha_liberacion: g.fecha_liberacion, motivo_liberacion: g.motivo_liberacion, reasignada_de: g.reasignada_de, nota: g.nota })) });
  });
  app.post('/api/lic/adquiridas', need('lic_adquiridas', 'c'), (req, res) => {
    const { o, e } = resolverAdq(req.body || {}, false);
    if (e.length) return rechazar(req, res, 'licencia_adquirida', (req.body && req.body.producto) || '(sin producto)', 'Alta de licencia adquirida', e.join(' '), 400);
    const t = now(), codigo = siguiente('lic_adquiridas', 'ADQ-');
    db.prepare('INSERT INTO lic_adquiridas(codigo,proveedor_id,producto,edicion,modalidad,limitada,cantidad,fecha_adquisicion,fecha_vencimiento,condiciones,contrato_ref,clave_cifrada,clave_ultimos,licencia_id,software_id,proyecto_id,creado_por,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(codigo, o.proveedor_id, o.producto, o.edicion || '', o.modalidad, o.limitada, o.cantidad, o.fecha_adquisicion, o.fecha_vencimiento || null, o.condiciones, o.contrato_ref || '', o.clave_cifrada || null, o.clave_ultimos || '', o.licencia_id || null, o.software_id || null, o.proyecto_id || null, req.u.id, t, t);
    bit(req, 'licencia_adquirida', codigo, 'Licencia adquirida registrada', 'Exitoso', null, { producto: o.producto, modalidad: o.modalidad, cantidad: o.limitada ? o.cantidad : 'sin límite', vencimiento: o.fecha_vencimiento || null }, '');
    generarAlertas(null); res.json({ ok: true, codigo });
  });
  app.put('/api/lic/adquiridas/:codigo', need('lic_adquiridas', 'u'), (req, res) => {
    const a = getAdq(req.params.codigo); if (!a) return bad(res, 'Licencia adquirida no encontrada.', 404);
    const { o, e } = resolverAdq(req.body || {}, true, a);
    if (req.body.activo !== undefined) o.activo = req.body.activo ? 1 : 0;
    if (e.length) return rechazar(req, res, 'licencia_adquirida', a.codigo, 'Modificación de licencia adquirida', e.join(' '), 400);
    if (!Object.keys(o).length) return bad(res, 'No hay cambios que guardar.');
    const lim = o.limitada !== undefined ? o.limitada : a.limitada, cant = o.cantidad !== undefined ? o.cantidad : a.cantidad;
    if (lim && cant < a.asignadas) return rechazar(req, res, 'licencia_adquirida', a.codigo, 'Modificación de licencia adquirida', `No se puede fijar la cantidad en ${cant}: ya hay ${a.asignadas} licencia(s) asignada(s). Libera asignaciones primero.`);
    if (o.activo === 0 && a.asignadas) return rechazar(req, res, 'licencia_adquirida', a.codigo, 'Modificación de licencia adquirida', `No se puede cancelar: tiene ${a.asignadas} asignación(es) activa(s). Libéralas primero.`);
    const ks = Object.keys(o); db.prepare(`UPDATE lic_adquiridas SET ${ks.map((k) => k + '=?').join(',')}, actualizado=? WHERE id=?`).run(...ks.map((k) => (k === 'clave_cifrada' ? o[k] : o[k])), now(), a.id);
    const ver = (k) => (k === 'clave_cifrada' ? '(clave actualizada)' : k === 'clave_ultimos' ? undefined : o[k]);
    bit(req, 'licencia_adquirida', a.codigo, 'Licencia adquirida modificada', 'Exitoso', null, Object.fromEntries(ks.filter((k) => ver(k) !== undefined).map((k) => [k, ver(k)])), '');
    generarAlertas(null); res.json({ ok: true });
  });
  // La clave completa solo se entrega con permiso de modificación y queda auditada (nunca se escribe la clave en la bitácora).
  app.post('/api/lic/adquiridas/:codigo/clave', need('lic_adquiridas', 'u'), (req, res) => {
    const a = db.prepare('SELECT codigo, clave_cifrada FROM lic_adquiridas WHERE codigo=?').get(cod(req.params.codigo)); if (!a) return bad(res, 'Licencia adquirida no encontrada.', 404);
    if (!a.clave_cifrada) return bad(res, 'Esta licencia no tiene clave de activación registrada.', 404);
    const k = cripto.descifrar(a.clave_cifrada); if (!k) return bad(res, 'No se pudo descifrar la clave con la llave actual.', 500);
    bit(req, 'licencia_adquirida', a.codigo, 'Clave de activación consultada', 'Exitoso', null, null, 'Consulta de la clave completa (el valor no se registra).'); res.json({ clave: k });
  });

  /* ====================== HU-4.4 Asignación y conciliación ====================== */
  const ASG = (g) => ({ id: g.id, licencia: g.codigo, producto: g.producto, destino_tipo: g.destino_tipo, destino: g.destino_nombre, cantidad: g.cantidad, fecha: g.fecha_asignacion, responsable: g.responsable,
    estado: g.estado, fecha_liberacion: g.fecha_liberacion, motivo_liberacion: g.motivo_liberacion, reasignada_de: g.reasignada_de, nota: g.nota });
  function destino(b) {
    const tipo = txt(b.destino_tipo, 20); if (!DESTINOS.includes(tipo)) return { e: 'Selecciona el tipo de destinatario: ' + DESTINOS.join(', ') + '.' };
    if (tipo === 'Usuario') { const id = +b.destino_ref || +b.destino_id; const n = id && nombreUsuario(id); if (!n) return { e: 'Selecciona un usuario registrado.' }; return { tipo, ref: String(id), nombre: n }; }
    const n = txt(b.destino_nombre || b.destino_ref, 80); if (n.length < 2) return { e: `Indica el nombre de ${tipo === 'Equipo' ? 'l equipo' : tipo === 'Área' ? 'l área' : 'la aplicación'} (mínimo 2 caracteres).` };
    return { tipo, ref: n.toLowerCase(), nombre: n };
  }
  const asignar = db.transaction((req, a, d, cantidad, fecha, nota, deAsg) => { // comprobar y escribir en una sola transacción evita sobreasignaciones concurrentes
    const act = db.prepare("SELECT COALESCE(SUM(cantidad),0) s FROM lic_asignaciones WHERE adquirida_id=? AND estado='Activa'").get(a.id).s;
    if (a.limitada && act + cantidad > a.cantidad) { const err = new Error(`No hay licencias suficientes: disponibles ${Math.max(0, a.cantidad - act)} de ${a.cantidad}; solicitadas ${cantidad}.`); err.regla = true; throw err; }
    if (db.prepare("SELECT 1 FROM lic_asignaciones WHERE adquirida_id=? AND destino_tipo=? AND destino_ref=? AND estado='Activa'").get(a.id, d.tipo, d.ref)) { const err = new Error(`${d.nombre} ya tiene asignada esta licencia (asignación duplicada).`); err.regla = true; throw err; }
    const r = db.prepare('INSERT INTO lic_asignaciones(adquirida_id,destino_tipo,destino_ref,destino_nombre,cantidad,fecha_asignacion,responsable_id,reasignada_de,nota,creado) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(a.id, d.tipo, d.ref, d.nombre, cantidad, fecha, req.u.id, deAsg || null, nota, now()); return r.lastInsertRowid;
  });
  app.post('/api/lic/asignaciones', need('lic_asignaciones', 'c'), (req, res) => {
    const b = req.body || {}, a = getAdq(b.licencia); if (!a) return rechazar(req, res, 'licencia_asignacion', txt(b.licencia, 20) || '?', 'Asignación de licencia', 'Selecciona una licencia adquirida.', 400);
    const d = destino(b), cantidad = b.cantidad === undefined || b.cantidad === '' ? 1 : Number(b.cantidad), fecha = b.fecha ? fechaOk(b.fecha) : hoy();
    const fail = (m, code = 409) => rechazar(req, res, 'licencia_asignacion', a.codigo, 'Asignación de licencia', m, code);
    if (d.e) return fail(d.e, 400); if (!Number.isInteger(cantidad) || cantidad < 1) return fail('La cantidad a asignar debe ser un entero mayor o igual a 1.', 400); if (!fecha) return fail('La fecha de asignación no es válida (AAAA-MM-DD).', 400);
    if (!a.activo) return fail('La licencia está cancelada y no admite asignaciones.');
    if (a.fecha_vencimiento && a.fecha_vencimiento < hoy()) return fail(`La licencia venció el ${a.fecha_vencimiento}: no se puede asignar. Renueva su vigencia primero.`);
    if (a.fecha_vencimiento && fecha > a.fecha_vencimiento) return fail('La fecha de asignación es posterior al vencimiento de la licencia.', 400);
    if (fecha < a.fecha_adquisicion) return fail('La fecha de asignación no puede ser anterior a la adquisición.', 400);
    let id; try { id = asignar(req, a, d, cantidad, fecha, txt(b.nota, 200), null); } catch (e) { if (e.regla) return fail(e.message); throw e; }
    const nuevo = getAdq(a.codigo); bit(req, 'licencia_asignacion', a.codigo, 'Licencia asignada', 'Exitoso', { asignadas: a.asignadas }, { destino: `${d.tipo}: ${d.nombre}`, cantidad, asignadas: nuevo.asignadas }, '');
    if (nuevo.limitada && nuevo.cantidad - nuevo.asignadas === 0) generarAlertas(null);
    if (d.tipo === 'Usuario') notif(+d.ref, 'Licencia', `Se te asignó la licencia ${a.producto} (${a.codigo}).`);
    res.json({ ok: true, id, asignadas: nuevo.asignadas, disponibles: nuevo.limitada ? nuevo.cantidad - nuevo.asignadas : null });
  });
  app.post('/api/lic/asignaciones/:id/liberar', need('lic_asignaciones', 'u'), (req, res) => {
    const g = db.prepare('SELECT g.*, a.codigo adq FROM lic_asignaciones g JOIN lic_adquiridas a ON a.id=g.adquirida_id WHERE g.id=?').get(+req.params.id); if (!g) return bad(res, 'Asignación no encontrada.', 404);
    const motivo = txt((req.body || {}).motivo, 200); if (motivo.length < 3) return rechazar(req, res, 'licencia_asignacion', g.adq, 'Liberación de licencia', 'El motivo de la liberación es obligatorio.', 400);
    if (g.estado !== 'Activa') return rechazar(req, res, 'licencia_asignacion', g.adq, 'Liberación de licencia', 'Esta asignación ya fue liberada.');
    db.prepare("UPDATE lic_asignaciones SET estado='Liberada', fecha_liberacion=?, motivo_liberacion=? WHERE id=?").run(hoy(), motivo, g.id);
    bit(req, 'licencia_asignacion', g.adq, 'Licencia liberada', 'Exitoso', { destino: g.destino_nombre, cantidad: g.cantidad }, null, motivo); res.json({ ok: true });
  });
  app.post('/api/lic/asignaciones/:id/reasignar', need('lic_asignaciones', 'u'), (req, res) => {
    const g = db.prepare('SELECT * FROM lic_asignaciones WHERE id=?').get(+req.params.id); if (!g) return bad(res, 'Asignación no encontrada.', 404);
    const a = getAdq(db.prepare('SELECT codigo FROM lic_adquiridas WHERE id=?').get(g.adquirida_id).codigo), b = req.body || {}, d = destino(b), motivo = txt(b.motivo, 200);
    const fail = (m, code = 409) => rechazar(req, res, 'licencia_asignacion', a.codigo, 'Reasignación de licencia', m, code);
    if (g.estado !== 'Activa') return fail('Solo se puede reasignar una asignación activa.'); if (d.e) return fail(d.e, 400); if (motivo.length < 3) return fail('El motivo de la reasignación es obligatorio.', 400);
    if (d.tipo === g.destino_tipo && d.ref === g.destino_ref) return fail('El nuevo destinatario es el mismo que el actual.');
    if (a.fecha_vencimiento && a.fecha_vencimiento < hoy()) return fail(`La licencia venció el ${a.fecha_vencimiento}: no se puede reasignar.`);
    try { db.transaction(() => { db.prepare("UPDATE lic_asignaciones SET estado='Liberada', fecha_liberacion=?, motivo_liberacion=? WHERE id=?").run(hoy(), 'Reasignada: ' + motivo, g.id); asignar(req, a, d, g.cantidad, hoy(), txt(b.nota, 200), g.id); })(); }
    catch (e) { if (e.regla) return fail(e.message); throw e; }
    bit(req, 'licencia_asignacion', a.codigo, 'Licencia reasignada', 'Exitoso', { destino: g.destino_nombre }, { destino: `${d.tipo}: ${d.nombre}` }, motivo); res.json({ ok: true });
  });
  app.get('/api/lic/asignaciones', need('lic_asignaciones', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.licencia) { w.push('a.codigo=?'); a.push(cod(q.licencia)); } if (['Activa', 'Liberada'].includes(q.estado)) { w.push('g.estado=?'); a.push(q.estado); }
    if (DESTINOS.includes(q.destino_tipo)) { w.push('g.destino_tipo=?'); a.push(q.destino_tipo); } if (q.q) { w.push('g.destino_nombre LIKE ?'); a.push('%' + txt(q.q, 60) + '%'); }
    const items = db.prepare(`SELECT g.*, a.codigo, a.producto, u.nombre responsable FROM lic_asignaciones g JOIN lic_adquiridas a ON a.id=g.adquirida_id LEFT JOIN usuarios u ON u.id=g.responsable_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY g.id DESC LIMIT 300`).all(...a).map(ASG);
    res.json({ items, destinos: DESTINOS, usuarios: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all(), aplicaciones: db.prepare('SELECT nombre, version FROM lic_software WHERE activo=1 ORDER BY nombre').all() });
  });
  app.get('/api/lic/conciliacion', need('lic_asignaciones', 'r'), (req, res) => {
    const items = db.prepare(ADQ_SQL + ' WHERE a.activo=1 ORDER BY a.codigo').all().map((x) => ADQ(x, req));
    const lim = items.filter((x) => x.limitada), tot = { adquiridas: lim.reduce((s, x) => s + x.cantidad, 0), asignadas: lim.reduce((s, x) => s + x.asignadas, 0), disponibles: lim.reduce((s, x) => s + x.disponibles, 0) };
    res.json({ items: items.map((x) => ({ codigo: x.codigo, producto: x.producto, proveedor: x.proveedor, modalidad: x.modalidad, limitada: x.limitada, adquiridas: x.cantidad, asignadas: x.asignadas, disponibles: x.disponibles, estado: x.estado, consistente: !x.limitada || x.cantidad === x.asignadas + x.disponibles })), totales: tot });
  });

  /* ====================== HU-4.5 Revisión de obligaciones Open Source ====================== */
  app.get('/api/lic/cumplimiento', need('lic_cumplimiento', 'r'), (req, res) => {
    const q = req.query, items = db.prepare(SW_SQL + ' WHERE s.activo=1 ORDER BY s.nombre').all().map((s) => ({ ...SW(s),
      obligaciones_pendientes: db.prepare("SELECT COUNT(*) n FROM lic_obligaciones WHERE software_id=? AND estado='Pendiente'").get(s.id).n, obligaciones: db.prepare('SELECT COUNT(*) n FROM lic_obligaciones WHERE software_id=?').get(s.id).n,
      ultima_revision: (db.prepare('SELECT r.fecha, u.nombre revisor FROM lic_revisiones r LEFT JOIN usuarios u ON u.id=r.revisor_id WHERE r.software_id=? ORDER BY r.id DESC LIMIT 1').get(s.id) || null) }))
      .filter((s) => (!q.estado || s.revision === q.estado) && (q.sin_licencia !== '1' || s.sin_licencia_confirmada) && (q.incompatibilidad !== '1' || s.incompatibilidad));
    res.json({ items, estados: REV_ESTADOS, aviso: 'Las alertas de incompatibilidad potencial son una ayuda para la revisión humana; no constituyen un dictamen legal.' });
  });
  app.get('/api/lic/software/:codigo/cumplimiento', need('lic_cumplimiento', 'r'), (req, res) => {
    const s = getSw(req.params.codigo); if (!s) return bad(res, 'Componente no encontrado.', 404);
    res.json({ obligaciones: db.prepare('SELECT id, tipo, descripcion, estado, creado FROM lic_obligaciones WHERE software_id=? ORDER BY id').all(s.id),
      revisiones: db.prepare('SELECT r.id, r.estado, r.evaluacion, r.decision, r.incompatibilidad, r.nota_incompatibilidad, r.fecha, u.nombre revisor, e.codigo evidencia FROM lic_revisiones r LEFT JOIN usuarios u ON u.id=r.revisor_id LEFT JOIN lic_evidencias e ON e.id=r.evidencia_id WHERE r.software_id=? ORDER BY r.id DESC').all(s.id) });
  });
  app.post('/api/lic/software/:codigo/obligaciones', need('lic_cumplimiento', 'c'), (req, res) => {
    const s = getSw(req.params.codigo); if (!s) return bad(res, 'Componente no encontrado.', 404); const b = req.body || {};
    const tipo = txt(b.tipo, 30), d = txt(b.descripcion, 400);
    if (!OBLIG_TIPOS.includes(tipo)) return rechazar(req, res, 'software', s.codigo, 'Registro de obligación', 'Selecciona el tipo de obligación.', 400);
    if (d.length < 5) return rechazar(req, res, 'software', s.codigo, 'Registro de obligación', 'Describe la obligación (mínimo 5 caracteres).', 400);
    const id = db.prepare('INSERT INTO lic_obligaciones(software_id,tipo,descripcion,creado_por,creado) VALUES(?,?,?,?,?)').run(s.id, tipo, d, req.u.id, now()).lastInsertRowid;
    bit(req, 'software', s.codigo, 'Obligación registrada', 'Exitoso', null, { tipo, descripcion: d }, `${s.nombre} ${s.version}`); res.json({ ok: true, id });
  });
  app.put('/api/lic/obligaciones/:id', need('lic_cumplimiento', 'u'), (req, res) => {
    const o = db.prepare('SELECT o.*, s.codigo sw FROM lic_obligaciones o JOIN lic_software s ON s.id=o.software_id WHERE o.id=?').get(+req.params.id); if (!o) return bad(res, 'Obligación no encontrada.', 404);
    const e = txt((req.body || {}).estado, 20); if (!['Pendiente', 'Cumplida', 'No aplica'].includes(e)) return bad(res, 'Estado de obligación no válido.');
    db.prepare('UPDATE lic_obligaciones SET estado=? WHERE id=?').run(e, o.id); bit(req, 'software', o.sw, 'Obligación actualizada', 'Exitoso', { estado: o.estado }, { estado: e }, o.descripcion); res.json({ ok: true });
  });
  app.post('/api/lic/software/:codigo/revisiones', need('lic_cumplimiento', 'c'), (req, res) => {
    const s = getSw(req.params.codigo); if (!s) return bad(res, 'Componente no encontrado.', 404); const b = req.body || {};
    const estado = txt(b.estado, 20), eva = txt(b.evaluacion, 800), dec = txt(b.decision, 400), inc = b.incompatibilidad ? 1 : 0, nota = txt(b.nota_incompatibilidad, 400);
    const fail = (m, code = 400) => rechazar(req, res, 'software', s.codigo, 'Revisión de cumplimiento', m, code);
    if (!REV_ESTADOS.includes(estado)) return fail('Selecciona el estado de la revisión.'); if (eva.length < 10) return fail('La evaluación es obligatoria (mínimo 10 caracteres).');
    if (estado === 'Revisado') { if (dec.length < 3) return fail('Para marcar la revisión como Revisado registra la decisión.'); if (!s.licencia_id || s.licencia_pendiente) return fail('No se puede marcar como Revisado un componente sin licencia confirmada.', 409); if (inc) return fail('Una incompatibilidad potencial requiere revisión humana: usa el estado «Requiere atención».', 409); }
    if (inc && nota.length < 10) return fail('Describe la incompatibilidad potencial (mínimo 10 caracteres); es una señal para revisión humana, no un dictamen legal.');
    let ev = null; if (b.evidencia) { ev = db.prepare('SELECT id FROM lic_evidencias WHERE codigo=?').get(cod(b.evidencia)); if (!ev) return fail('La evidencia indicada no existe.'); }
    const id = db.prepare('INSERT INTO lic_revisiones(software_id,estado,evaluacion,decision,revisor_id,evidencia_id,incompatibilidad,nota_incompatibilidad,fecha) VALUES(?,?,?,?,?,?,?,?,?)').run(s.id, estado, eva, dec, req.u.id, ev ? ev.id : null, inc, nota, now()).lastInsertRowid;
    bit(req, 'software', s.codigo, 'Revisión de cumplimiento registrada', 'Exitoso', null, { estado, decision: dec, incompatibilidad: !!inc }, `Revisor: ${req.u.nombre}`);
    if (estado === 'Requiere atención') quienes('lic_cumplimiento', 'u').forEach((u) => u.id !== req.u.id && notif(u.id, 'Cumplimiento', `${s.nombre} ${s.version} requiere atención de cumplimiento.`));
    generarAlertas(req); res.json({ ok: true, id });
  });

  /* ====================== HU-4.6 Alertas de cumplimiento ====================== */
  const crit = (d) => (d < 0 || d <= 7 ? 'Crítica' : d <= 15 ? 'Alta' : d <= 30 ? 'Media' : 'Baja');
  function generarAlertas(req) {
    let creadas = 0, omitidas = 0; const hoyS = hoy(), vs = ventanas();
    const ins = db.prepare('INSERT OR IGNORE INTO lic_alertas(tipo,criticidad,ref_tipo,ref_id,ventana,mensaje,fecha_objetivo,responsable_id,clave,creado) VALUES(?,?,?,?,?,?,?,?,?,?)');
    const nueva = (tipo, cr, rt, rid, ventana, msg, obj, resp) => {
      const r = ins.run(tipo, cr, rt, rid, ventana, msg, obj, resp || null, `${tipo}|${rt}|${rid}|${ventana}`, now());
      if (r.changes) { creadas++; if (resp) notif(resp, 'Alerta de licencias', msg); else quienes('lic_alertas', 'u').slice(0, 5).forEach((u) => notif(u.id, 'Alerta de licencias', msg)); } else omitidas++;
    };
    db.transaction(() => {
      db.prepare('SELECT * FROM lic_adquiridas WHERE activo=1').all().forEach((a) => {
        if (a.fecha_vencimiento) {
          const d = dias(a.fecha_vencimiento, hoyS);
          if (d < 0) nueva('Vencimiento', 'Crítica', 'adquirida', a.id, 'vencida', `La licencia ${a.codigo} (${a.producto}) venció el ${a.fecha_vencimiento}.`, a.fecha_vencimiento, a.creado_por);
          else { const w = [...vs].reverse().find((x) => d <= x); if (w) nueva('Vencimiento', crit(d), 'adquirida', a.id, w + 'd', `La licencia ${a.codigo} (${a.producto}) vence en ${d} día(s), el ${a.fecha_vencimiento}.`, a.fecha_vencimiento, a.creado_por); }
        }
        if (a.limitada && a.cantidad > 0 && db.prepare("SELECT COALESCE(SUM(cantidad),0) s FROM lic_asignaciones WHERE adquirida_id=? AND estado='Activa'").get(a.id).s >= a.cantidad)
          nueva('Cupo agotado', 'Baja', 'adquirida', a.id, 'cupo' + a.cantidad, `La licencia ${a.codigo} (${a.producto}) no tiene unidades disponibles.`, hoyS, a.creado_por);
      });
      db.prepare(SW_SQL + ' WHERE s.activo=1').all().forEach((s) => {
        if (!s.licencia_id || s.licencia_pendiente) nueva('Licencia sin confirmar', 'Media', 'software', s.id, 'sin-licencia', `${s.nombre} ${s.version} (${s.codigo}) no tiene licencia confirmada.`, s.fecha_incorporacion, s.responsable_id);
        const rev = s.revision || 'Pendiente';
        if (rev !== 'Revisado') nueva('Revisión pendiente', rev === 'Requiere atención' ? 'Alta' : 'Media', 'software', s.id, rev, `${s.nombre} ${s.version} (${s.codigo}) tiene la revisión de cumplimiento en estado «${rev}».`, s.fecha_incorporacion, s.responsable_id);
      });
    })();
    return { creadas, omitidas };
  }
  const ALERTA = (a, corte) => ({ id: a.id, tipo: a.tipo, criticidad: a.criticidad, ventana: a.ventana, mensaje: a.mensaje, fecha_objetivo: a.fecha_objetivo, referencia: a.referencia, estado: a.estado,
    estado_vista: a.estado === 'Atendida' ? 'Atendida' : a.fecha_objetivo < corte && a.tipo === 'Vencimiento' ? 'Vencida' : 'Pendiente', responsable: a.responsable, responsable_id: a.responsable_id, seguimiento: a.seguimiento, creado: a.creado, atendido: a.atendido });
  app.get('/api/lic/alertas', need('lic_alertas', 'r'), (req, res) => {
    generarAlertas(null); const q = req.query, w = [], a = [], corte = hoy();
    if (['Crítica', 'Alta', 'Media', 'Baja'].includes(q.criticidad)) { w.push('x.criticidad=?'); a.push(q.criticidad); } if (q.tipo) { w.push('x.tipo=?'); a.push(txt(q.tipo, 30)); }
    let items = db.prepare(`SELECT x.*, u.nombre responsable, CASE x.ref_tipo WHEN 'adquirida' THEN (SELECT codigo FROM lic_adquiridas WHERE id=x.ref_id) ELSE (SELECT codigo FROM lic_software WHERE id=x.ref_id) END referencia
      FROM lic_alertas x LEFT JOIN usuarios u ON u.id=x.responsable_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY x.estado, CASE x.criticidad WHEN 'Crítica' THEN 0 WHEN 'Alta' THEN 1 WHEN 'Media' THEN 2 ELSE 3 END, x.fecha_objetivo`).all(...a).map((x) => ALERTA(x, corte));
    const cont = { Pendiente: 0, Atendida: 0, Vencida: 0 }; items.forEach((x) => cont[x.estado_vista]++);
    if (['Pendiente', 'Atendida', 'Vencida'].includes(q.estado)) items = items.filter((x) => x.estado_vista === q.estado);
    res.json({ items, contadores: cont, ventanas: ventanas(), tipos: ['Vencimiento', 'Revisión pendiente', 'Licencia sin confirmar', 'Cupo agotado'], responsables: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all() });
  });
  app.put('/api/lic/alertas/config', need('lic_alertas', 'u'), (req, res) => {
    const v = (Array.isArray(req.body.ventanas) ? req.body.ventanas : String(req.body.ventanas || '').split(',')).map((x) => Number(String(x).trim()));
    if (!v.length || v.length > 6 || v.some((n) => !Number.isInteger(n) || n < 1 || n > 365)) return rechazar(req, res, 'config', 'licAlertaDias', 'Configuración de alertas', 'Indica de 1 a 6 períodos de aviso, enteros entre 1 y 365 días.', 400);
    const lista = [...new Set(v)].sort((a, b) => b - a), antes = ventanas();
    db.prepare("UPDATE config SET valor=? WHERE clave='licAlertaDias'").run(lista.join(',')); bit(req, 'config', 'licAlertaDias', 'Períodos de alerta configurados', 'Exitoso', { dias: antes }, { dias: lista }, ''); const r = generarAlertas(req); res.json({ ok: true, ventanas: lista, ...r });
  });
  app.post('/api/lic/alertas/generar', need('lic_alertas', 'u'), (req, res) => { const r = generarAlertas(req); bit(req, 'alertas', 'revision', 'Revisión de alertas ejecutada', 'Exitoso', null, r, ''); res.json({ ok: true, ...r }); });
  app.put('/api/lic/alertas/:id', need('lic_alertas', 'u'), (req, res) => {
    const x = db.prepare('SELECT * FROM lic_alertas WHERE id=?').get(+req.params.id); if (!x) return bad(res, 'Alerta no encontrada.', 404); const b = req.body || {}, o = {};
    if (b.responsable_id !== undefined) { const id = +b.responsable_id || null; if (id && !nombreUsuario(id)) return bad(res, 'El responsable indicado no existe.'); o.responsable_id = id; }
    if (b.seguimiento !== undefined) o.seguimiento = txt(b.seguimiento, 400);
    if (b.estado !== undefined) {
      if (!['Pendiente', 'Atendida'].includes(b.estado)) return bad(res, 'Estado de alerta no válido.');
      const seg = o.seguimiento !== undefined ? o.seguimiento : x.seguimiento; if (b.estado === 'Atendida' && seg.length < 3) return rechazar(req, res, 'alertas', x.id, 'Atención de alerta', 'Registra el seguimiento realizado antes de marcar la alerta como atendida.', 400);
      o.estado = b.estado; o.atendido = b.estado === 'Atendida' ? now() : null;
    }
    if (!Object.keys(o).length) return bad(res, 'No hay cambios que guardar.');
    const ks = Object.keys(o); db.prepare(`UPDATE lic_alertas SET ${ks.map((k) => k + '=?').join(',')} WHERE id=?`).run(...ks.map((k) => o[k]), x.id);
    bit(req, 'alertas', x.id, 'Alerta actualizada', 'Exitoso', { estado: x.estado, responsable_id: x.responsable_id }, o, x.mensaje); if (o.responsable_id && o.responsable_id !== req.u.id) notif(o.responsable_id, 'Alerta de licencias', 'Se te asignó una alerta: ' + x.mensaje);
    res.json({ ok: true });
  });

  /* ====================== HU-4.7 Evidencias ====================== */
  const EVID = (e, req) => {
    const restr = e.clasificacion === 'Confidencial' && !puede(req, 'lic_evidencias', 'u');
    return { codigo: e.codigo, titulo: e.titulo, tipo: e.tipo, version: e.version, autor: e.autor, fecha: e.fecha, clasificacion: e.clasificacion, restringida: restr, componente: e.sw_codigo ? { codigo: e.sw_codigo, nombre: e.sw_nombre } : null,
      licencia_adquirida: e.adq_codigo || null, proyecto: e.proy_codigo ? { codigo: e.proy_codigo, nombre: e.proy_nombre } : null, es_enlace: !!e.enlace, enlace: restr ? null : e.enlace, archivo_nombre: restr ? null : e.archivo_nombre, tiene_archivo: !!e.archivo_nombre, ejemplo: !!e.ejemplo };
  };
  const EVID_SQL = `SELECT e.*, u.nombre autor, s.codigo sw_codigo, s.nombre sw_nombre, a.codigo adq_codigo, p.codigo proy_codigo, p.nombre proy_nombre FROM lic_evidencias e
    LEFT JOIN usuarios u ON u.id=e.autor_id LEFT JOIN lic_software s ON s.id=e.software_id LEFT JOIN lic_adquiridas a ON a.id=e.adquirida_id LEFT JOIN proyectos p ON p.id=e.proyecto_id`;
  app.get('/api/lic/evidencias', need('lic_evidencias', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(e.codigo LIKE ? OR e.titulo LIKE ?)'); a.push(l, l); } if (q.proyecto) { w.push('p.codigo=?'); a.push(cod(q.proyecto)); }
    if (q.componente) { w.push('(s.codigo=? OR s.nombre LIKE ?)'); a.push(cod(q.componente), '%' + txt(q.componente, 60) + '%'); } if (EVID_TIPOS.includes(q.tipo)) { w.push('e.tipo=?'); a.push(q.tipo); } if (CLASIF.includes(q.clasificacion)) { w.push('e.clasificacion=?'); a.push(q.clasificacion); }
    res.json({ items: db.prepare(`${EVID_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY e.id DESC`).all(...a).map((e) => EVID(e, req)), tipos: EVID_TIPOS, clasificaciones: CLASIF,
      proyectos: db.prepare('SELECT codigo, nombre FROM proyectos ORDER BY nombre').all(), software: db.prepare('SELECT codigo, nombre, version FROM lic_software WHERE activo=1 ORDER BY nombre').all(), adquiridas: db.prepare('SELECT codigo, producto FROM lic_adquiridas WHERE activo=1 ORDER BY codigo').all() });
  });
  app.get('/api/lic/evidencias/:codigo/contenido', need('lic_evidencias', 'r'), (req, res) => {
    const e = db.prepare('SELECT * FROM lic_evidencias WHERE codigo=?').get(cod(req.params.codigo)); if (!e) return bad(res, 'Evidencia no encontrada.', 404);
    if (e.clasificacion === 'Confidencial' && !puede(req, 'lic_evidencias', 'u')) return rechazar(req, res, 'evidencia', e.codigo, 'Consulta de evidencia', 'Documento confidencial: tu rol no tiene permiso para ver su contenido.', 403);
    bit(req, 'evidencia', e.codigo, 'Evidencia consultada', 'Exitoso', null, null, e.clasificacion); res.json(e.enlace ? { enlace: e.enlace } : { nombre: e.archivo_nombre, mime: e.archivo_mime, datos: e.archivo_datos });
  });
  app.post('/api/lic/evidencias', need('lic_evidencias', 'c'), (req, res) => {
    const b = req.body || {}, fail = (m, code = 400) => rechazar(req, res, 'evidencia', txt(b.titulo, 60) || '(sin título)', 'Registro de evidencia', m, code);
    const titulo = txt(b.titulo, 150), tipo = txt(b.tipo, 20), ver = txt(b.version, 20) || '1.0', clasif = txt(b.clasificacion, 20) || 'Interna';
    if (titulo.length < 3) return fail('El título es obligatorio (mínimo 3 caracteres).'); if (!EVID_TIPOS.includes(tipo)) return fail('Selecciona el tipo de evidencia.'); if (!CLASIF.includes(clasif)) return fail('Selecciona la clasificación de acceso.');
    if (tipo === 'Contrato' && clasif === 'Pública') return fail('Un contrato no puede clasificarse como Pública.');
    const sw = b.componente ? getSw(b.componente) : null, adq = b.licencia_adquirida ? db.prepare('SELECT id FROM lic_adquiridas WHERE codigo=?').get(cod(b.licencia_adquirida)) : null, py = b.proyecto ? db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(cod(b.proyecto)) : null;
    if ((b.componente && !sw) || (b.licencia_adquirida && !adq) || (b.proyecto && !py)) return fail('El componente, la licencia adquirida o el proyecto indicado no existe.');
    if (!sw && !adq && !py) return fail('Relaciona la evidencia con un componente, una licencia adquirida o un proyecto.');
    let enlace = null, nombre = null, mime = null, datos = null;
    if (b.enlace) { enlace = txt(b.enlace, 400); if (!urlOk(enlace)) return fail('El enlace debe ser una URL http o https válida.'); }
    else if (b.archivo) {
      nombre = txt(b.archivo_nombre, 100).replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, '_'); const ext = (nombre.split('.').pop() || '').toLowerCase(); mime = MIMES[ext];
      if (!nombre || !mime) return fail('Solo se admiten archivos PDF, PNG, JPG o TXT.');
      const m = /^data:([\w\/+.-]+);base64,([A-Za-z0-9+\/=]+)$/.exec(String(b.archivo)); if (!m || m[1] !== mime) return fail('El contenido del archivo no coincide con su tipo.'); if (m[2].length > 280000) return fail('El archivo no puede superar los 200 KB.');
      const buf = Buffer.from(m[2], 'base64'); const ok = mime === 'application/pdf' ? buf.slice(0, 4).toString() === '%PDF' : mime === 'image/png' ? buf[0] === 0x89 && buf[1] === 0x50 : mime === 'image/jpeg' ? buf[0] === 0xFF && buf[1] === 0xD8 : !buf.includes(0);
      if (!ok) return fail('El archivo está dañado o su contenido no corresponde a su extensión.'); datos = String(b.archivo);
    } else return fail('Adjunta un archivo (PDF, PNG, JPG o TXT) o indica un enlace.');
    const codigo = siguiente('lic_evidencias', 'EVD-');
    db.prepare('INSERT INTO lic_evidencias(codigo,titulo,tipo,enlace,archivo_nombre,archivo_mime,archivo_datos,version,autor_id,fecha,software_id,adquirida_id,proyecto_id,clasificacion) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(codigo, titulo, tipo, enlace, nombre, mime, datos, ver, req.u.id, now(), sw ? sw.id : null, adq ? adq.id : null, py ? py.id : null, clasif);
    bit(req, 'evidencia', codigo, 'Evidencia registrada', 'Exitoso', null, { titulo, tipo, clasificacion: clasif, enlace: !!enlace }, ''); res.json({ ok: true, codigo });
  });
  app.put('/api/lic/evidencias/:codigo', need('lic_evidencias', 'u'), (req, res) => {
    const e = db.prepare('SELECT * FROM lic_evidencias WHERE codigo=?').get(cod(req.params.codigo)); if (!e) return bad(res, 'Evidencia no encontrada.', 404); const b = req.body || {}, o = {};
    if (b.titulo !== undefined) { o.titulo = txt(b.titulo, 150); if (o.titulo.length < 3) return bad(res, 'El título es obligatorio.'); }
    if (b.clasificacion !== undefined) { if (!CLASIF.includes(b.clasificacion)) return bad(res, 'Clasificación no válida.'); if (e.tipo === 'Contrato' && b.clasificacion === 'Pública') return bad(res, 'Un contrato no puede clasificarse como Pública.'); o.clasificacion = b.clasificacion; }
    if (b.version !== undefined) o.version = txt(b.version, 20) || e.version; if (!Object.keys(o).length) return bad(res, 'No hay cambios que guardar.');
    const ks = Object.keys(o); db.prepare(`UPDATE lic_evidencias SET ${ks.map((k) => k + '=?').join(',')} WHERE id=?`).run(...ks.map((k) => o[k]), e.id); bit(req, 'evidencia', e.codigo, 'Evidencia modificada', 'Exitoso', Object.fromEntries(ks.map((k) => [k, e[k]])), o, ''); res.json({ ok: true });
  });
  app.delete('/api/lic/evidencias/:codigo', need('lic_evidencias', 'd'), (req, res) => {
    const e = db.prepare('SELECT * FROM lic_evidencias WHERE codigo=?').get(cod(req.params.codigo)); if (!e) return bad(res, 'Evidencia no encontrada.', 404);
    db.prepare('DELETE FROM lic_evidencias WHERE id=?').run(e.id); bit(req, 'evidencia', e.codigo, 'Evidencia eliminada', 'Exitoso', { titulo: e.titulo }, null, ''); res.json({ ok: true });
  });

  /* ====================== HU-4.8 Reportes ====================== */
  const REPORTES = {
    vencimientos: 'Vencimientos de licencias', disponibilidad: 'Licencias asignadas y disponibles', uso: 'Uso de licencias (asignaciones)', 'tipo-licencia': 'Catálogo de licencias por tipo',
    inventario: 'Inventario de software por proyecto y licencia', 'sin-licencia': 'Componentes sin licencia confirmada', revisiones: 'Revisiones de cumplimiento pendientes' };
  function reporte(tipo, q, req) {
    const corte = fechaOk(q.corte) || hoy(), fil = [], t = REPORTES[tipo], f = (k, v) => v && fil.push(`${k}: ${v}`);
    let columnas, filas, resumen;
    const adqs = () => {
      let it = db.prepare(ADQ_SQL + ' ORDER BY a.fecha_vencimiento IS NULL, a.fecha_vencimiento, a.codigo').all().map((x) => ADQ(x, req, corte));
      if (q.proveedor) { it = it.filter((x) => x.proveedor_codigo === cod(q.proveedor)); f('Proveedor', cod(q.proveedor)); }
      if (q.proyecto) { it = it.filter((x) => x.proyecto && x.proyecto.codigo === cod(q.proyecto)); f('Proyecto', cod(q.proyecto)); }
      if (q.estado) { it = it.filter((x) => x.estado === q.estado); f('Estado', q.estado); }
      if (q.desde) { const d = fechaOk(q.desde); if (d) { it = it.filter((x) => x.fecha_vencimiento && x.fecha_vencimiento >= d); f('Vence desde', d); } }
      if (q.hasta) { const d = fechaOk(q.hasta); if (d) { it = it.filter((x) => x.fecha_vencimiento && x.fecha_vencimiento <= d); f('Vence hasta', d); } }
      if (+q.dias > 0) { it = it.filter((x) => x.dias_restantes !== null && x.dias_restantes >= 0 && x.dias_restantes <= +q.dias); f('Vencen en los próximos', q.dias + ' días'); }
      return it;
    };
    const cnt = (it) => ['Vigente', 'Por vencer', 'Vencida', 'Sin vencimiento'].map((e) => [`Licencias ${e.toLowerCase()}`, it.filter((x) => x.estado === e).length]);
    if (tipo === 'vencimientos' || tipo === 'disponibilidad') {
      const it = adqs(); columnas = ['Código', 'Producto', 'Proveedor', 'Modalidad', 'Adquiridas', 'Asignadas', 'Disponibles', 'Vencimiento', 'Días restantes', 'Estado', 'Proyecto'];
      filas = it.map((x) => [x.codigo, x.producto + (x.edicion ? ' ' + x.edicion : ''), x.proveedor, x.modalidad, x.limitada ? x.cantidad : 'Sin límite', x.asignadas, x.limitada ? x.disponibles : 'Sin límite', x.fecha_vencimiento || 'Sin vencimiento', x.dias_restantes === null ? '' : x.dias_restantes, x.estado, x.proyecto ? x.proyecto.nombre : '']);
      const lim = it.filter((x) => x.limitada); resumen = [['Licencias en el reporte', it.length], ...cnt(it), ['Unidades adquiridas (con límite)', lim.reduce((s, x) => s + x.cantidad, 0)], ['Unidades asignadas', lim.reduce((s, x) => s + x.asignadas, 0)], ['Unidades disponibles', lim.reduce((s, x) => s + x.disponibles, 0)]];
    } else if (tipo === 'uso') {
      const est = ['Activa', 'Liberada'].includes(q.estado) ? q.estado : null; f('Estado de la asignación', est);
      const w = [], a = []; if (est) { w.push('g.estado=?'); a.push(est); } if (q.proveedor) { w.push('p.codigo=?'); a.push(cod(q.proveedor)); f('Proveedor', cod(q.proveedor)); } if (q.proyecto) { w.push('py.codigo=?'); a.push(cod(q.proyecto)); f('Proyecto', cod(q.proyecto)); }
      const it = db.prepare(`SELECT g.*, a.codigo, a.producto, p.nombre proveedor, u.nombre responsable FROM lic_asignaciones g JOIN lic_adquiridas a ON a.id=g.adquirida_id JOIN proveedores p ON p.id=a.proveedor_id LEFT JOIN proyectos py ON py.id=a.proyecto_id LEFT JOIN usuarios u ON u.id=g.responsable_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY a.codigo, g.id`).all(...a);
      columnas = ['Licencia', 'Producto', 'Proveedor', 'Tipo de destino', 'Destino', 'Cantidad', 'Fecha', 'Responsable', 'Estado', 'Liberación'];
      filas = it.map((g) => [g.codigo, g.producto, g.proveedor, g.destino_tipo, g.destino_nombre, g.cantidad, g.fecha_asignacion, g.responsable || '', g.estado, g.fecha_liberacion || '']);
      resumen = [['Asignaciones en el reporte', it.length], ['Activas', it.filter((g) => g.estado === 'Activa').length], ['Liberadas', it.filter((g) => g.estado === 'Liberada').length], ['Unidades activas', it.filter((g) => g.estado === 'Activa').reduce((s, g) => s + g.cantidad, 0)]];
    } else if (tipo === 'tipo-licencia') {
      const w = [], a = []; if (TIPOS_LIC[q.tipo]) { w.push('l.tipo=?'); a.push(q.tipo); f('Tipo', q.tipo); } if (q.categoria) { w.push('l.categoria=?'); a.push(txt(q.categoria, 40)); f('Categoría', q.categoria); }
      const it = db.prepare(`SELECT l.*, (SELECT COUNT(*) FROM lic_software s WHERE s.licencia_id=l.id AND s.activo=1) componentes FROM lic_catalogo l WHERE l.activo=1 ${w.length ? 'AND ' + w.join(' AND ') : ''} ORDER BY l.tipo, l.categoria, l.nombre`).all(...a);
      columnas = ['Código', 'Licencia', 'Versión', 'Tipo', 'Categoría', 'Estado de revisión', 'Verificada', 'Componentes']; filas = it.map((l) => [l.codigo, l.nombre, l.version, l.tipo, l.categoria, l.estado_revision, l.fecha_verificacion, l.componentes]);
      resumen = [['Licencias en el reporte', it.length], ['Open Source', it.filter((l) => l.tipo === 'Open Source').length], ['Propietarias', it.filter((l) => l.tipo === 'Propietaria').length], ['Componentes cubiertos', it.reduce((s, l) => s + l.componentes, 0)]];
    } else {
      const w = ['s.activo=1'], a = []; if (q.proyecto) { w.push('p.codigo=?'); a.push(cod(q.proyecto)); f('Proyecto', cod(q.proyecto)); } if (q.licencia) { w.push('l.codigo=?'); a.push(cod(q.licencia)); f('Licencia', cod(q.licencia)); }
      let it = db.prepare(`${SW_SQL} WHERE ${w.join(' AND ')} ORDER BY p.nombre, s.nombre`).all(...a).map(SW);
      if (tipo === 'sin-licencia') it = it.filter((s) => s.sin_licencia_confirmada); if (tipo === 'revisiones') it = it.filter((s) => s.revision !== 'Revisado');
      columnas = ['Código', 'Componente', 'Versión', 'Tipo', 'Proyecto', 'Licencia', 'Revisión', 'Incompatibilidad potencial', 'Responsable', 'Incorporación'];
      filas = it.map((s) => [s.codigo, s.nombre, s.version, s.tipo, s.proyecto ? s.proyecto.nombre : '', s.licencia ? s.licencia.nombre : 'Pendiente de confirmar', s.revision, s.incompatibilidad ? 'Sí (revisión humana)' : 'No', s.responsable || '', s.fecha_incorporacion]);
      resumen = [['Componentes en el reporte', it.length], ['Sin licencia confirmada', it.filter((s) => s.sin_licencia_confirmada).length], ['Con revisión pendiente o en curso', it.filter((s) => s.revision !== 'Revisado').length], ['Con incompatibilidad potencial', it.filter((s) => s.incompatibilidad).length]];
    }
    const d = new Date(); const gen = `${hoy()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return { tipo, titulo: t, fecha_generacion: gen, fecha_corte: corte, filtros: fil.length ? fil.join('; ') : 'Sin filtros', columnas, filas, resumen, hoja: t };
  }
  app.get('/api/lic/reportes/:tipo', need('lic_reportes', 'r'), (req, res) => {
    const tipo = req.params.tipo; if (!REPORTES[tipo]) return bad(res, 'Tipo de reporte no válido.', 404);
    const r = reporte(tipo, req.query, req), fm = txt(req.query.formato, 10);
    if (!fm || fm === 'json') return res.json({ ...r, tipos: REPORTES });
    if (!['csv', 'xlsx', 'pdf'].includes(fm)) return bad(res, 'Formato de exportación no válido (csv, xlsx o pdf).');
    if (!puede(req, 'lic_reportes', 'c')) return rechazar(req, res, 'reporte_licencias', tipo, 'Exportación de reporte', 'Tu rol puede consultar reportes pero no exportarlos.', 403);
    const base = `licencias-${tipo}-${hoy()}`; bit(req, 'reporte_licencias', tipo, 'Reporte exportado', 'Exitoso', null, { formato: fm, filas: r.filas.length, filtros: r.filtros }, '');
    if (fm === 'csv') return res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.csv"` }).send(exportar.csv(r));
    if (fm === 'xlsx') return res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${base}.xlsx"` }).send(exportar.xlsx(r));
    return res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${base}.pdf"` }).send(exportar.pdf(r));
  });
  app.get('/api/lic/resumen', auth, (req, res) => {
    if (!puede(req, 'lic_adquiridas', 'r') && !puede(req, 'negocios', 'r') && !puede(req, 'lic_catalogo', 'r')) return bad(res, 'No tienes permiso para consultar este resumen.', 403);
    const adq = db.prepare(ADQ_SQL + ' WHERE a.activo=1').all().map((x) => ADQ(x, req)), lim = adq.filter((x) => x.limitada), sw = db.prepare(SW_SQL + ' WHERE s.activo=1').all().map(SW);
    res.json({ licencias_catalogo: db.prepare('SELECT COUNT(*) n FROM lic_catalogo WHERE activo=1').get().n, software: sw.length, adquiridas: adq.length, vigentes: adq.filter((x) => ['Vigente', 'Sin vencimiento', 'Por vencer'].includes(x.estado)).length,
      por_vencer: adq.filter((x) => x.estado === 'Por vencer').length, vencidas: adq.filter((x) => x.estado === 'Vencida').length, unidades_adquiridas: lim.reduce((s, x) => s + x.cantidad, 0), unidades_asignadas: lim.reduce((s, x) => s + x.asignadas, 0),
      unidades_disponibles: lim.reduce((s, x) => s + x.disponibles, 0), sin_licencia: sw.filter((s) => s.sin_licencia_confirmada).length, revisiones_pendientes: sw.filter((s) => s.revision !== 'Revisado').length,
      alertas_pendientes: db.prepare("SELECT COUNT(*) n FROM lic_alertas WHERE estado='Pendiente'").get().n });
  });
  return { generarAlertas, reporte };
};
