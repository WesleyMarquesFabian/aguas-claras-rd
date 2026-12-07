/* Averías (staff): Panel de asignación, Gestión de ingenieros y Panel del ingeniero + sincronización por sondeo.
   Todos los datos salen del servidor; aquí solo se dibujan. Usa helpers de operaciones.js / licencias.js (g, api, qs, opts, v$, e4Modal, vTag). */
var AVS = { f: { orden: 'fecha', dir: 'desc', pagina: 1, tam: 10 }, res: null, lista: null, ing: null, ingL: null, det: null, mt: null, mtVista: 'activos', mtSel: null, err: '' };
const PRIO_T = (p) => `<span class="tag ${p === 'Crítica' ? 'er' : p === 'Alta' ? 'warn' : ''}">${esc(p)}</span>`;
const EST_T = (e) => `<span class="tag ${['Resuelta', 'Cerrada'].includes(e) ? 'ok' : ['Pendiente', 'Reportada'].includes(e) ? 'warn' : ''}">${esc(e)}</span>`;
const CARGA_T = (c) => `<span class="tag ${c === 'Disponible' ? 'ok' : c === 'Con carga' ? '' : c === 'Carga alta' ? 'warn' : 'er'}">${esc(c)}</span>`;
const fch2 = (t) => (t ? new Date(t).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const barra = (p) => `<div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="Avance ${p} %"><i style="width:${p}%"></i></div>`;

Object.assign(LOAD_EXTRA, {
  async averias() {
    const q = { ...AVS.f }; const [r, l, i] = await Promise.all([g('/averias/resumen'), g('/averias?' + qs(q)), g('/averias/ingenieros')]);
    AVS.res = r; AVS.lista = l || { items: [], total: 0, pagina: 1, paginas: 1, estados: [], urgencias: [] }; AVS.ing = i || { items: [], especialidades: [] };
    if (AVS.sel) { AVS.det = await g('/averias/' + AVS.sel); if (!AVS.det) AVS.sel = null; }
  },
  async ingenieros() { AVS.ingL = (await g('/ingenieros')) || { items: [], especialidades: [] }; if (AVS.ingSel) { AVS.ingDet = await g('/ingenieros/' + AVS.ingSel); } },
  async mis_trabajos() { AVS.mt = (await g('/mis-trabajos?vista=' + AVS.mtVista)) || { items: [], resumen: {} }; if (AVS.mtSel) { AVS.mtDet = await g('/mis-trabajos/' + AVS.mtSel); if (!AVS.mtDet) AVS.mtSel = null; } }
});

/* ---------------- Panel de asignación ---------------- */
const stat = (n, v, cls, f) => `<button type="button" class="stat-c ${cls || ''}" ${f ? `onclick="avFiltro(${f})"` : ''} aria-label="${n}: ${v}"><b>${v}</b><span>${n}</span></button>`;
function tAverias() {
  if (!AVS.lista) return e4Skel();
  if (AVS.sel && AVS.det) return avDetalle();
  const r = AVS.res || {}, l = AVS.lista, f = AVS.f, puedeAsig = can('averias', 'c');
  const th = (k, n) => `<th scope="col"><button type="button" class="srt" onclick="avOrden('${k}')" aria-label="Ordenar por ${n}">${n}${f.orden === k ? (f.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>`;
  return `<div class="card bar"><span><b>Panel de asignación de averías</b> <span class="mu sm">· datos en vivo (se actualiza solo)</span></span><span class="tag" id="sync-t">Sincronizado</span></div>
<div class="stats8">${stat('Total de averías', r.total || 0, '', "{estado:'',urgentes:''}")}${stat('Pendientes', r.pendientes || 0, 'w', "{estado:'Pendiente'}")}${stat('Asignadas', r.asignadas || 0, '', "{estado:'Asignada'}")}${stat('En proceso', r.en_proceso || 0, '', "{estado:'En proceso'}")}${stat('Resueltas', r.resueltas || 0, 'ok', "{estado:'Resuelta'}")}${stat('Urgentes abiertas', r.urgentes || 0, 'er', "{urgentes:'1'}")}${stat('Ingenieros disponibles', r.ingenieros_disponibles || 0, 'ok')}${stat('Ingenieros ocupados', (r.ingenieros_ocupados || 0) + (r.ingenieros_no_disponibles || 0), 'w')}</div>
<div class="card"><div class="g3"><div><label for="av_q">Buscar</label><input id="av_q" type="search" placeholder="Código, solicitante, sector…" value="${esc(f.q || '')}" onkeydown="if(event.key=='Enter')avBuscar()"></div>
<div><label for="av_e">Estado</label><select id="av_e" onchange="avBuscar()">${opts([['abiertas', 'Abiertas']].concat(l.estados.map((x) => [x, x])), f.estado, 'Todos')}</select></div>
<div><label for="av_p">Prioridad</label><select id="av_p" onchange="avBuscar()">${opts(l.urgencias.map((x) => [x, x]), f.prioridad, 'Todas')}</select></div></div>
<div class="row"><button class="btn" onclick="avBuscar()">Buscar</button><button class="btn s" onclick="AVS.f={orden:'fecha',dir:'desc',pagina:1,tam:10};loadTab()">Limpiar filtros</button><span class="mu sm">${l.total} resultado(s)</span></div></div>
<div class="card tw"><table class="tb"><caption class="sr">Averías reportadas</caption><thead><tr>${th('codigo', 'Código')}<th scope="col">Solicitante</th><th scope="col">Tipo / ubicación</th>${th('prioridad', 'Prioridad')}${th('estado', 'Estado')}<th scope="col">Ingeniero</th>${th('fecha', 'Fecha')}<th scope="col">Acciones</th></tr></thead><tbody>
${l.items.length ? l.items.map((a) => `<tr><td><b>${esc(a.codigo)}</b></td><td>${esc(a.solicitante)}<br><small class="mu">${esc(a.origen)}${a.identidad ? ' · ' + esc(a.identidad) : ''}</small></td><td>${esc(a.tipo)}<br><small class="mu">${esc(a.sector)}, ${esc(a.municipio)}</small></td><td>${PRIO_T(a.prioridad)}</td><td>${EST_T(a.estado)}</td><td>${a.ingeniero ? esc(a.ingeniero) + `<br><small class="mu">${a.progreso}%</small>` : '<span class="mu">Sin asignar</span>'}</td><td>${fch2(a.fecha)}</td>
<td class="acts"><button class="btn s sm" onclick="avVer('${a.codigo}')">Ver</button>${puedeAsig && ['Pendiente', 'Reportada'].includes(a.estado) ? `<button class="btn sm" onclick="avAsignar('${a.codigo}')">Asignar</button>` : ''}${can('averias', 'u') && ['Asignada', 'En proceso'].includes(a.estado) ? `<button class="btn s sm" onclick="avAsignar('${a.codigo}',1)">Reasignar</button>` : ''}${can('averias', 'u') && a.estado === 'Resuelta' ? `<button class="btn sm" onclick="avCerrar('${a.codigo}')">Cerrar</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="8"><div class="empty"><b>No hay averías con esos filtros</b><br><span class="mu">Prueba limpiar los filtros.</span></div></td></tr>'}</tbody></table>
<div class="pag"><button class="btn s sm" ${l.pagina <= 1 ? 'disabled' : ''} onclick="avPag(${l.pagina - 1})">Anterior</button><span>Página ${l.pagina} de ${l.paginas}</span><button class="btn s sm" ${l.pagina >= l.paginas ? 'disabled' : ''} onclick="avPag(${l.pagina + 1})">Siguiente</button></div></div>`;
}
function avFiltro(o) { AVS.f = { ...AVS.f, estado: '', urgentes: '', prioridad: '', ...o, pagina: 1 }; loadTab(); }
function avBuscar() { AVS.f = { ...AVS.f, q: v$('av_q'), estado: v$('av_e'), prioridad: v$('av_p'), urgentes: '', pagina: 1 }; loadTab(); }
function avOrden(k) { AVS.f.dir = AVS.f.orden === k && AVS.f.dir === 'desc' ? 'asc' : 'desc'; AVS.f.orden = k; loadTab(); }
function avPag(p) { AVS.f.pagina = p; loadTab(); }
function avVer(c) { AVS.sel = c; loadTab(); }
function avDetalle() {
  const a = AVS.det;
  return `<div class="card bar"><button class="btn s" onclick="AVS.sel=null;AVS.det=null;loadTab()">← Volver al panel</button><span>${EST_T(a.estado)} ${PRIO_T(a.prioridad)}</span></div>
<div class="card"><span class="hu">${esc(a.codigo)}</span><h2>${esc(a.tipo)} · ${esc(a.categoria || '')}</h2><p class="mu">${esc(a.ubicacion)}, ${esc(a.sector)} · ${esc(a.municipio)} · ${fch2(a.fecha)}</p>${linea(a.linea_tiempo)}<p>${esc(a.descripcion)}</p>
<dl class="dl"><dt>Solicitante</dt><dd>${esc(a.solicitante)} (${esc(a.origen)})</dd><dt>Teléfono</dt><dd>${esc(a.telefono || '—')}</dd>${a.identidad ? `<dt>Cédula</dt><dd>${esc(a.cedula)} · ${a.identidad === 'Verificada' ? '<span class="tag ok">Identidad verificada</span>' : '<span class="tag warn">Sin verificar</span>'}</dd>` : ''}<dt>Urgencia sugerida</dt><dd>${esc(a.urgencia)}</dd><dt>Ingeniero</dt><dd>${esc(a.ingeniero || 'Sin asignar')}${a.fecha_limite ? ' · límite ' + esc(a.fecha_limite) : ''}</dd></dl>
${a.fotos.length ? `<p>${a.fotos.map((f) => `<button class="btn s sm" onclick="avFoto('${a.codigo}',${f.id})">📷 ${esc(f.nombre)} (${esc(f.origen)})</button>`).join(' ')}</p>` : ''}</div>
<div class="card"><h3>Historial de trabajos</h3>${a.trabajos.length ? a.trabajos.map((t) => `<div class="li"><b>${esc(t.ingeniero)}</b> · ${esc(t.estado)} · ${PRIO_T(t.prioridad)} · límite ${esc(t.fecha_limite)}<br><small class="mu">Asignó ${esc(t.asignado_por || '—')} el ${fch2(t.fecha)}${t.motivo ? ' · Motivo: ' + esc(t.motivo) : ''}</small><br><small>${esc(t.instrucciones)}</small>${barra(t.progreso)}${t.avances.map((v) => `<div class="mu sm">• ${fch2(v.fecha)} · ${esc(v.tipo)}${v.porcentaje != null ? ' ' + v.porcentaje + '%' : ''}: ${esc(v.texto)}</div>`).join('')}</div>`).join('') : '<p class="mu">Todavía no tiene trabajos asignados.</p>'}</div>
<div class="card"><h3>Historial del reporte</h3><ul class="ev">${a.eventos.slice().reverse().map((e) => `<li><b>${fch2(e.fecha)}</b> · ${esc(e.estado)} · ${esc(e.actor || 'Sistema')}${e.nota ? ' — ' + esc(e.nota) : ''}</li>`).join('')}</ul></div>`;
}
async function avFoto(c, id) { const r = await g(`/averias/${c}/archivo/${id}`); if (!r) return toast('No se pudo abrir el archivo', 'er'); e4Modal('Evidencia · ' + c, r.mime === 'application/pdf' ? `<a href="${r.datos}" download="${esc(r.nombre)}">Descargar ${esc(r.nombre)}</a>` : `<img src="${r.datos}" alt="Evidencia ${esc(r.nombre)}" style="max-width:100%;border-radius:10px">`, null); }
async function avCerrar(c) { if (!(await uiConfirm('Cerrar la avería ' + c, 'La avería fue resuelta por el ingeniero. Al cerrarla confirmas que el trabajo está completo y el ciudadano será notificado.', 'Cerrar avería'))) return; const r = await api('POST', `/averias/${c}/cerrar`, {}); toast(r.ok ? 'Avería cerrada' : r.error, r.ok ? 'ok' : 'er'); loadTab(); }
function avAsignar(c, re) {
  const a = AVS.lista.items.find((x) => x.codigo === c) || AVS.det || {}, ing = AVS.ing.items, man = new Date(Date.now() + 3 * 864e5), fl = `${man.getFullYear()}-${String(man.getMonth() + 1).padStart(2, '0')}-${String(man.getDate()).padStart(2, '0')}`;
  const cards = ing.map((i) => { const bloq = i.estado_carga === 'No disponible' || i.estado_carga === 'Carga alta' || i.id === a.ingeniero_id; return `<label class="ing-c ${bloq ? 'dis' : ''}"><input type="radio" name="m_ing" value="${i.id}" ${bloq ? 'disabled' : ''}><span><b>${esc(i.nombre)}</b> ${CARGA_T(i.estado_carga)}<br><small>${esc(i.especialidad)}${i.zona ? ' · ' + esc(i.zona) : ''}</small><br><small>${i.activos} de ${i.max_trabajos} trabajos activos · cupo ${i.cupo}</small></span></label>`; }).join('');
  e4Modal((re ? 'Reasignar ' : 'Asignar ') + c, `<p class="mu sm">${esc(a.tipo || '')} · ${esc(a.sector || '')} · urgencia sugerida: ${esc(a.urgencia || '')}</p><fieldset class="fs"><legend>Ingeniero (activos)</legend><div class="ing-l">${cards || '<p class="mu">No hay ingenieros activos.</p>'}</div></fieldset>
<div class="g2"><div><label for="m_pr">Prioridad final</label><select id="m_pr">${opts(['Baja', 'Media', 'Alta', 'Crítica'].map((x) => [x, x]), a.urgencia || 'Media')}</select></div><div><label for="m_fl">Fecha límite</label><input id="m_fl" type="date" value="${fl}"></div></div>
<label for="m_in">Instrucciones para el ingeniero</label><textarea id="m_in" rows="3" maxlength="600"></textarea>${re ? '<label for="m_mo">Motivo de la reasignación</label><input id="m_mo" maxlength="300">' : ''}`,
    async () => { const s = document.querySelector('input[name=m_ing]:checked'); if (!s) return { ok: false, error: 'Selecciona un ingeniero.' }; const r = await api('POST', `/averias/${c}/${re ? 'reasignar' : 'asignar'}`, { ingeniero_id: +s.value, prioridad: v$('m_pr'), instrucciones: v$('m_in'), fecha_limite: v$('m_fl'), motivo: re ? v$('m_mo') : undefined }); if (r.ok) r.msg = re ? 'Avería reasignada' : 'Avería asignada'; return r; }, re ? 'Reasignar' : 'Asignar avería');
}

/* ---------------- Gestión de ingenieros ---------------- */
function tIngenieros() {
  if (!AVS.ingL) return e4Skel();
  if (AVS.ingSel && AVS.ingDet) { const i = AVS.ingDet; return `<div class="card bar"><button class="btn s" onclick="AVS.ingSel=null;AVS.ingDet=null;loadTab()">← Volver</button><span>${CARGA_T(i.estado_carga)}</span></div><div class="card"><h2>${esc(i.nombre)}</h2><p class="mu">${esc(i.correo)} · ${esc(i.especialidad)} · ${esc(i.zona || 'Sin zona')}</p><p>${i.activos} activos · ${i.finalizados} finalizados · ${i.rechazados} rechazados · máximo ${i.max_trabajos}</p></div>
<div class="card tw"><h3>Historial de trabajos</h3><table class="tb"><thead><tr><th>Avería</th><th>Estado</th><th>Prioridad</th><th>Asignada</th><th>Límite</th><th>Avance</th></tr></thead><tbody>${i.trabajos.map((t) => `<tr><td>${esc(t.codigo)}<br><small class="mu">${esc(t.tipo)} · ${esc(t.sector)}</small></td><td>${esc(t.estado)}${t.motivo ? `<br><small class="mu">${esc(t.motivo)}</small>` : ''}</td><td>${PRIO_T(t.prioridad)}</td><td>${fch2(t.fecha_asignacion)}</td><td>${esc(t.fecha_limite)}</td><td>${t.progreso}%</td></tr>`).join('') || '<tr><td colspan="6">Sin trabajos todavía.</td></tr>'}</tbody></table></div>`; }
  const L = AVS.ingL;
  return `<div class="card bar"><b>Gestión de ingenieros</b>${can('ingenieros', 'c') ? '<button class="btn cta" onclick="ingForm()">Registrar ingeniero</button>' : ''}</div>
<div class="card tw"><table class="tb"><caption class="sr">Ingenieros</caption><thead><tr><th>Ingeniero</th><th>Especialidad / zona</th><th>Carga</th><th>Activos</th><th>Finalizados</th><th>Cuenta</th><th>Acciones</th></tr></thead><tbody>
${L.items.map((i) => `<tr><td><b>${esc(i.nombre)}</b><br><small class="mu">${esc(i.correo)}</small></td><td>${esc(i.especialidad)}<br><small class="mu">${esc(i.zona || '—')}</small></td><td>${CARGA_T(i.estado_carga)}</td><td>${i.activos}/${i.max_trabajos}</td><td>${i.finalizados}</td><td><span class="tag ${i.estado_cuenta === 'Activo' ? 'ok' : 'er'}">${esc(i.estado_cuenta)}</span></td>
<td class="acts"><button class="btn s sm" onclick="AVS.ingSel=${i.id};loadTab()">Historial</button>${can('ingenieros', 'u') ? `<button class="btn s sm" onclick="ingForm(${i.id})">Editar</button>` : ''}${can('ingenieros', 'd') ? `<button class="btn s sm" onclick="ingEstado(${i.id},'${i.estado_cuenta === 'Activo' ? 'Bloqueado' : 'Activo'}','${esc(i.nombre)}')">${i.estado_cuenta === 'Activo' ? 'Bloquear' : 'Activar'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function ingForm(id) {
  const L = AVS.ingL, i = id ? L.items.find((x) => x.id === id) : { nombre: '', correo: '', telefono: '', especialidad: 'General', zona: '', max_trabajos: 3, disponibilidad: 'Disponible' };
  e4Modal(id ? 'Editar ingeniero' : 'Registrar ingeniero', `<div class="g2">${f4('g_n', 'Nombre completo', i4('g_n', i.nombre))}${f4('g_c', 'Correo institucional', i4('g_c', i.correo, `type="email" ${id ? 'disabled' : ''}`))}${f4('g_t', 'Teléfono', i4('g_t', i.telefono))}${f4('g_z', 'Zona de trabajo', i4('g_z', i.zona))}
${f4('g_e', 'Especialidad', s4('g_e', L.especialidades.map((x) => [x, x]), i.especialidad))}${f4('g_m', 'Máximo de trabajos simultáneos', i4('g_m', i.max_trabajos, 'type="number" min="1" max="20"'))}${id ? f4('g_d', 'Disponibilidad', s4('g_d', [['Disponible', 'Disponible'], ['No disponible', 'No disponible']], i.disponibilidad)) : f4('g_p', 'Contraseña temporal', i4('g_p', '', 'type="password" autocomplete="new-password"'), 'Mínimo 8 caracteres. Debe cambiarla al entrar.')}</div>`,
    async () => { const b = { nombre: v$('g_n'), telefono: v$('g_t'), zona: v$('g_z'), especialidad: v$('g_e'), max_trabajos: +v$('g_m') }; const r = id ? await api('PUT', '/ingenieros/' + id, { ...b, disponibilidad: v$('g_d') }) : await api('POST', '/ingenieros', { ...b, correo: v$('g_c'), clave: $('#g_p').value }); if (r.ok) r.msg = id ? 'Ingeniero actualizado' : 'Ingeniero registrado'; return r; }, id ? 'Guardar cambios' : 'Registrar');
}
async function ingEstado(id, est, nombre) { if (!(await uiConfirm((est === 'Bloqueado' ? 'Bloquear a ' : 'Activar a ') + nombre, est === 'Bloqueado' ? 'No podrá iniciar sesión ni recibir asignaciones.' : 'Podrá volver a iniciar sesión y recibir asignaciones.', est === 'Bloqueado' ? 'Bloquear' : 'Activar'))) return; const r = await api('POST', `/ingenieros/${id}/estado`, { estado: est }); toast(r.ok ? 'Cuenta actualizada' : r.error, r.ok ? 'ok' : 'er'); loadTab(); }

/* ---------------- Panel exclusivo del ingeniero ---------------- */
function tMisTrabajos() {
  if (!AVS.mt) return e4Skel();
  if (AVS.mtSel && AVS.mtDet) return mtDetalle();
  const m = AVS.mt, r = m.resumen || {};
  return `<div class="card bar"><b>Mis trabajos</b><span class="tag" id="sync-t">Sincronizado</span></div>
<div class="stats8">${stat('Nuevos', r.nuevos || 0, 'w')}${stat('Aceptados', r.aceptados || 0)}${stat('En proceso', r.en_proceso || 0)}${stat('Resueltos', r.resueltos || 0, 'ok')}</div>
<div class="seg" role="tablist">${[['activos', 'Activos'], ['historial', 'Historial'], ['', 'Todos']].map(([k, n]) => `<button role="tab" aria-selected="${AVS.mtVista === k}" class="${AVS.mtVista === k ? 'on' : ''}" onclick="AVS.mtVista='${k}';loadTab()">${n}</button>`).join('')}</div>
${m.items.length ? m.items.map((t) => `<article class="card av-c"><div class="av-h"><div><span class="hu">${esc(t.codigo)}</span> ${PRIO_T(t.prioridad)} <span class="tag">${esc(t.estado)}</span>${t.vencido ? ' <span class="tag er">Vencido</span>' : ''}<h3>${esc(t.tipo)} · ${esc(t.sector)}</h3><p class="mu sm">${esc(t.ubicacion)} · Límite ${esc(t.fecha_limite)}</p></div><button class="btn" onclick="AVS.mtSel=${t.id};loadTab()">Abrir</button></div>${barra(t.progreso)}</article>`).join('') : '<div class="card empty"><b>No tienes trabajos en esta vista</b><p class="mu">Cuando te asignen una avería aparecerá aquí y recibirás una notificación.</p></div>'}`;
}
function mtDetalle() {
  const t = AVS.mtDet, est = t.estado, act = (n, f, cls) => `<button class="btn ${cls || ''}" onclick="${f}">${n}</button>`;
  return `<div class="card bar"><button class="btn s" onclick="AVS.mtSel=null;AVS.mtDet=null;loadTab()">← Mis trabajos</button><span><span class="tag">${esc(est)}</span> ${PRIO_T(t.prioridad)}</span></div>
<div class="card"><span class="hu">${esc(t.codigo)}</span><h2>${esc(t.tipo)} · ${esc(t.categoria || '')}</h2><p class="mu">${esc(t.ubicacion)}, ${esc(t.sector)} · Límite <b>${esc(t.fecha_limite)}</b>${t.vencido ? ' <span class="tag er">Vencido</span>' : ''}</p>${linea(t.linea_tiempo)}<p>${esc(t.descripcion)}</p><div class="banner" role="note"><b>Instrucciones:</b> ${esc(t.instrucciones)}<br><small>Asignado por ${esc(t.asignado_por || '—')}</small></div>${barra(t.progreso)}
<div class="row">${est === 'Asignada' ? act('Aceptar trabajo', `mtAcc(${t.id},'aceptar')`, 'cta') + act('Rechazar…', `mtRechazar(${t.id})`, 'r') : ''}${est === 'Aceptada' ? act('Iniciar reparación', `mtAcc(${t.id},'iniciar')`, 'cta') + act('Rechazar…', `mtRechazar(${t.id})`, 'r') : ''}${['Aceptada', 'En proceso'].includes(est) ? act('Observación', `mtObs(${t.id})`, 's') + act('Adjuntar evidencia', `mtEvi(${t.id})`, 's') : ''}${est === 'En proceso' ? act('Registrar avance', `mtAvance(${t.id},${t.progreso})`, 's') + act('Marcar como resuelta', `mtResolver(${t.id})`, 'cta') : ''}</div></div>
<div class="card"><h3>Evidencias (${t.evidencias.length})</h3>${t.evidencias.map((e) => `<button class="btn s sm" onclick="mtVerEvi(${t.id},${e.id})">${esc(e.nombre)} · ${esc(e.origen)}</button>`).join(' ') || '<p class="mu">Aún no hay evidencias. Se necesita al menos una para resolver.</p>'}</div>
<div class="card"><h3>Observaciones y avances</h3>${t.avances.length ? `<ul class="ev">${t.avances.slice().reverse().map((a) => `<li><b>${fch2(a.fecha)}</b> · ${esc(a.tipo)}${a.porcentaje != null ? ' ' + a.porcentaje + '%' : ''}: ${esc(a.texto)}</li>`).join('')}</ul>` : '<p class="mu">Sin registros todavía.</p>'}${t.resolucion ? `<div class="banner"><b>Resolución:</b> ${esc(t.resolucion)}</div>` : ''}${t.motivo ? `<div class="banner er"><b>Motivo:</b> ${esc(t.motivo)}</div>` : ''}</div>`;
}
async function mtAcc(id, a) { const r = await api('POST', `/mis-trabajos/${id}/${a}`, {}); toast(r.ok ? (a === 'aceptar' ? 'Trabajo aceptado' : 'Reparación iniciada') : r.error, r.ok ? 'ok' : 'er'); loadTab(); }
const mtM = (t, cuerpo, ruta, datos, ok, btn) => e4Modal(t, cuerpo, async () => { const r = await api('POST', ruta, datos()); if (r.ok) r.msg = ok; return r; }, btn);
function mtRechazar(id) { mtM('Rechazar trabajo', '<label for="m_j">Justificación (obligatoria)</label><textarea id="m_j" rows="3" maxlength="300"></textarea>', `/mis-trabajos/${id}/rechazar`, () => ({ motivo: v$('m_j') }), 'Trabajo rechazado; vuelve a la cola de asignación', 'Rechazar trabajo'); }
function mtObs(id) { mtM('Añadir observación', '<label for="m_o">Observación</label><textarea id="m_o" rows="3" maxlength="500"></textarea>', `/mis-trabajos/${id}/observacion`, () => ({ texto: v$('m_o') }), 'Observación registrada', 'Guardar'); }
function mtAvance(id, p) { mtM('Registrar avance', `<label for="m_a">Descripción</label><textarea id="m_a" rows="3" maxlength="500"></textarea><label for="m_p">Porcentaje de avance (actual ${p} %)</label><input id="m_p" type="number" min="${p}" max="100" value="${Math.min(100, p + 10)}">`, `/mis-trabajos/${id}/avance`, () => ({ texto: v$('m_a'), porcentaje: +v$('m_p') }), 'Avance registrado', 'Registrar'); }
function mtResolver(id) { mtM('Marcar como resuelta', '<p class="mu sm">Necesitas al menos una evidencia adjunta.</p><label for="m_r">¿Cómo se resolvió?</label><textarea id="m_r" rows="3" maxlength="600"></textarea>', `/mis-trabajos/${id}/resolver`, () => ({ resolucion: v$('m_r') }), 'Trabajo resuelto; pendiente de cierre', 'Marcar resuelta'); }
function mtEvi(id) {
  e4Modal('Adjuntar evidencia', '<label for="m_f">Foto (PNG/JPG) o PDF · máx. 200 KB</label><input id="m_f" type="file" accept="image/png,image/jpeg,application/pdf">', async () => {
    const f = $('#m_f').files[0]; if (!f) return { ok: false, error: 'Selecciona un archivo.' }; if (f.size > 200 * 1024) return { ok: false, error: 'El archivo supera los 200 KB.' };
    const datos = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(f); });
    const r = await api('POST', `/mis-trabajos/${id}/evidencia`, { nombre: f.name, datos }); if (r.ok) r.msg = 'Evidencia adjuntada'; return r; }, 'Adjuntar');
}
async function mtVerEvi(id, eid) { const r = await g(`/mis-trabajos/${id}/archivo/${eid}`); if (!r) return toast('No se pudo abrir', 'er'); e4Modal('Evidencia', r.mime === 'application/pdf' ? `<a href="${r.datos}" download="${esc(r.nombre)}">Descargar ${esc(r.nombre)}</a>` : `<img src="${r.datos}" alt="Evidencia ${esc(r.nombre)}" style="max-width:100%;border-radius:10px">`, null); }

Object.assign(TABS_EXTRA, { averias: tAverias, ingenieros: tIngenieros, mis_trabajos: tMisTrabajos });

/* ---------------- Sincronización en tiempo casi real (sondeo cada 6 s) ---------------- */
var SYNC = { v: null, n: null };
setInterval(async () => {
  if (document.hidden || !cur()) { SYNC.v = null; return; }
  const r = await api('GET', '/sync'); if (!r.ok) return;
  const cambio = SYNC.v !== null && (r.v !== SYNC.v || r.notificaciones !== SYNC.n); SYNC.v = r.v; SYNC.n = r.notificaciones;
  if (!cambio) return;
  if (document.querySelector('dialog[open]')) return; // no interrumpir un formulario abierto
  if (r.notificaciones > (SYNC.nprev || 0) && cur().role !== 'Invitado') toast('Hay novedades en las averías');
  SYNC.nprev = r.notificaciones;
  if (cur().role === 'Invitado') { if (v === 'invitado_panel') invCargar(); } else if (v === 'panel' && ['averias', 'mis_trabajos', 'ingenieros'].includes(tab)) loadTab();
}, 6000);
