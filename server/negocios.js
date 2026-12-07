// Épica 4 – Gestión de negocios: proyectos e iniciativas, productos y servicios, catálogo ODS e indicadores medibles.
// Regla clave: el avance de un indicador sale únicamente de mediciones con fuente (o de cálculos sobre datos reales del sistema);
// asociar un ODS a un proyecto nunca implica que se cumpla.
const ESTADOS_PROY = ['Planificado', 'Activo', 'Pausado', 'Finalizado', 'Cancelado'];
const TIPOS_PROY = ['Negocio', 'Iniciativa', 'Proyecto'];
const ESTADOS_PS = ['En desarrollo', 'Activo', 'Suspendido', 'Retirado'];
const DIMENSIONES = ['Económico', 'Social', 'Ambiental'];
const TRANS = { Planificado: ['Activo', 'Cancelado'], Activo: ['Pausado', 'Finalizado', 'Cancelado'], Pausado: ['Activo', 'Cancelado'], Finalizado: [], Cancelado: [] };

module.exports = function registrar(app, c) {
  const { db, need, auth, bad, txt, now } = c;
  const js = (o) => (o ? JSON.stringify(o) : null);
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fechaOk = (v) => { v = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v ? v : null; };
  const siguiente = (tabla, pref) => pref + String(db.prepare(`SELECT COALESCE(MAX(id),0)+1 n FROM ${tabla}`).get().n).padStart(4, '0');
  const cod = (v) => txt(v, 20).toUpperCase();
  const r2 = (x) => Math.round(x * 100) / 100;
  const puede = (req, m, a) => !!(req.u && req.u.perms && req.u.perms[m] && req.u.perms[m][a]);
  function bit(req, entidad, ref, accion, resultado, antes, despues, detalle) {
    db.prepare('INSERT INTO bitacora(fecha,actor_id,actor,entidad,entidad_id,operacion,accion,resultado,antes,despues,detalle) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(now(), req.u ? req.u.id : null, req.u ? req.u.correo : 'sistema', entidad, String(ref), String(ref), accion, resultado || 'Exitoso', js(antes), js(despues), detalle || '');
  }
  const rechazar = (req, res, entidad, ref, accion, msg, code = 400, extra) => { bit(req, entidad, ref, accion, 'Rechazado', null, null, msg); return res.status(code).json({ error: msg, ...(extra || {}) }); };
  const usuarioOk = (id) => !!db.prepare("SELECT 1 FROM usuarios WHERE id=? AND estado='Activo'").get(id);

  /* ---------- indicadores: valores reales ---------- */
  const FORMULAS = {
    reportes_total: { descripcion: 'Reportes ciudadanos reales (se excluye el reporte de ejemplo)', calc: () => db.prepare('SELECT COUNT(*) n FROM reportes WHERE ejemplo=0').get().n },
    ops_completadas: { descripcion: 'Operaciones con estado Completada', calc: () => db.prepare("SELECT COUNT(*) n FROM operaciones WHERE estado='Completada'").get().n },
    sol_entregadas: { descripcion: 'Solicitudes logísticas Entregada o Cerrada', calc: () => db.prepare("SELECT COUNT(*) n FROM solicitudes WHERE estado IN ('Entregada','Cerrada')").get().n },
    sw_confirmados_pct: { descripcion: 'Componentes activos con licencia confirmada / componentes activos × 100', calc: () => { const t = db.prepare('SELECT COUNT(*) n FROM lic_software WHERE activo=1').get().n; return t ? r2(db.prepare('SELECT COUNT(*) n FROM lic_software WHERE activo=1 AND licencia_id IS NOT NULL AND licencia_pendiente=0').get().n * 100 / t) : 0; } },
  };
  function IND(i) {
    let actual = null, fecha = null, n = 0;
    if (i.origen === 'sistema') { actual = FORMULAS[i.formula] ? FORMULAS[i.formula].calc() : null; fecha = hoy(); n = 1; }
    else { const m = db.prepare('SELECT valor, fecha FROM indicador_mediciones WHERE indicador_id=? ORDER BY fecha DESC, id DESC LIMIT 1').get(i.id); n = db.prepare('SELECT COUNT(*) n FROM indicador_mediciones WHERE indicador_id=?').get(i.id).n; if (m) { actual = m.valor; fecha = m.fecha; } }
    const span = i.meta - i.valor_inicial; let progreso = null;
    if (actual !== null && span !== 0) progreso = Math.max(0, Math.min(100, r2((actual - i.valor_inicial) * 100 / span)));
    return { codigo: i.codigo, nombre: i.nombre, descripcion: i.descripcion, ods: { id: i.ods_id, nombre: i.ods_nombre }, proyecto: { codigo: i.proy_codigo, nombre: i.proy_nombre }, dimension: i.dimension, unidad: i.unidad,
      valor_inicial: i.valor_inicial, meta: i.meta, valor_actual: actual, fecha_medicion: fecha, mediciones: n, progreso, fuente: i.fuente, origen: i.origen, formula: i.formula ? FORMULAS[i.formula] && FORMULAS[i.formula].descripcion : null,
      responsable: i.responsable, estado: actual === null ? 'Sin mediciones' : progreso >= 100 ? 'Meta alcanzada' : progreso > 0 ? 'En progreso' : 'Sin avance', ejemplo: !!i.ejemplo };
  }
  const IND_SQL = `SELECT i.*, o.nombre ods_nombre, p.codigo proy_codigo, p.nombre proy_nombre, u.nombre responsable FROM indicadores_ods i JOIN ods_catalogo o ON o.id=i.ods_id JOIN proyectos p ON p.id=i.proyecto_id LEFT JOIN usuarios u ON u.id=i.responsable_id`;

  /* ---------- proyectos ---------- */
  const PRY = (p) => ({ codigo: p.codigo, nombre: p.nombre, tipo: p.tipo, descripcion: p.descripcion, area: p.area, responsable: p.responsable, responsable_id: p.responsable_id, fecha_inicio: p.fecha_inicio, fecha_fin_prevista: p.fecha_fin_prevista,
    objetivos: p.objetivos, estado: p.estado, ejemplo: !!p.ejemplo, atrasado: ['Planificado', 'Activo', 'Pausado'].includes(p.estado) && p.fecha_fin_prevista < hoy(),
    ods: db.prepare('SELECT o.id, o.nombre FROM proyecto_ods po JOIN ods_catalogo o ON o.id=po.ods_id WHERE po.proyecto_id=? ORDER BY o.id').all(p.id),
    productos: db.prepare('SELECT COUNT(*) n FROM productos_servicios WHERE proyecto_id=?').get(p.id).n, indicadores: db.prepare('SELECT COUNT(*) n FROM indicadores_ods WHERE proyecto_id=?').get(p.id).n, componentes: db.prepare('SELECT COUNT(*) n FROM lic_software WHERE proyecto_id=? AND activo=1').get(p.id).n });
  const PRY_SQL = 'SELECT p.*, u.nombre responsable FROM proyectos p LEFT JOIN usuarios u ON u.id=p.responsable_id';
  const getPry = (codigo) => db.prepare(PRY_SQL + ' WHERE p.codigo=?').get(cod(codigo));
  function resolverPry(b, parcial, actual) {
    const o = {}, e = [];
    if (b.nombre !== undefined || !parcial) { o.nombre = txt(b.nombre, 120); if (o.nombre.length < 3) e.push('El nombre es obligatorio (mínimo 3 caracteres).'); }
    if (b.tipo !== undefined || !parcial) { o.tipo = txt(b.tipo, 20) || 'Proyecto'; if (!TIPOS_PROY.includes(o.tipo)) e.push('El tipo debe ser Negocio, Iniciativa o Proyecto.'); }
    if (b.descripcion !== undefined || !parcial) { o.descripcion = txt(b.descripcion, 800); if (o.descripcion.length < 10) e.push('La descripción es obligatoria (mínimo 10 caracteres).'); }
    if (b.area !== undefined || !parcial) { o.area = txt(b.area, 80); if (!o.area) e.push('El área es obligatoria.'); }
    if (b.objetivos !== undefined || !parcial) { o.objetivos = txt(b.objetivos, 800); if (o.objetivos.length < 5) e.push('Registra al menos un objetivo.'); }
    if (b.responsable_id !== undefined || !parcial) { const id = +b.responsable_id; if (!id || !usuarioOk(id)) e.push('Selecciona un responsable activo.'); else o.responsable_id = id; }
    if (b.fecha_inicio !== undefined || !parcial) { o.fecha_inicio = fechaOk(b.fecha_inicio); if (!o.fecha_inicio) e.push('La fecha de inicio es obligatoria (AAAA-MM-DD).'); }
    if (b.fecha_fin_prevista !== undefined || !parcial) { o.fecha_fin_prevista = fechaOk(b.fecha_fin_prevista); if (!o.fecha_fin_prevista) e.push('La fecha prevista de finalización es obligatoria (AAAA-MM-DD).'); }
    const fi = o.fecha_inicio || (actual && actual.fecha_inicio), ff = o.fecha_fin_prevista || (actual && actual.fecha_fin_prevista); if (fi && ff && ff < fi) e.push('La fecha de finalización no puede ser anterior a la fecha de inicio.');
    if (b.estado !== undefined) { o.estado = txt(b.estado, 20); if (!ESTADOS_PROY.includes(o.estado)) e.push('Estado no válido.'); else if (actual && o.estado !== actual.estado && !TRANS[actual.estado].includes(o.estado)) e.push(`No se puede pasar de ${actual.estado} a ${o.estado}. Permitido: ${TRANS[actual.estado].join(', ') || 'ninguno (estado final)'}.`); }
    if (b.ods !== undefined) { const l = [...new Set((Array.isArray(b.ods) ? b.ods : []).map(Number))]; if (l.some((n) => !Number.isInteger(n) || n < 1 || n > 17)) e.push('Los ODS deben ser números entre 1 y 17.'); else o._ods = l; }
    return { o, e };
  }
  app.get('/api/negocios/proyectos', need('negocios', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(p.codigo LIKE ? OR p.nombre LIKE ?)'); a.push(l, l); } if (ESTADOS_PROY.includes(q.estado)) { w.push('p.estado=?'); a.push(q.estado); }
    if (TIPOS_PROY.includes(q.tipo)) { w.push('p.tipo=?'); a.push(q.tipo); } if (+q.ods) { w.push('EXISTS(SELECT 1 FROM proyecto_ods po WHERE po.proyecto_id=p.id AND po.ods_id=?)'); a.push(+q.ods); }
    res.json({ items: db.prepare(`${PRY_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY p.codigo`).all(...a).map(PRY), estados: ESTADOS_PROY, tipos: TIPOS_PROY, ods: db.prepare('SELECT id, nombre FROM ods_catalogo ORDER BY id').all(),
      responsables: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all(), transiciones: TRANS });
  });
  app.get('/api/negocios/proyectos/:codigo', need('negocios', 'r'), (req, res) => {
    const p = getPry(req.params.codigo); if (!p) return bad(res, 'Proyecto no encontrado.', 404);
    res.json({ ...PRY(p), productos_servicios: db.prepare('SELECT codigo, nombre, tipo, estado FROM productos_servicios WHERE proyecto_id=? ORDER BY codigo').all(p.id), indicadores_detalle: db.prepare(IND_SQL + ' WHERE i.proyecto_id=? ORDER BY i.codigo').all(p.id).map(IND),
      software: db.prepare('SELECT codigo, nombre, version FROM lic_software WHERE proyecto_id=? AND activo=1 ORDER BY nombre').all(p.id), licencias_adquiridas: db.prepare('SELECT codigo, producto FROM lic_adquiridas WHERE proyecto_id=? AND activo=1').all(p.id),
      historial: db.prepare("SELECT fecha, actor, accion, resultado, detalle FROM bitacora WHERE entidad='proyecto' AND entidad_id=? ORDER BY id DESC LIMIT 30").all(p.codigo) });
  });
  app.post('/api/negocios/proyectos', need('negocios', 'c'), (req, res) => {
    const { o, e } = resolverPry(req.body || {}, false); if (e.length) return rechazar(req, res, 'proyecto', o.nombre || '(sin nombre)', 'Alta de proyecto', e.join(' '));
    if (db.prepare('SELECT 1 FROM proyectos WHERE nombre=? COLLATE NOCASE').get(o.nombre)) return rechazar(req, res, 'proyecto', o.nombre, 'Alta de proyecto', 'Ya existe un proyecto con ese nombre.', 409);
    const t = now(), codigo = siguiente('proyectos', 'PRY-');
    db.transaction(() => { db.prepare('INSERT INTO proyectos(codigo,nombre,tipo,descripcion,area,responsable_id,fecha_inicio,fecha_fin_prevista,objetivos,estado,creado_por,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(codigo, o.nombre, o.tipo, o.descripcion, o.area, o.responsable_id, o.fecha_inicio, o.fecha_fin_prevista, o.objetivos, 'Planificado', req.u.id, t, t);
      const id = db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(codigo).id; (o._ods || []).forEach((n) => db.prepare('INSERT OR IGNORE INTO proyecto_ods(proyecto_id,ods_id) VALUES(?,?)').run(id, n)); })();
    bit(req, 'proyecto', codigo, 'Proyecto creado', 'Exitoso', null, { nombre: o.nombre, tipo: o.tipo, ods: o._ods || [] }, ''); res.json({ ok: true, codigo });
  });
  app.put('/api/negocios/proyectos/:codigo', need('negocios', 'u'), (req, res) => {
    const p = getPry(req.params.codigo); if (!p) return bad(res, 'Proyecto no encontrado.', 404); const b = req.body || {};
    if (['Finalizado', 'Cancelado'].includes(p.estado)) return rechazar(req, res, 'proyecto', p.codigo, 'Modificación de proyecto', `El proyecto está ${p.estado.toLowerCase()} y no se puede modificar.`, 409);
    const { o, e } = resolverPry(b, true, p); if (e.length) return rechazar(req, res, 'proyecto', p.codigo, 'Modificación de proyecto', e.join(' '));
    const ods = o._ods; delete o._ods; if (!Object.keys(o).length && !ods) return bad(res, 'No hay cambios que guardar.');
    if (o.nombre !== undefined && db.prepare('SELECT 1 FROM proyectos WHERE nombre=? COLLATE NOCASE AND id!=?').get(o.nombre, p.id)) return rechazar(req, res, 'proyecto', p.codigo, 'Modificación de proyecto', 'Ya existe un proyecto con ese nombre.', 409);
    if (ods) { const quitados = db.prepare('SELECT ods_id FROM proyecto_ods WHERE proyecto_id=?').all(p.id).map((x) => x.ods_id).filter((n) => !ods.includes(n)).filter((n) => db.prepare('SELECT 1 FROM indicadores_ods WHERE proyecto_id=? AND ods_id=?').get(p.id, n));
      if (quitados.length) return rechazar(req, res, 'proyecto', p.codigo, 'Modificación de proyecto', `No se pueden quitar los ODS ${quitados.join(', ')}: tienen indicadores asociados.`, 409); }
    db.transaction(() => { const ks = Object.keys(o); if (ks.length) db.prepare(`UPDATE proyectos SET ${ks.map((k) => k + '=?').join(',')}, actualizado=? WHERE id=?`).run(...ks.map((k) => o[k]), now(), p.id);
      if (ods) { db.prepare('DELETE FROM proyecto_ods WHERE proyecto_id=?').run(p.id); ods.forEach((n) => db.prepare('INSERT INTO proyecto_ods(proyecto_id,ods_id) VALUES(?,?)').run(p.id, n)); } })();
    bit(req, 'proyecto', p.codigo, o.estado && o.estado !== p.estado ? `Estado: ${p.estado} → ${o.estado}` : 'Proyecto modificado', 'Exitoso', Object.fromEntries(Object.keys(o).map((k) => [k, p[k]])), { ...o, ...(ods ? { ods } : {}) }, ''); res.json({ ok: true });
  });
  app.delete('/api/negocios/proyectos/:codigo', need('negocios', 'd'), (req, res) => {
    const p = getPry(req.params.codigo); if (!p) return bad(res, 'Proyecto no encontrado.', 404);
    const dep = PRY(p); if (dep.productos || dep.indicadores || dep.componentes) return rechazar(req, res, 'proyecto', p.codigo, 'Eliminación de proyecto', `No se puede eliminar: tiene ${dep.productos} producto(s)/servicio(s), ${dep.indicadores} indicador(es) y ${dep.componentes} componente(s) de software. Puedes cancelarlo.`, 409);
    db.prepare('DELETE FROM proyectos WHERE id=?').run(p.id); bit(req, 'proyecto', p.codigo, 'Proyecto eliminado', 'Exitoso', { nombre: p.nombre }, null, ''); res.json({ ok: true });
  });

  /* ---------- productos y servicios ---------- */
  const PS_SQL = 'SELECT s.*, p.codigo proy_codigo, p.nombre proy_nombre, u.nombre responsable FROM productos_servicios s LEFT JOIN proyectos p ON p.id=s.proyecto_id LEFT JOIN usuarios u ON u.id=s.responsable_id';
  const PS = (s) => ({ codigo: s.codigo, nombre: s.nombre, tipo: s.tipo, clasificacion: s.clasificacion, descripcion: s.descripcion, estado: s.estado, proyecto: s.proy_codigo ? { codigo: s.proy_codigo, nombre: s.proy_nombre } : null, responsable: s.responsable, responsable_id: s.responsable_id, ejemplo: !!s.ejemplo });
  function resolverPS(b, parcial) {
    const o = {}, e = [];
    if (b.nombre !== undefined || !parcial) { o.nombre = txt(b.nombre, 120); if (o.nombre.length < 3) e.push('El nombre es obligatorio (mínimo 3 caracteres).'); }
    if (b.tipo !== undefined || !parcial) { o.tipo = txt(b.tipo, 12); if (!['Producto', 'Servicio'].includes(o.tipo)) e.push('Indica si es Producto o Servicio.'); }
    if (b.clasificacion !== undefined || !parcial) { o.clasificacion = txt(b.clasificacion, 60); if (!o.clasificacion) e.push('La clasificación es obligatoria.'); }
    if (b.descripcion !== undefined) o.descripcion = txt(b.descripcion, 600);
    if (b.estado !== undefined) { o.estado = txt(b.estado, 20); if (!ESTADOS_PS.includes(o.estado)) e.push('Estado no válido.'); }
    if (b.proyecto !== undefined || !parcial) { const cp = cod(b.proyecto); if (!cp) e.push('Asocia el producto o servicio a un proyecto.'); else { const p = db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(cp); if (!p) e.push('El proyecto indicado no existe.'); else o.proyecto_id = p.id; } }
    if (b.responsable_id !== undefined || !parcial) { const id = +b.responsable_id; if (!id || !usuarioOk(id)) e.push('Selecciona un responsable activo.'); else o.responsable_id = id; }
    return { o, e };
  }
  app.get('/api/negocios/productos', need('negocios', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(s.codigo LIKE ? OR s.nombre LIKE ?)'); a.push(l, l); } if (['Producto', 'Servicio'].includes(q.tipo)) { w.push('s.tipo=?'); a.push(q.tipo); }
    if (ESTADOS_PS.includes(q.estado)) { w.push('s.estado=?'); a.push(q.estado); } if (q.proyecto) { w.push('p.codigo=?'); a.push(cod(q.proyecto)); }
    res.json({ items: db.prepare(`${PS_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY s.codigo`).all(...a).map(PS), estados: ESTADOS_PS, proyectos: db.prepare('SELECT codigo, nombre FROM proyectos ORDER BY nombre').all(), responsables: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all() });
  });
  app.get('/api/negocios/productos/:codigo/historial', need('negocios', 'r'), (req, res) => {
    const s = db.prepare('SELECT codigo FROM productos_servicios WHERE codigo=?').get(cod(req.params.codigo)); if (!s) return bad(res, 'No encontrado.', 404);
    res.json({ items: db.prepare("SELECT fecha, actor, accion, resultado, antes, despues FROM bitacora WHERE entidad='producto' AND entidad_id=? ORDER BY id DESC").all(s.codigo) });
  });
  app.post('/api/negocios/productos', need('negocios', 'c'), (req, res) => {
    const { o, e } = resolverPS(req.body || {}, false); if (e.length) return rechazar(req, res, 'producto', o.nombre || '(sin nombre)', 'Alta de producto o servicio', e.join(' '));
    if (db.prepare('SELECT 1 FROM productos_servicios WHERE nombre=? COLLATE NOCASE AND proyecto_id=?').get(o.nombre, o.proyecto_id)) return rechazar(req, res, 'producto', o.nombre, 'Alta de producto o servicio', 'Ya existe un producto o servicio con ese nombre en el proyecto.', 409);
    const t = now(), codigo = siguiente('productos_servicios', 'PS-');
    db.prepare('INSERT INTO productos_servicios(codigo,nombre,tipo,clasificacion,descripcion,proyecto_id,responsable_id,estado,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?)').run(codigo, o.nombre, o.tipo, o.clasificacion, o.descripcion || '', o.proyecto_id, o.responsable_id, o.estado || 'En desarrollo', t, t);
    bit(req, 'producto', codigo, 'Producto o servicio registrado', 'Exitoso', null, { nombre: o.nombre, tipo: o.tipo, estado: o.estado || 'En desarrollo' }, ''); res.json({ ok: true, codigo });
  });
  app.put('/api/negocios/productos/:codigo', need('negocios', 'u'), (req, res) => {
    const s = db.prepare('SELECT * FROM productos_servicios WHERE codigo=?').get(cod(req.params.codigo)); if (!s) return bad(res, 'No encontrado.', 404);
    const { o, e } = resolverPS(req.body || {}, true); if (e.length) return rechazar(req, res, 'producto', s.codigo, 'Modificación de producto o servicio', e.join(' ')); if (!Object.keys(o).length) return bad(res, 'No hay cambios que guardar.');
    if (s.estado === 'Retirado' && o.estado === undefined) return rechazar(req, res, 'producto', s.codigo, 'Modificación de producto o servicio', 'Un producto retirado solo puede reactivarse cambiando su estado.', 409);
    const ks = Object.keys(o); db.prepare(`UPDATE productos_servicios SET ${ks.map((k) => k + '=?').join(',')}, actualizado=? WHERE id=?`).run(...ks.map((k) => o[k]), now(), s.id);
    bit(req, 'producto', s.codigo, o.estado && o.estado !== s.estado ? `Estado: ${s.estado} → ${o.estado}` : 'Producto o servicio modificado', 'Exitoso', Object.fromEntries(ks.map((k) => [k, s[k]])), o, ''); res.json({ ok: true });
  });

  /* ---------- ODS e indicadores ---------- */
  app.get('/api/negocios/ods', need('negocios', 'r'), (req, res) => {
    const inds = db.prepare(IND_SQL).all().map(IND);
    res.json({ items: db.prepare('SELECT id, nombre, descripcion FROM ods_catalogo ORDER BY id').all().map((o) => {
      const ii = inds.filter((i) => i.ods.id === o.id), medibles = ii.filter((i) => i.progreso !== null);
      return { ...o, proyectos: db.prepare('SELECT p.codigo, p.nombre FROM proyecto_ods po JOIN proyectos p ON p.id=po.proyecto_id WHERE po.ods_id=? ORDER BY p.codigo').all(o.id), indicadores: ii.length, con_mediciones: medibles.length,
        avance_promedio: medibles.length ? r2(medibles.reduce((s, i) => s + i.progreso, 0) / medibles.length) : null }; }),
      aviso: 'Asociar un ODS a un proyecto no implica que se cumpla: el avance se calcula solo con mediciones o datos reales del sistema.' });
  });
  app.get('/api/negocios/indicadores', need('negocios', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (+q.ods) { w.push('i.ods_id=?'); a.push(+q.ods); } if (DIMENSIONES.includes(q.dimension)) { w.push('i.dimension=?'); a.push(q.dimension); } if (q.proyecto) { w.push('p.codigo=?'); a.push(cod(q.proyecto)); }
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(i.codigo LIKE ? OR i.nombre LIKE ?)'); a.push(l, l); }
    res.json({ items: db.prepare(`${IND_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY i.codigo`).all(...a).map(IND), dimensiones: DIMENSIONES, ods: db.prepare('SELECT id, nombre FROM ods_catalogo ORDER BY id').all(),
      proyectos: db.prepare('SELECT p.codigo, p.nombre, (SELECT group_concat(ods_id) FROM proyecto_ods WHERE proyecto_id=p.id) ods FROM proyectos p ORDER BY p.nombre').all().map((p) => ({ ...p, ods: p.ods ? p.ods.split(',').map(Number) : [] })),
      responsables: db.prepare("SELECT id, nombre FROM usuarios WHERE estado='Activo' ORDER BY nombre").all(), formulas: Object.fromEntries(Object.entries(FORMULAS).map(([k, v]) => [k, v.descripcion])) });
  });
  app.get('/api/negocios/indicadores/:codigo', need('negocios', 'r'), (req, res) => {
    const i = db.prepare(IND_SQL + ' WHERE i.codigo=?').get(cod(req.params.codigo)); if (!i) return bad(res, 'Indicador no encontrado.', 404);
    res.json({ ...IND(i), historial: db.prepare('SELECT m.valor, m.fecha, m.fuente, u.nombre usuario FROM indicador_mediciones m LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE m.indicador_id=? ORDER BY m.fecha DESC, m.id DESC').all(i.id) });
  });
  app.post('/api/negocios/indicadores', need('negocios', 'c'), (req, res) => {
    const b = req.body || {}, e = [], f = (m) => rechazar(req, res, 'indicador', txt(b.nombre, 60) || '(sin nombre)', 'Alta de indicador', m);
    const nombre = txt(b.nombre, 150), unidad = txt(b.unidad, 30), dim = txt(b.dimension, 15), fuente = txt(b.fuente, 200), desc = txt(b.descripcion, 400), ods = +b.ods_id, ini = Number(b.valor_inicial === '' || b.valor_inicial === undefined ? 0 : b.valor_inicial), meta = Number(b.meta);
    if (nombre.length < 3) e.push('El nombre es obligatorio.'); if (!unidad) e.push('La unidad de medida es obligatoria.'); if (!DIMENSIONES.includes(dim)) e.push('Selecciona la dimensión: Económico, Social o Ambiental.');
    if (!Number.isFinite(meta)) e.push('La meta debe ser un número.'); if (!Number.isFinite(ini)) e.push('El valor inicial debe ser un número.'); if (Number.isFinite(meta) && Number.isFinite(ini) && meta === ini) e.push('La meta debe ser distinta del valor inicial.');
    if (fuente.length < 3) e.push('Indica la fuente o evidencia del indicador.'); const py = db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(cod(b.proyecto)); if (!py) e.push('Selecciona el proyecto.');
    if (!(ods >= 1 && ods <= 17)) e.push('Selecciona el ODS relacionado.'); else if (py && !db.prepare('SELECT 1 FROM proyecto_ods WHERE proyecto_id=? AND ods_id=?').get(py.id, ods)) e.push(`El ODS ${ods} no está asociado al proyecto; asócialo primero en el proyecto.`);
    const resp = +b.responsable_id || req.u.id; if (!usuarioOk(resp)) e.push('El responsable indicado no existe.'); if (e.length) return f(e.join(' '));
    const codigo = siguiente('indicadores_ods', 'IND-');
    db.prepare("INSERT INTO indicadores_ods(codigo,nombre,descripcion,ods_id,proyecto_id,dimension,unidad,valor_inicial,meta,fuente,origen,responsable_id,creado) VALUES(?,?,?,?,?,?,?,?,?,?,'manual',?,?)").run(codigo, nombre, desc, ods, py.id, dim, unidad, ini, meta, fuente, resp, now());
    bit(req, 'indicador', codigo, 'Indicador creado', 'Exitoso', null, { nombre, ods, dimension: dim, meta }, ''); res.json({ ok: true, codigo });
  });
  app.post('/api/negocios/indicadores/:codigo/mediciones', need('negocios', 'u'), (req, res) => {
    const i = db.prepare('SELECT * FROM indicadores_ods WHERE codigo=?').get(cod(req.params.codigo)); if (!i) return bad(res, 'Indicador no encontrado.', 404); const b = req.body || {};
    const f = (m, code = 400) => rechazar(req, res, 'indicador', i.codigo, 'Registro de medición', m, code);
    if (i.origen === 'sistema') return f('Este indicador se calcula automáticamente con datos del sistema; no admite mediciones manuales.', 409);
    const valor = Number(b.valor), fecha = fechaOk(b.fecha) || (b.fecha ? null : hoy()), fuente = txt(b.fuente, 200);
    if (b.valor === '' || b.valor === undefined || !Number.isFinite(valor)) return f('El valor medido debe ser un número.'); if (!fecha) return f('La fecha de medición no es válida (AAAA-MM-DD).'); if (fecha > hoy()) return f('La fecha de medición no puede ser futura.'); if (fuente.length < 3) return f('Indica la fuente o evidencia de la medición.');
    db.prepare('INSERT INTO indicador_mediciones(indicador_id,valor,fecha,fuente,usuario_id,creado) VALUES(?,?,?,?,?,?)').run(i.id, valor, fecha, fuente, req.u.id, now());
    bit(req, 'indicador', i.codigo, 'Medición registrada', 'Exitoso', null, { valor, fecha, fuente }, ''); res.json({ ok: true });
  });

  /* ---------- dashboard ---------- */
  app.get('/api/negocios/resumen', need('negocios', 'r'), (req, res) => {
    const n = (sql, ...a) => db.prepare(sql).get(...a).n, hoyS = hoy();
    const proy = (e) => n('SELECT COUNT(*) n FROM proyectos WHERE estado=?', e);
    const verLic = puede(req, 'lic_adquiridas', 'r');
    const adq = verLic ? db.prepare('SELECT fecha_vencimiento f FROM lic_adquiridas WHERE activo=1').all() : [], dd = (f) => Math.round((Date.parse(f + 'T00:00:00Z') - Date.parse(hoyS + 'T00:00:00Z')) / 864e5);
    const venc = adq.filter((a) => a.f && dd(a.f) < 0).length, prox = adq.filter((a) => a.f && dd(a.f) >= 0 && dd(a.f) <= 30).length;
    const inds = db.prepare(IND_SQL).all().map(IND), medibles = inds.filter((i) => i.progreso !== null);
    const alertas = verLic || puede(req, 'lic_alertas', 'r') ? db.prepare("SELECT tipo, criticidad, mensaje, fecha_objetivo FROM lic_alertas WHERE estado='Pendiente' ORDER BY CASE criticidad WHEN 'Crítica' THEN 0 WHEN 'Alta' THEN 1 WHEN 'Media' THEN 2 ELSE 3 END, fecha_objetivo LIMIT 6").all() : [];
    res.json({ proyectos: { total: n('SELECT COUNT(*) n FROM proyectos'), activos: proy('Activo'), finalizados: proy('Finalizado'), por_estado: ESTADOS_PROY.map((e) => ({ estado: e, total: proy(e) })), atrasados: db.prepare("SELECT COUNT(*) n FROM proyectos WHERE estado IN ('Planificado','Activo','Pausado') AND fecha_fin_prevista<?").get(hoyS).n },
      productos_servicios: { total: n('SELECT COUNT(*) n FROM productos_servicios'), productos: n("SELECT COUNT(*) n FROM productos_servicios WHERE tipo='Producto'"), servicios: n("SELECT COUNT(*) n FROM productos_servicios WHERE tipo='Servicio'") },
      licencias: verLic ? { activas: adq.length - venc, por_vencer: prox, vencidas: venc } : null,
      indicadores: { total: inds.length, con_medicion: medibles.length, avance_promedio: medibles.length ? r2(medibles.reduce((s, i) => s + i.progreso, 0) / medibles.length) : null, por_dimension: DIMENSIONES.map((d) => ({ dimension: d, total: inds.filter((i) => i.dimension === d).length })), lista: inds.slice(0, 8).map((i) => ({ codigo: i.codigo, nombre: i.nombre, dimension: i.dimension, progreso: i.progreso, ods: i.ods.id })) },
      ods_cubiertos: n('SELECT COUNT(DISTINCT ods_id) n FROM proyecto_ods'), alertas,
      actividad: db.prepare("SELECT fecha, actor, entidad, entidad_id, accion, resultado FROM bitacora WHERE entidad IN ('proyecto','producto','indicador','licencia','software','licencia_adquirida','licencia_asignacion','evidencia') ORDER BY id DESC LIMIT 8").all() });
  });
};
