// Acceso de invitado, panel de asignación de averías, gestión de ingenieros, panel exclusivo del ingeniero y sincronización.
// Las reglas se validan siempre en el servidor; los rechazos quedan en la bitácora.
const crypto = require('crypto');
const D = require('./averias_def');
const crearIdentidad = require('./identidad');

module.exports = function registrar(app, c) {
  const { db, need, auth, bad, txt, now, hash, opt } = c, cripto = require('./cripto')(db), idp = crearIdentidad(opt.identidad && typeof opt.identidad === 'object' ? opt.identidad : { consultar: opt.identidad });
  const js = (o) => (o ? JSON.stringify(o) : null);
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fechaOk = (v) => { v = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v ? v : null; };
  const RANGO = { Baja: 0, Media: 1, Alta: 2, Crítica: 3 };
  const ACTIVOS = "('Asignada','Aceptada','En proceso')";
  const SOLO_INV = (req, res, next) => (!req.u ? res.status(401).json({ error: 'Primero identifícate como invitado.' }) : req.u.rol !== 'Invitado' ? res.status(403).json({ error: 'Esta sección es solo para invitados.' }) : next());

  function bit(req, entidad, ref, accion, resultado, antes, despues, detalle) {
    db.prepare('INSERT INTO bitacora(fecha,actor_id,actor,entidad,entidad_id,operacion,accion,resultado,antes,despues,detalle) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(now(), req && req.u ? req.u.id : null, req && req.u ? req.u.correo : 'anónimo', entidad, String(ref), String(ref), accion, resultado || 'Exitoso', js(antes), js(despues), detalle || '');
  }
  const rechazar = (req, res, entidad, ref, accion, msg, code = 409, extra) => { bit(req, entidad, ref, accion, 'Rechazado', null, null, msg); return res.status(code).json({ error: msg, ...(extra || {}) }); };
  const notif = (uid, tipo, mensaje) => { if (uid) db.prepare('INSERT INTO notificaciones(usuario_id,tipo,mensaje,fecha) VALUES(?,?,?,?)').run(uid, tipo, mensaje, now()); };
  const quienes = (mod, a) => db.prepare("SELECT id, rol_id FROM usuarios WHERE estado='Activo'").all().filter((u) => c.permsOf(u.rol_id)[mod] && c.permsOf(u.rol_id)[mod][a]);
  const guestDe = (codigo) => (db.prepare('SELECT r.usuario_id uid, i.usuario_id iuid FROM reportes r LEFT JOIN invitados i ON i.id=r.invitado_id WHERE r.codigo=?').get(codigo) || {}).iuid;
  const limites = new Map(); // limitador en memoria: evita consultas masivas y adivinación de claves
  const ventana = (clave, ms) => { const t = Date.now(), l = (limites.get(clave) || []).filter((x) => t - x < ms); limites.set(clave, l); return l; };
  const libre = (clave, max, ms) => ventana(clave, ms).length < max;        // ¿todavía puede intentar?
  const anota = (clave, ms) => { ventana(clave, ms).push(Date.now()); };      // registra un intento
  function limite(clave, max, ms) { if (!libre(clave, max, ms)) return false; anota(clave, ms); return true; }
  const MAX_ENTRADAS = opt.maxEntradasHora || 20;
  const ip = (req) => req.ip || (req.socket && req.socket.remoteAddress) || 'x';

  /* ---------- flujo de estados (fuente única de verdad: reportes.flujo + averias_eventos) ---------- */
  function evento(codigo, estado, actor, nota, visible, textoInv) {
    db.prepare('INSERT INTO averias_eventos(reporte_codigo,estado,fecha,actor,actor_rol,nota,visible_invitado,texto_invitado) VALUES(?,?,?,?,?,?,?,?)')
      .run(codigo, estado, now(), actor ? actor.nombre : 'Sistema', actor ? actor.rol : 'Sistema', nota || '', visible ? 1 : 0, textoInv || '');
  }
  function setFlujo(codigo, nuevo, actor, nota, textoInv) {
    const r = db.prepare('SELECT estado, flujo FROM reportes WHERE codigo=?').get(codigo), leg = D.FLUJO_LEGADO[nuevo];
    db.prepare('UPDATE reportes SET flujo=?, estado=? WHERE codigo=?').run(nuevo, leg, codigo);
    if (r.estado !== leg) db.prepare('INSERT INTO reportes_historial(codigo,estado,fecha) VALUES(?,?,?)').run(codigo, leg, now());
    evento(codigo, nuevo, actor, nota, true, textoInv);
    const g = guestDe(codigo); if (g && textoInv) notif(g, 'Estado de tu reporte', `${codigo}: ${textoInv}`);
  }
  function lineaTiempo(codigo, flujo) {
    const ev = db.prepare('SELECT estado, fecha FROM averias_eventos WHERE reporte_codigo=? AND estado IN (' + D.FLUJO.map(() => '?').join(',') + ') ORDER BY id').all(codigo, ...D.FLUJO), idx = D.FLUJO.indexOf(flujo);
    return D.FLUJO.map((e, i) => { const f = ev.filter((x) => x.estado === e).pop(); return { estado: e, alcanzado: i <= idx && !!f, actual: i === idx, fecha: i <= idx && f ? f.fecha : null }; });
  }
  const prioEf = (r) => r.t_prioridad || r.urgencia || 'Media';

  /* ---------- fotos / evidencias ---------- */
  const MIMES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf' };
  function validarArchivo(f, permitirPdf) {
    const nombre = txt(f && f.nombre, 100).replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, '_'), ext = (nombre.split('.').pop() || '').toLowerCase(), mime = MIMES[ext];
    if (!nombre || !mime || (mime === 'application/pdf' && !permitirPdf)) return { e: permitirPdf ? 'Solo se admiten imágenes PNG o JPG, o PDF.' : 'Solo se admiten fotografías PNG o JPG.' };
    const m = /^data:([\w\/+.-]+);base64,([A-Za-z0-9+\/=]+)$/.exec(String((f && f.datos) || '')); if (!m || m[1] !== mime) return { e: 'El contenido del archivo no coincide con su tipo.' };
    if (m[2].length > 280000) return { e: `«${nombre}» supera los 200 KB permitidos.` };
    const b = Buffer.from(m[2], 'base64'), ok = mime === 'image/png' ? b[0] === 0x89 && b[1] === 0x50 : mime === 'image/jpeg' ? b[0] === 0xFF && b[1] === 0xD8 : b.slice(0, 4).toString() === '%PDF';
    if (!ok) return { e: `«${nombre}» está dañado o no corresponde a su extensión.` };
    return { nombre, mime, datos: f.datos };
  }

  /* ====================== ENTRAR COMO INVITADO ====================== */
  app.get('/api/invitado/identidad/estado', (req, res) => res.json({ verificacion_disponible: idp.configurado, documentos: D.DOCUMENTOS,
    aviso: idp.configurado ? 'La identidad se consulta a un servicio autorizado desde el servidor.' : 'No hay un servicio de verificación de identidad configurado: escribe tus nombres y apellidos. Tu identidad quedará registrada como NO verificada.' }));
  app.post('/api/invitado/identidad', async (req, res) => { // consulta individual, con autorización expresa y límite de frecuencia
    if (!limite('idq|' + ip(req), 10, 600e3)) return bad(res, 'Demasiadas consultas desde esta conexión. Espera unos minutos.', 429);
    const v = D.validarCedula((req.body || {}).cedula); if (!v.ok) return bad(res, v.error);
    if (!(req.body || {}).acepta_consulta) return bad(res, 'Debes autorizar la consulta de identidad para continuar.');
    if (!idp.configurado) return res.json({ ok: true, verificada: false, motivo: 'sin_proveedor', mensaje: 'No hay un servicio de verificación autorizado disponible. Escribe tus nombres y apellidos manualmente (quedarán sin verificar).' });
    const r = await idp.consultar(v.digitos);
    if (!r.ok) return res.json({ ok: true, verificada: false, motivo: r.motivo, mensaje: r.motivo === 'no_encontrada' ? 'El servicio no encontró esa cédula. Puedes escribir tus datos manualmente (sin verificar).' : 'El servicio de verificación no está disponible ahora. Puedes continuar escribiendo tus datos manualmente (sin verificar).' });
    res.json({ ok: true, verificada: true, nombres: r.nombres, apellidos: r.apellidos });
  });
  app.post('/api/invitado/entrar', async (req, res) => {
    if (!libre('ent|' + ip(req), MAX_ENTRADAS, 3600e3)) return bad(res, 'Demasiados ingresos como invitado desde esta conexión. Intenta más tarde.', 429);
    const b = req.body || {}, v = D.validarCedula(b.cedula), e = [];
    if (!v.ok) e.push(v.error);
    const doc = txt(b.categoria_documento, 80) || D.DOCUMENTOS[0]; if (!D.DOCUMENTOS.includes(doc)) e.push('Selecciona el tipo de documento (solo cédula dominicana; los pasaportes u otros documentos no se admiten aquí).');
    let nombres = txt(b.nombres, 80), apellidos = txt(b.apellidos, 80);
    const tel = txt(b.telefono, 20), correo = txt(b.correo, 120);
    if (!b.acepta_datos) e.push('Debes aceptar el tratamiento de datos personales.');
    if (!/^[+\d][\d\s()-]{6,18}$/.test(tel) || tel.replace(/\D/g, '').length < 7) e.push('Escribe un teléfono válido (por ejemplo 809-555-0100).');
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) e.push('El correo no tiene un formato válido (puedes dejarlo vacío).');
    if (v.ok && !e.length) { // el servidor decide si hay verificación: no se confía en lo que diga el navegador
      let ver = 0, fuente = 'Ingreso manual (sin verificar)';
      if (idp.configurado) { const r = await idp.consultar(v.digitos); if (r.ok) { nombres = r.nombres; apellidos = r.apellidos; ver = 1; fuente = 'Servicio de identidad autorizado'; } }
      if (nombres.length < 2 || apellidos.length < 2) e.push('Escribe tus nombres y apellidos (mínimo 2 caracteres cada uno).');
      if (!e.length) {
        const ru = db.prepare("SELECT id FROM roles WHERE nombre='Invitado'").get(), huella = cripto.huella(v.digitos);
        const alias = `inv-${crypto.randomBytes(6).toString('hex')}@invitado.local`, tok = crypto.randomBytes(32).toString('hex');
        db.transaction(() => {
          const uid = db.prepare('INSERT INTO usuarios(nombre,correo,telefono,clave_hash,rol_id,actualizado) VALUES(?,?,?,?,?,?)').run(`${nombres} ${apellidos}`, alias, tel, hash(crypto.randomBytes(24).toString('hex')), ru.id, now()).lastInsertRowid; // sin contraseña utilizable
          db.prepare('INSERT INTO invitados(usuario_id,cedula_cifrada,cedula_huella,cedula_ultimo,categoria_documento,nombres,apellidos,telefono,correo,identidad_verificada,fuente_verificacion,acepta_datos,creado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(uid, cripto.cifrar(v.digitos), huella, v.digitos.slice(-1), doc, nombres, apellidos, tel, correo, ver, fuente, 1, now());
          db.prepare('INSERT INTO sesiones VALUES(?,?,?)').run(tok, uid, now() + 4 * 3600e3);
        })();
        anota('ent|' + ip(req), 3600e3);
        res.cookie('ac_sid', tok, { httpOnly: true, sameSite: 'lax', secure: !!opt.secure, maxAge: 4 * 3600e3, path: '/' });
        c.audit(req, 'Ingreso como invitado', ver ? 'Identidad verificada' : 'Identidad sin verificar', alias);
        return res.json({ ok: true, verificada: !!ver, nombre: `${nombres} ${apellidos}` });
      }
    }
    c.audit(req, 'Ingreso como invitado rechazado', e.join(' ').slice(0, 200), 'anónimo');
    res.status(400).json({ error: e.join(' ') });
  });

  /* ---------- panel del invitado ---------- */
  const INV = (req) => db.prepare('SELECT * FROM invitados WHERE usuario_id=?').get(req.u.id);
  function vistaInvitado(r) {
    const evs = db.prepare('SELECT estado, fecha, texto_invitado texto FROM averias_eventos WHERE reporte_codigo=? AND visible_invitado=1 ORDER BY id').all(r.codigo);
    const t = db.prepare(`SELECT t.fecha_limite, t.estado, p.especialidad FROM averias_trabajos t LEFT JOIN ingenieros_perfil p ON p.usuario_id=t.ingeniero_id WHERE t.reporte_codigo=? AND t.estado IN ('Asignada','Aceptada','En proceso','Resuelta') ORDER BY t.id DESC LIMIT 1`).get(r.codigo);
    return { codigo: r.codigo, tipo: r.tipo, categoria: r.categoria, municipio: r.municipio, sector: r.sector, ubicacion: r.ubicacion, descripcion: r.descripcion, urgencia: r.urgencia, creado: r.creado,
      flujo: r.flujo, linea_tiempo: lineaTiempo(r.codigo, r.flujo), eventos: evs, fotos: db.prepare("SELECT id, nombre FROM averias_evidencias WHERE reporte_codigo=? AND origen='Invitado' ORDER BY id").all(r.codigo),
      tecnico: t ? { especialidad: t.especialidad || 'General', fecha_estimada: t.fecha_limite } : null };
  }
  app.post('/api/invitado/averias', SOLO_INV, (req, res) => {
    const b = req.body || {}, e = [], inv = INV(req); if (!inv) return bad(res, 'No se encontró tu registro de invitado.', 403);
    if (!libre('rep|' + req.u.id, 10, 3600e3)) return bad(res, 'Has enviado muchos reportes en poco tiempo. Intenta más tarde.', 429);
    const tipo = txt(b.tipo, 60), cat = txt(b.categoria, 40), mun = txt(b.municipio, 80), sec = txt(b.sector, 80), ubi = txt(b.ubicacion, 200), desc = txt(b.descripcion, 1000), urg = txt(b.urgencia, 10) || 'Media', fotos = Array.isArray(b.fotos) ? b.fotos : [];
    if (!c.TIPOS.includes(tipo)) e.push('Elige el tipo de avería.'); if (!D.CATEGORIAS.includes(cat)) e.push('Elige la categoría.'); if (mun.length < 2) e.push('Indica el municipio.'); if (sec.length < 2) e.push('Indica el sector.');
    if (ubi.length < 5) e.push('Describe la ubicación exacta (calle, número o referencia, mínimo 5 caracteres).'); if (desc.length < 10) e.push('Describe lo que observas (mínimo 10 caracteres).'); if (!D.URGENCIAS.includes(urg)) e.push('Elige el nivel de urgencia.');
    if (fotos.length > 3) e.push('Puedes adjuntar hasta 3 fotografías.');
    const fv = fotos.map((f) => validarArchivo(f, false)); fv.forEach((f) => f.e && e.push(f.e));
    if (e.length) return rechazar(req, res, 'averia', 'nuevo', 'Reporte de avería (invitado)', e.join(' '), 400);
    anota('rep|' + req.u.id, 3600e3);
    const codigo = 'AV-' + String(db.prepare("SELECT COALESCE(MAX(CAST(substr(codigo,4) AS INTEGER)),0)+1 n FROM reportes WHERE codigo LIKE 'AV-%'").get().n).padStart(4, '0');
    const clave = Array.from(crypto.randomBytes(8)).map((x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''), t0 = now();
    db.transaction(() => {
      db.prepare('INSERT INTO reportes(codigo,municipio,sector,tipo,desde,descripcion,estado,contacto_nombre,contacto_telefono,creado,categoria,ubicacion,urgencia,flujo,clave_huella,invitado_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(codigo, mun, sec, tipo, hoy(), desc, 0, `${inv.nombres} ${inv.apellidos}`, inv.telefono, t0, cat, ubi, urg, 'Pendiente', cripto.huella(codigo + '|' + clave), inv.id);
      db.prepare('INSERT INTO reportes_historial(codigo,estado,fecha) VALUES(?,?,?)').run(codigo, 0, t0);
      db.prepare('INSERT INTO averias_eventos(reporte_codigo,estado,fecha,actor,actor_rol,nota,visible_invitado,texto_invitado) VALUES(?,?,?,?,?,?,?,?)').run(codigo, 'Reportada', t0, `${inv.nombres} ${inv.apellidos}`, 'Invitado', 'Reporte recibido', 1, 'Tu reporte fue recibido.');
      db.prepare('INSERT INTO averias_eventos(reporte_codigo,estado,fecha,actor,actor_rol,nota,visible_invitado,texto_invitado) VALUES(?,?,?,?,?,?,?,?)').run(codigo, 'Pendiente', t0, 'Sistema', 'Sistema', 'En cola de asignación', 1, 'Tu reporte está en cola para asignar un técnico.');
      fv.forEach((f) => db.prepare("INSERT INTO averias_evidencias(reporte_codigo,origen,nombre,mime,datos,usuario_id,fecha) VALUES(?,'Invitado',?,?,?,?,?)").run(codigo, f.nombre, f.mime, f.datos, req.u.id, t0));
    })();
    bit(req, 'averia', codigo, 'Avería reportada por invitado', 'Exitoso', null, { tipo, categoria: cat, urgencia: urg, fotos: fv.length }, `Identidad ${inv.identidad_verificada ? 'verificada' : 'sin verificar'}`);
    quienes('averias', 'c').forEach((u) => notif(u.id, 'Nueva avería', `Nueva avería ${codigo} (${tipo}, urgencia ${urg}) en ${sec}.`));
    if (RANGO[urg] >= 2) quienes('averias', 'c').forEach((u) => notif(u.id, 'Avería urgente', `Avería urgente ${codigo}: ${tipo} en ${sec}. Requiere asignación prioritaria.`));
    res.status(201).json({ ok: true, codigo, clave_consulta: clave, creado: t0, aviso: 'Guarda tu clave de consulta: solo se muestra ahora y permite revisar este reporte más adelante.' });
  });
  app.get('/api/invitado/averias', SOLO_INV, (req, res) => {
    const inv = INV(req); if (!inv) return res.json({ items: [] });
    res.set('Cache-Control', 'no-store');
    res.json({ invitado: { nombre: `${inv.nombres} ${inv.apellidos}`, telefono: inv.telefono, correo: inv.correo, verificada: !!inv.identidad_verificada, fuente: inv.fuente_verificacion },
      items: db.prepare('SELECT * FROM reportes WHERE invitado_id=? ORDER BY id DESC').all(inv.id).map(vistaInvitado), flujo: D.FLUJO, tipos: c.TIPOS, categorias: D.CATEGORIAS, urgencias: D.URGENCIAS });
  });
  app.get('/api/invitado/averias/:codigo/fotos/:id', SOLO_INV, (req, res) => { // solo fotos de reportes propios
    const f = db.prepare("SELECT e.nombre, e.mime, e.datos FROM averias_evidencias e JOIN reportes r ON r.codigo=e.reporte_codigo WHERE e.id=? AND e.reporte_codigo=? AND e.origen='Invitado' AND r.invitado_id=?").get(+req.params.id, txt(req.params.codigo, 20), (INV(req) || {}).id);
    if (!f) return bad(res, 'No encontrado.', 404); res.json(f);
  });
  app.post('/api/invitado/consulta', (req, res) => { // consulta segura por código + clave (sin sesión); no revela si el código existe
    const codigo = txt((req.body || {}).codigo, 20).toUpperCase(), clave = txt((req.body || {}).clave, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!libre('cq|' + ip(req), 8, 600e3)) return bad(res, 'Demasiados intentos fallidos. Espera unos minutos.', 429);
    const r = db.prepare('SELECT * FROM reportes WHERE codigo=? AND invitado_id IS NOT NULL').get(codigo);
    const ok = r && r.clave_huella && crypto.timingSafeEqual(Buffer.from(cripto.huella(codigo + '|' + clave)), Buffer.from(r.clave_huella));
    if (!ok) { anota('cq|' + ip(req), 600e3); c.audit(req, 'Consulta de reporte rechazada', 'Código o clave incorrectos', 'anónimo'); return bad(res, 'El código o la clave de consulta no son correctos.', 404); }
    res.set('Cache-Control', 'no-store'); res.json({ item: vistaInvitado(r), flujo: D.FLUJO });
  });

  /* ====================== PANEL DE ASIGNACIÓN DE AVERÍAS ====================== */
  const SQL_AV = `SELECT r.*, i.nombres, i.apellidos, i.telefono tel_inv, i.identidad_verificada, i.cedula_ultimo, cu.nombre ciudadano, t.id trabajo_id, t.ingeniero_id, eu.nombre ingeniero, t.prioridad t_prioridad, t.estado t_estado, t.fecha_limite, t.progreso
    FROM reportes r LEFT JOIN invitados i ON i.id=r.invitado_id LEFT JOIN usuarios cu ON cu.id=r.usuario_id
    LEFT JOIN averias_trabajos t ON t.id=(SELECT id FROM averias_trabajos WHERE reporte_codigo=r.codigo AND estado IN ('Asignada','Aceptada','En proceso','Resuelta') ORDER BY id DESC LIMIT 1)
    LEFT JOIN usuarios eu ON eu.id=t.ingeniero_id`;
  const AV = (r) => ({ codigo: r.codigo, solicitante: r.nombres ? `${r.nombres} ${r.apellidos}` : r.contacto_nombre || r.ciudadano || 'No indicado', telefono: r.tel_inv || r.contacto_telefono || '', origen: r.invitado_id ? 'Invitado' : r.usuario_id ? 'Ciudadano' : 'Registro anterior',
    identidad: r.invitado_id ? (r.identidad_verificada ? 'Verificada' : 'Sin verificar') : null, cedula: r.invitado_id ? D.mascara(r.cedula_ultimo) : null, tipo: r.tipo, categoria: r.categoria, descripcion: r.descripcion, municipio: r.municipio, sector: r.sector, ubicacion: r.ubicacion || r.sector,
    fecha: r.creado, urgencia: r.urgencia, prioridad: prioEf(r), estado: r.flujo, ingeniero: r.ingeniero || null, ingeniero_id: r.ingeniero_id || null, trabajo_estado: r.t_estado || null, fecha_limite: r.fecha_limite || null, progreso: r.progreso || 0, ejemplo: !!r.ejemplo });
  app.get('/api/averias/resumen', need('averias', 'r'), (req, res) => {
    const n = (sql, ...a) => db.prepare(sql).get(...a).n, f = (e) => n('SELECT COUNT(*) n FROM reportes WHERE flujo=?', e);
    const ing = ingenierosCarga(), ok = ing.filter((x) => x.estado_cuenta === 'Activo');
    res.json({ total: n('SELECT COUNT(*) n FROM reportes'), pendientes: f('Pendiente') + f('Reportada'), asignadas: f('Asignada'), en_proceso: f('En proceso'), resueltas: f('Resuelta') + f('Cerrada'), por_cerrar: f('Resuelta'),
      urgentes: db.prepare(`SELECT COUNT(*) n FROM (SELECT COALESCE((SELECT prioridad FROM averias_trabajos t WHERE t.reporte_codigo=r.codigo AND t.estado IN ('Asignada','Aceptada','En proceso','Resuelta') ORDER BY id DESC LIMIT 1), r.urgencia) p, r.flujo FROM reportes r) WHERE p IN ('Alta','Crítica') AND flujo NOT IN ('Resuelta','Cerrada')`).get().n,
      ingenieros_disponibles: ok.filter((x) => x.estado_carga === 'Disponible' || x.estado_carga === 'Con carga').length, ingenieros_ocupados: ok.filter((x) => x.estado_carga === 'Carga alta').length, ingenieros_no_disponibles: ok.filter((x) => x.estado_carga === 'No disponible').length, actualizado: now() });
  });
  app.get('/api/averias', need('averias', 'r'), (req, res) => {
    const q = req.query, w = [], a = [];
    if (q.q) { const l = '%' + txt(q.q, 60) + '%'; w.push('(r.codigo LIKE ? OR r.descripcion LIKE ? OR r.sector LIKE ? OR r.ubicacion LIKE ? OR i.nombres LIKE ? OR i.apellidos LIKE ? OR r.contacto_nombre LIKE ?)'); a.push(l, l, l, l, l, l, l); }
    if (D.FLUJO.includes(q.estado)) { w.push('r.flujo=?'); a.push(q.estado); } else if (q.estado === 'abiertas') w.push("r.flujo NOT IN ('Resuelta','Cerrada')");
    if (D.URGENCIAS.includes(q.prioridad)) { w.push("COALESCE(t.prioridad, r.urgencia)=?"); a.push(q.prioridad); }
    if (+q.ingeniero) { w.push('t.ingeniero_id=?'); a.push(+q.ingeniero); } if (q.ingeniero === 'sin') w.push('t.id IS NULL');
    if (q.urgentes === '1') w.push("COALESCE(t.prioridad, r.urgencia) IN ('Alta','Crítica') AND r.flujo NOT IN ('Resuelta','Cerrada')");
    const ORD = { codigo: 'r.codigo', fecha: 'r.creado', prioridad: "CASE COALESCE(t.prioridad, r.urgencia) WHEN 'Crítica' THEN 3 WHEN 'Alta' THEN 2 WHEN 'Media' THEN 1 ELSE 0 END", estado: "CASE r.flujo WHEN 'Reportada' THEN 0 WHEN 'Pendiente' THEN 1 WHEN 'Asignada' THEN 2 WHEN 'En proceso' THEN 3 WHEN 'Resuelta' THEN 4 ELSE 5 END", ingeniero: 'eu.nombre', solicitante: 'COALESCE(i.nombres, r.contacto_nombre)' };
    const orden = ORD[q.orden] || ORD.fecha, dir = q.dir === 'asc' ? 'ASC' : 'DESC', tam = Math.min(50, Math.max(5, +q.tam || 10)), where = w.length ? 'WHERE ' + w.join(' AND ') : '';
    const total = db.prepare(`SELECT COUNT(*) n FROM (${SQL_AV} ${where})`).get(...a).n, paginas = Math.max(1, Math.ceil(total / tam)), pagina = Math.min(paginas, Math.max(1, +q.pagina || 1));
    res.json({ items: db.prepare(`${SQL_AV} ${where} ORDER BY ${orden} ${dir}, r.id DESC LIMIT ? OFFSET ?`).all(...a, tam, (pagina - 1) * tam).map(AV), total, pagina, paginas, tam, estados: D.FLUJO, urgencias: D.URGENCIAS });
  });
  app.get('/api/averias/ingenieros', need('averias', 'r'), (req, res) => res.json({ items: ingenierosCarga().filter((x) => x.estado_cuenta === 'Activo'), especialidades: D.ESPECIALIDADES }));
  app.get('/api/averias/:codigo', need('averias', 'r'), (req, res) => {
    const r = db.prepare(SQL_AV + ' WHERE r.codigo=?').get(txt(req.params.codigo, 20).toUpperCase()); if (!r) return bad(res, 'Avería no encontrada.', 404);
    const trabajos = db.prepare('SELECT t.*, u.nombre ingeniero, a.nombre asignador FROM averias_trabajos t JOIN usuarios u ON u.id=t.ingeniero_id LEFT JOIN usuarios a ON a.id=t.asignado_por WHERE t.reporte_codigo=? ORDER BY t.id DESC').all(r.codigo)
      .map((t) => ({ id: t.id, ingeniero: t.ingeniero, asignado_por: t.asignador, fecha: t.fecha_asignacion, prioridad: t.prioridad, instrucciones: t.instrucciones, fecha_limite: t.fecha_limite, estado: t.estado, motivo: t.motivo, progreso: t.progreso, resolucion: t.resolucion, aceptado_en: t.aceptado_en, iniciado_en: t.iniciado_en, resuelto_en: t.resuelto_en,
        avances: db.prepare('SELECT a.tipo, a.texto, a.porcentaje, a.fecha, u.nombre usuario FROM averias_avances a LEFT JOIN usuarios u ON u.id=a.usuario_id WHERE a.trabajo_id=? ORDER BY a.id').all(t.id) }));
    res.json({ ...AV(r), linea_tiempo: lineaTiempo(r.codigo, r.flujo), eventos: db.prepare('SELECT estado, fecha, actor, actor_rol, nota FROM averias_eventos WHERE reporte_codigo=? ORDER BY id').all(r.codigo), trabajos,
      fotos: db.prepare('SELECT id, origen, nombre, trabajo_id FROM averias_evidencias WHERE reporte_codigo=? ORDER BY id').all(r.codigo) });
  });
  app.get('/api/averias/:codigo/archivo/:id', need('averias', 'r'), (req, res) => {
    const f = db.prepare('SELECT nombre, mime, datos FROM averias_evidencias WHERE id=? AND reporte_codigo=?').get(+req.params.id, txt(req.params.codigo, 20).toUpperCase()); if (!f) return bad(res, 'No encontrado.', 404); res.json(f);
  });

  function validarAsignacion(b, ing) {
    const e = [], pr = txt(b.prioridad, 10), ins = txt(b.instrucciones, 600), fl = fechaOk(b.fecha_limite);
    if (!D.URGENCIAS.includes(pr)) e.push('Selecciona la prioridad.'); if (ins.length < 10) e.push('Escribe las instrucciones para el ingeniero (mínimo 10 caracteres).');
    if (!fl) e.push('Define una fecha límite válida (AAAA-MM-DD).'); else if (fl < hoy()) e.push('La fecha límite no puede estar en el pasado.');
    if (!ing) e.push('Selecciona un ingeniero activo.');
    return { e, pr, ins, fl };
  }
  function ingenierosCarga() {
    return db.prepare(`SELECT u.id, u.nombre, u.correo, u.telefono, u.estado estado_cuenta, COALESCE(p.especialidad,'General') especialidad, COALESCE(p.zona,'') zona, COALESCE(p.max_trabajos,3) max_trabajos, COALESCE(p.disponibilidad,'Disponible') disponibilidad,
      (SELECT COUNT(*) FROM averias_trabajos t WHERE t.ingeniero_id=u.id AND t.estado IN ${ACTIVOS}) activos, (SELECT COUNT(*) FROM averias_trabajos t WHERE t.ingeniero_id=u.id AND t.estado='Resuelta') finalizados,
      (SELECT COUNT(*) FROM averias_trabajos t WHERE t.ingeniero_id=u.id AND t.estado='Rechazada') rechazados
      FROM usuarios u JOIN roles r ON r.id=u.rol_id LEFT JOIN ingenieros_perfil p ON p.usuario_id=u.id WHERE r.nombre='Ingeniero' ORDER BY u.nombre`).all().map((x) => ({ ...x,
      estado_carga: x.disponibilidad === 'No disponible' || x.estado_cuenta !== 'Activo' ? 'No disponible' : x.activos >= x.max_trabajos ? 'Carga alta' : x.activos > 0 ? 'Con carga' : 'Disponible', cupo: Math.max(0, x.max_trabajos - x.activos) }));
  }
  const asignarTx = db.transaction((req, r, ing, v, motivoReasig) => {
    const act = db.prepare(`SELECT id, ingeniero_id FROM averias_trabajos WHERE reporte_codigo=? AND estado IN ${ACTIVOS}`).get(r.codigo);
    if (motivoReasig === null && act) { const e = new Error('La avería ya tiene un trabajo activo asignado.'); e.regla = true; throw e; }
    if (motivoReasig !== null && !act) { const e = new Error('La avería no tiene un trabajo activo para reasignar.'); e.regla = true; throw e; }
    if (act && act.ingeniero_id === ing.id) { const e = new Error('La avería ya está asignada a ese ingeniero.'); e.regla = true; throw e; }
    const n = db.prepare(`SELECT COUNT(*) n FROM averias_trabajos WHERE ingeniero_id=? AND estado IN ${ACTIVOS}`).get(ing.id).n; // comprobar y escribir en la misma transacción
    if (n >= ing.max_trabajos) { const e = new Error(`${ing.nombre} ya tiene ${n} trabajos activos (máximo ${ing.max_trabajos}). Elige otro ingeniero o espera a que libere carga.`); e.regla = true; throw e; }
    if (act) db.prepare("UPDATE averias_trabajos SET estado='Reasignada', motivo=? WHERE id=?").run(motivoReasig, act.id);
    const id = db.prepare('INSERT INTO averias_trabajos(reporte_codigo,ingeniero_id,asignado_por,fecha_asignacion,prioridad,instrucciones,fecha_limite) VALUES(?,?,?,?,?,?,?)').run(r.codigo, ing.id, req.u.id, now(), v.pr, v.ins, v.fl).lastInsertRowid;
    return { id, anterior: act ? act.ingeniero_id : null };
  });
  function asignar(req, res, reasignar) {
    const r = db.prepare('SELECT * FROM reportes WHERE codigo=?').get(txt(req.params.codigo, 20).toUpperCase()); if (!r) return bad(res, 'Avería no encontrada.', 404);
    const b = req.body || {}, ing = ingenierosCarga().find((x) => x.id === +b.ingeniero_id), v = validarAsignacion(b, ing), accion = reasignar ? 'Reasignación de avería' : 'Asignación de avería', fail = (m, code = 409) => rechazar(req, res, 'averia', r.codigo, accion, m, code);
    const motivo = txt(b.motivo, 300); if (reasignar && motivo.length < 5) v.e.push('Indica el motivo de la reasignación (mínimo 5 caracteres).');
    if (v.e.length) return fail(v.e.join(' '), 400);
    if (['Resuelta', 'Cerrada'].includes(r.flujo)) return fail(`La avería está ${r.flujo.toLowerCase()} y no admite asignaciones.`);
    if (!reasignar && !['Pendiente', 'Reportada'].includes(r.flujo)) return fail('La avería ya fue asignada. Usa «Reasignar» si necesitas cambiar de ingeniero.');
    if (ing.estado_carga === 'No disponible') return fail(`${ing.nombre} no está disponible (${ing.disponibilidad === 'No disponible' ? 'marcado como no disponible' : 'cuenta inactiva'}).`);
    let r2; try { r2 = asignarTx(req, r, ing, v, reasignar ? motivo : null); } catch (e) { if (e.regla) return fail(e.message); throw e; }
    setFlujo(r.codigo, 'Asignada', req.u, `${reasignar ? 'Reasignada' : 'Asignada'} a ${ing.nombre}`, 'Un técnico especializado fue asignado a tu reporte.');
    bit(req, 'averia', r.codigo, reasignar ? 'Avería reasignada' : 'Avería asignada', 'Exitoso', null, { ingeniero: ing.nombre, prioridad: v.pr, fecha_limite: v.fl }, reasignar ? motivo : v.ins);
    notif(ing.id, v.pr === 'Crítica' || v.pr === 'Alta' ? 'Trabajo urgente' : 'Nueva asignación', `${v.pr === 'Crítica' || v.pr === 'Alta' ? 'URGENTE · ' : ''}Se te asignó la avería ${r.codigo} (${r.tipo}) en ${r.sector}. Fecha límite: ${v.fl}.`);
    if (r2.anterior) notif(r2.anterior, 'Trabajo reasignado', `La avería ${r.codigo} fue reasignada a otro ingeniero. Motivo: ${motivo}`);
    res.json({ ok: true, trabajo_id: r2.id });
  }
  app.post('/api/averias/:codigo/asignar', need('averias', 'c'), (req, res) => asignar(req, res, false));
  app.post('/api/averias/:codigo/reasignar', need('averias', 'u'), (req, res) => asignar(req, res, true));
  app.post('/api/averias/:codigo/cerrar', need('averias', 'u'), (req, res) => {
    const r = db.prepare('SELECT * FROM reportes WHERE codigo=?').get(txt(req.params.codigo, 20).toUpperCase()); if (!r) return bad(res, 'Avería no encontrada.', 404);
    if (r.flujo !== 'Resuelta') return rechazar(req, res, 'averia', r.codigo, 'Cierre de avería', r.flujo === 'Cerrada' ? 'La avería ya está cerrada.' : 'Solo se puede cerrar una avería que el ingeniero marcó como resuelta.');
    const t = db.prepare("SELECT ingeniero_id FROM averias_trabajos WHERE reporte_codigo=? AND estado='Resuelta' ORDER BY id DESC").get(r.codigo);
    setFlujo(r.codigo, 'Cerrada', req.u, txt((req.body || {}).nota, 300) || 'Cierre confirmado', 'Tu reporte fue cerrado. ¡Gracias por avisarnos!');
    bit(req, 'averia', r.codigo, 'Avería cerrada', 'Exitoso', { estado: 'Resuelta' }, { estado: 'Cerrada' }, ''); if (t) notif(t.ingeniero_id, 'Trabajo cerrado', `La avería ${r.codigo} fue cerrada por ${req.u.nombre}.`);
    res.json({ ok: true });
  });

  /* ====================== GESTIÓN DE INGENIEROS ====================== */
  app.get('/api/ingenieros', need('ingenieros', 'r'), (req, res) => res.json({ items: ingenierosCarga(), especialidades: D.ESPECIALIDADES }));
  app.get('/api/ingenieros/:id', need('ingenieros', 'r'), (req, res) => {
    const i = ingenierosCarga().find((x) => x.id === +req.params.id); if (!i) return bad(res, 'Ingeniero no encontrado.', 404);
    res.json({ ...i, trabajos: db.prepare('SELECT t.id, t.reporte_codigo codigo, t.estado, t.prioridad, t.fecha_asignacion, t.fecha_limite, t.resuelto_en, t.motivo, t.progreso, r.tipo, r.sector FROM averias_trabajos t JOIN reportes r ON r.codigo=t.reporte_codigo WHERE t.ingeniero_id=? ORDER BY t.id DESC LIMIT 60').all(i.id) });
  });
  app.post('/api/ingenieros', need('ingenieros', 'c'), (req, res) => {
    const b = req.body || {}, e = [], nombre = txt(b.nombre, 120), correo = txt(b.correo, 160), tel = txt(b.telefono, 40), clave = String(b.clave || ''), esp = txt(b.especialidad, 40), zona = txt(b.zona, 80), max = +b.max_trabajos || 3;
    if (nombre.length < 3) e.push('El nombre es obligatorio.'); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) e.push('Escribe un correo válido.'); if (clave.length < 8) e.push('La contraseña temporal necesita al menos 8 caracteres.');
    if (!D.ESPECIALIDADES.includes(esp)) e.push('Selecciona la especialidad.'); if (!Number.isInteger(max) || max < 1 || max > 20) e.push('El máximo de trabajos simultáneos debe estar entre 1 y 20.');
    if (!e.length && db.prepare('SELECT 1 FROM usuarios WHERE correo=?').get(correo)) return rechazar(req, res, 'ingeniero', correo, 'Alta de ingeniero', 'Ese correo ya está registrado.', 409);
    if (e.length) return rechazar(req, res, 'ingeniero', correo || '(sin correo)', 'Alta de ingeniero', e.join(' '), 400);
    const rid = db.prepare("SELECT id FROM roles WHERE nombre='Ingeniero'").get().id;
    const id = db.transaction(() => { const u = db.prepare('INSERT INTO usuarios(nombre,correo,telefono,clave_hash,rol_id,actualizado) VALUES(?,?,?,?,?,?)').run(nombre, correo, tel, hash(clave), rid, now()).lastInsertRowid;
      db.prepare('INSERT INTO ingenieros_perfil(usuario_id,especialidad,zona,max_trabajos,actualizado) VALUES(?,?,?,?,?)').run(u, esp, zona, max, now()); return u; })();
    bit(req, 'ingeniero', id, 'Ingeniero registrado', 'Exitoso', null, { nombre, correo, especialidad: esp }, ''); res.status(201).json({ ok: true, id });
  });
  app.put('/api/ingenieros/:id', need('ingenieros', 'u'), (req, res) => {
    const i = ingenierosCarga().find((x) => x.id === +req.params.id); if (!i) return bad(res, 'Ingeniero no encontrado.', 404);
    const b = req.body || {}, e = [], o = {}, up = {};
    if (b.nombre !== undefined) { const n = txt(b.nombre, 120); if (n.length < 3) e.push('El nombre es obligatorio.'); else o.nombre = n; } if (b.telefono !== undefined) o.telefono = txt(b.telefono, 40);
    if (b.especialidad !== undefined) { if (!D.ESPECIALIDADES.includes(b.especialidad)) e.push('Especialidad no válida.'); else up.especialidad = b.especialidad; } if (b.zona !== undefined) up.zona = txt(b.zona, 80);
    if (b.max_trabajos !== undefined) { const m = +b.max_trabajos; if (!Number.isInteger(m) || m < 1 || m > 20) e.push('El máximo de trabajos debe estar entre 1 y 20.'); else if (m < i.activos) e.push(`No se puede bajar el máximo a ${m}: tiene ${i.activos} trabajos activos.`); else up.max_trabajos = m; }
    if (b.disponibilidad !== undefined) { if (!['Disponible', 'No disponible'].includes(b.disponibilidad)) e.push('Disponibilidad no válida.'); else up.disponibilidad = b.disponibilidad; }
    if (e.length) return rechazar(req, res, 'ingeniero', i.id, 'Modificación de ingeniero', e.join(' '), 400); if (!Object.keys(o).length && !Object.keys(up).length) return bad(res, 'No hay cambios que guardar.');
    db.transaction(() => { if (Object.keys(o).length) db.prepare(`UPDATE usuarios SET ${Object.keys(o).map((k) => k + '=?').join(',')}, actualizado=? WHERE id=?`).run(...Object.values(o), now(), i.id);
      db.prepare('INSERT OR IGNORE INTO ingenieros_perfil(usuario_id,actualizado) VALUES(?,?)').run(i.id, now()); if (Object.keys(up).length) db.prepare(`UPDATE ingenieros_perfil SET ${Object.keys(up).map((k) => k + '=?').join(',')}, actualizado=? WHERE usuario_id=?`).run(...Object.values(up), now(), i.id); })();
    bit(req, 'ingeniero', i.id, 'Ingeniero modificado', 'Exitoso', Object.fromEntries(Object.keys({ ...o, ...up }).map((k) => [k, i[k]])), { ...o, ...up }, i.nombre); res.json({ ok: true });
  });
  app.post('/api/ingenieros/:id/estado', need('ingenieros', 'd'), (req, res) => { // activar o bloquear la cuenta
    const i = ingenierosCarga().find((x) => x.id === +req.params.id); if (!i) return bad(res, 'Ingeniero no encontrado.', 404); const est = (req.body || {}).estado;
    if (!['Activo', 'Bloqueado'].includes(est)) return bad(res, 'Estado no válido.');
    if (est === 'Bloqueado' && i.activos > 0) return rechazar(req, res, 'ingeniero', i.id, 'Bloqueo de ingeniero', `${i.nombre} tiene ${i.activos} trabajo(s) activo(s). Reasígnalos antes de bloquear la cuenta.`);
    db.prepare('UPDATE usuarios SET estado=?, actualizado=? WHERE id=?').run(est, now(), i.id); if (est === 'Bloqueado') db.prepare('DELETE FROM sesiones WHERE usuario_id=?').run(i.id);
    bit(req, 'ingeniero', i.id, est === 'Bloqueado' ? 'Cuenta bloqueada' : 'Cuenta activada', 'Exitoso', { estado: i.estado_cuenta }, { estado: est }, i.nombre); res.json({ ok: true });
  });

  /* ====================== PANEL EXCLUSIVO DEL INGENIERO ====================== */
  const TR = (t) => ({ id: t.id, codigo: t.reporte_codigo, tipo: t.tipo, categoria: t.categoria, sector: t.sector, ubicacion: t.ubicacion || t.sector, descripcion: t.descripcion, prioridad: t.prioridad, instrucciones: t.instrucciones, fecha_asignacion: t.fecha_asignacion,
    fecha_limite: t.fecha_limite, estado: t.estado, progreso: t.progreso, asignado_por: t.asignador, vencido: ['Asignada', 'Aceptada', 'En proceso'].includes(t.estado) && t.fecha_limite < hoy(), resolucion: t.resolucion, motivo: t.motivo, resuelto_en: t.resuelto_en });
  const SQL_TR = 'SELECT t.*, r.tipo, r.categoria, r.sector, r.ubicacion, r.descripcion, a.nombre asignador FROM averias_trabajos t JOIN reportes r ON r.codigo=t.reporte_codigo LEFT JOIN usuarios a ON a.id=t.asignado_por';
  app.get('/api/mis-trabajos', need('mis_trabajos', 'r'), (req, res) => {
    const todos = db.prepare(SQL_TR + ' WHERE t.ingeniero_id=? ORDER BY t.id DESC').all(req.u.id).map(TR), q = req.query;
    const items = todos.filter((t) => (!q.estado || t.estado === q.estado) && (q.vista !== 'activos' || ['Asignada', 'Aceptada', 'En proceso'].includes(t.estado)) && (q.vista !== 'historial' || ['Resuelta', 'Rechazada', 'Reasignada'].includes(t.estado)));
    const p = db.prepare('SELECT especialidad, max_trabajos, disponibilidad FROM ingenieros_perfil WHERE usuario_id=?').get(req.u.id) || { especialidad: 'General', max_trabajos: 3, disponibilidad: 'Disponible' };
    res.json({ items, resumen: { nuevos: todos.filter((t) => t.estado === 'Asignada').length, aceptados: todos.filter((t) => t.estado === 'Aceptada').length, en_proceso: todos.filter((t) => t.estado === 'En proceso').length, resueltos: todos.filter((t) => t.estado === 'Resuelta').length, rechazados: todos.filter((t) => t.estado === 'Rechazada').length, vencidos: todos.filter((t) => t.vencido).length }, perfil: p });
  });
  function propio(req, res) { // un ingeniero solo ve y modifica lo suyo; lo ajeno responde 404 y queda registrado
    const t = db.prepare(SQL_TR + ' WHERE t.id=?').get(+req.params.id);
    if (!t || t.ingeniero_id !== req.u.id) { if (t) bit(req, 'averia', t.reporte_codigo, 'Acceso a trabajo ajeno', 'Rechazado', null, null, `Trabajo ${t.id} pertenece a otro ingeniero`); bad(res, 'Trabajo no encontrado.', 404); return null; }
    return t;
  }
  app.get('/api/mis-trabajos/:id', need('mis_trabajos', 'r'), (req, res) => {
    const t = propio(req, res); if (!t) return;
    res.json({ ...TR(t), avances: db.prepare('SELECT a.tipo, a.texto, a.porcentaje, a.fecha FROM averias_avances a WHERE a.trabajo_id=? ORDER BY a.id').all(t.id), evidencias: db.prepare("SELECT id, nombre, origen, fecha FROM averias_evidencias WHERE reporte_codigo=? AND (trabajo_id=? OR origen='Invitado') ORDER BY id").all(t.reporte_codigo, t.id),
      linea_tiempo: lineaTiempo(t.reporte_codigo, db.prepare('SELECT flujo FROM reportes WHERE codigo=?').get(t.reporte_codigo).flujo) });
  });
  app.get('/api/mis-trabajos/:id/archivo/:eid', need('mis_trabajos', 'r'), (req, res) => {
    const t = propio(req, res); if (!t) return; const f = db.prepare('SELECT nombre, mime, datos FROM averias_evidencias WHERE id=? AND reporte_codigo=?').get(+req.params.eid, t.reporte_codigo); if (!f) return bad(res, 'No encontrado.', 404); res.json(f);
  });
  function transicion(nombre, desde, fn) {
    return (req, res) => {
      const t = propio(req, res); if (!t) return; const fail = (m, code = 409) => rechazar(req, res, 'averia', t.reporte_codigo, nombre, m, code);
      if (!desde.includes(t.estado)) return fail(`No se puede ${nombre.toLowerCase()} un trabajo en estado «${t.estado}».`);
      fn(req, res, t, fail);
    };
  }
  const avisarResponsables = (t, tipo, msg, req) => { const ids = new Set(quienes('averias', 'c').map((u) => u.id)); if (t.asignado_por) ids.add(t.asignado_por); ids.forEach((id) => notif(id, tipo, msg)); };
  app.post('/api/mis-trabajos/:id/aceptar', need('mis_trabajos', 'u'), transicion('Aceptar trabajo', ['Asignada'], (req, res, t) => {
    db.prepare("UPDATE averias_trabajos SET estado='Aceptada', aceptado_en=? WHERE id=?").run(now(), t.id); evento(t.reporte_codigo, 'Trabajo aceptado', req.u, 'El ingeniero aceptó el trabajo', false, '');
    bit(req, 'averia', t.reporte_codigo, 'Trabajo aceptado', 'Exitoso', { estado: 'Asignada' }, { estado: 'Aceptada' }, ''); avisarResponsables(t, 'Trabajo aceptado', `${req.u.nombre} aceptó la avería ${t.reporte_codigo}.`); res.json({ ok: true });
  }));
  app.post('/api/mis-trabajos/:id/rechazar', need('mis_trabajos', 'u'), transicion('Rechazar trabajo', ['Asignada', 'Aceptada'], (req, res, t, fail) => {
    const m = txt((req.body || {}).motivo, 300); if (m.length < 10) return fail('Justifica el rechazo (mínimo 10 caracteres).', 400);
    db.transaction(() => { db.prepare("UPDATE averias_trabajos SET estado='Rechazada', motivo=? WHERE id=?").run(m, t.id);
      setFlujo(t.reporte_codigo, 'Pendiente', req.u, `Rechazada por ${req.u.nombre}: ${m}`, 'Estamos reasignando tu reporte a otro técnico.'); })();
    bit(req, 'averia', t.reporte_codigo, 'Trabajo rechazado', 'Exitoso', { estado: t.estado }, { estado: 'Rechazada' }, m);
    avisarResponsables(t, 'Trabajo rechazado', `${req.u.nombre} rechazó la avería ${t.reporte_codigo}: ${m}. Vuelve a la cola de asignación.`, req); res.json({ ok: true });
  }));
  app.post('/api/mis-trabajos/:id/iniciar', need('mis_trabajos', 'u'), transicion('Iniciar reparación', ['Aceptada'], (req, res, t) => {
    db.transaction(() => { db.prepare("UPDATE averias_trabajos SET estado='En proceso', iniciado_en=? WHERE id=?").run(now(), t.id); setFlujo(t.reporte_codigo, 'En proceso', req.u, 'Reparación iniciada', 'El técnico inició la reparación.'); })();
    bit(req, 'averia', t.reporte_codigo, 'Reparación iniciada', 'Exitoso', { estado: 'Aceptada' }, { estado: 'En proceso' }, ''); avisarResponsables(t, 'Cambio de estado', `La avería ${t.reporte_codigo} está en proceso (${req.u.nombre}).`, req); res.json({ ok: true });
  }));
  app.post('/api/mis-trabajos/:id/observacion', need('mis_trabajos', 'u'), transicion('Añadir observación', ['Aceptada', 'En proceso'], (req, res, t, fail) => {
    const x = txt((req.body || {}).texto, 500); if (x.length < 3) return fail('Escribe la observación (mínimo 3 caracteres).', 400);
    db.prepare("INSERT INTO averias_avances(trabajo_id,tipo,texto,usuario_id,fecha) VALUES(?,'Observación',?,?,?)").run(t.id, x, req.u.id, now()); bit(req, 'averia', t.reporte_codigo, 'Observación registrada', 'Exitoso', null, { texto: x.slice(0, 80) }, ''); res.json({ ok: true });
  }));
  app.post('/api/mis-trabajos/:id/avance', need('mis_trabajos', 'u'), transicion('Registrar avance', ['En proceso'], (req, res, t, fail) => {
    const x = txt((req.body || {}).texto, 500), p = Number((req.body || {}).porcentaje);
    if (x.length < 3) return fail('Describe el avance (mínimo 3 caracteres).', 400); if (!Number.isInteger(p) || p < 0 || p > 100) return fail('El porcentaje debe ser un entero entre 0 y 100.', 400);
    if (p < t.progreso) return fail(`El avance no puede ser menor al ya registrado (${t.progreso} %).`, 400);
    db.transaction(() => { db.prepare("INSERT INTO averias_avances(trabajo_id,tipo,texto,porcentaje,usuario_id,fecha) VALUES(?,'Avance',?,?,?,?)").run(t.id, x, p, req.u.id, now()); db.prepare('UPDATE averias_trabajos SET progreso=? WHERE id=?').run(p, t.id); })();
    bit(req, 'averia', t.reporte_codigo, 'Avance registrado', 'Exitoso', { progreso: t.progreso }, { progreso: p }, x); res.json({ ok: true });
  }));
  app.post('/api/mis-trabajos/:id/evidencia', need('mis_trabajos', 'u'), transicion('Adjuntar evidencia', ['Aceptada', 'En proceso'], (req, res, t, fail) => {
    const f = validarArchivo(req.body || {}, true); if (f.e) return fail(f.e, 400);
    if (db.prepare('SELECT COUNT(*) n FROM averias_evidencias WHERE trabajo_id=?').get(t.id).n >= 10) return fail('Un trabajo admite hasta 10 evidencias.');
    db.prepare("INSERT INTO averias_evidencias(reporte_codigo,trabajo_id,origen,nombre,mime,datos,usuario_id,fecha) VALUES(?,?,'Ingeniero',?,?,?,?,?)").run(t.reporte_codigo, t.id, f.nombre, f.mime, f.datos, req.u.id, now());
    bit(req, 'averia', t.reporte_codigo, 'Evidencia adjuntada', 'Exitoso', null, { archivo: f.nombre }, ''); res.json({ ok: true });
  }));
  app.post('/api/mis-trabajos/:id/resolver', need('mis_trabajos', 'u'), transicion('Resolver trabajo', ['En proceso'], (req, res, t, fail) => {
    const x = txt((req.body || {}).resolucion, 600); if (x.length < 10) return fail('Describe cómo se resolvió la avería (mínimo 10 caracteres).', 400);
    if (!db.prepare('SELECT 1 FROM averias_evidencias WHERE trabajo_id=?').get(t.id)) return fail('Adjunta al menos una evidencia (foto o PDF) antes de marcar el trabajo como resuelto.');
    db.transaction(() => { db.prepare("UPDATE averias_trabajos SET estado='Resuelta', resuelto_en=?, resolucion=?, progreso=100 WHERE id=?").run(now(), x, t.id); setFlujo(t.reporte_codigo, 'Resuelta', req.u, 'Reparación completada: ' + x, 'La reparación fue completada. Estamos confirmando el cierre.'); })();
    bit(req, 'averia', t.reporte_codigo, 'Trabajo resuelto', 'Exitoso', { estado: 'En proceso' }, { estado: 'Resuelta' }, x); avisarResponsables(t, 'Trabajo resuelto', `${req.u.nombre} resolvió la avería ${t.reporte_codigo}. Pendiente de cierre.`, req); res.json({ ok: true });
  }));

  /* ====================== SINCRONIZACIÓN ====================== */
  app.get('/api/sync', (req, res) => { // el navegador consulta cada pocos segundos; si el número cambia, recarga la vista
    if (!req.u) return res.status(401).json({ error: 'Sin sesión.' });
    const mx = (sql, ...a) => db.prepare(sql).get(...a).n || 0; let v;
    if (req.u.rol === 'Invitado') v = mx("SELECT MAX(e.id) n FROM averias_eventos e JOIN reportes r ON r.codigo=e.reporte_codigo JOIN invitados i ON i.id=r.invitado_id WHERE i.usuario_id=?", req.u.id);
    else v = mx('SELECT MAX(id) n FROM averias_eventos') * 1e6 + mx('SELECT MAX(id) n FROM averias_avances') * 1e3 + mx('SELECT MAX(id) n FROM averias_trabajos') + mx('SELECT COUNT(*) n FROM reportes') * 1e9;
    const nuevas = mx('SELECT COUNT(*) n FROM notificaciones WHERE usuario_id=? AND leida=0', req.u.id);
    res.set('Cache-Control', 'no-store'); res.json({ v, notificaciones: nuevas, ahora: now() });
  });
  app.get('/api/invitado/notificaciones', SOLO_INV, (req, res) => res.json({ items: db.prepare('SELECT id, tipo, mensaje, fecha, leida FROM notificaciones WHERE usuario_id=? ORDER BY id DESC LIMIT 20').all(req.u.id) }));
  return { validarCedula: D.validarCedula };
};
