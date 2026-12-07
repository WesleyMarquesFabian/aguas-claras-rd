/* Épica 4 – Gestión de Negocios: panel de control, proyectos/iniciativas, productos y servicios, ODS 2030 e indicadores.
   Reutiliza helpers de licencias.js (e4Modal, f4, i4, s4, vTag, dia4, hoy4) y de app.js/operaciones.js. */
var N4 = { sub: 'resumen', f: {}, err: '' };
const SUBS = [['resumen', 'Panel de control'], ['proyectos', 'Proyectos e iniciativas'], ['productos', 'Productos y servicios'], ['ods', 'ODS e indicadores']];
const nErr = () => (N4.err ? `<div class="banner er" role="alert">${esc(N4.err)}</div>` : '');
const pct = (v) => (v === null || v === undefined ? 'Sin datos' : v + ' %');
const bar4 = (v, label) => (v === null || v === undefined ? '<span class="mu sm">Sin mediciones</span>' : `<div class="meter" role="img" aria-label="${esc(label || 'Avance')}: ${v} %"><i style="width:${v}%"></i></div><span class="sm">${v} %</span>`);
const eTag = (e) => `<span class="tag ${['Cancelado', 'Retirado'].includes(e) ? 'er' : ['Pausado', 'Planificado', 'En desarrollo', 'Sin mediciones', 'Sin avance'].includes(e) ? 'warn' : ['Activo', 'Finalizado', 'Meta alcanzada', 'En progreso', 'En operación'].includes(e) ? 'ok' : ''}">${esc(e)}</span>`;

Object.assign(LOAD_EXTRA, {
  async negocios() {
    const s = N4.sub;
    if (s === 'resumen') N4.res = await g('/negocios/resumen');
    else if (s === 'proyectos') N4.pry = await g('/negocios/proyectos?' + qs(N4.f.pry || {}));
    else if (s === 'productos') N4.ps = await g('/negocios/productos?' + qs(N4.f.ps || {}));
    else { const [o, i] = await Promise.all([g('/negocios/ods'), g('/negocios/indicadores?' + qs(N4.f.ind || {}))]); N4.ods = o; N4.ind = i; }
  },
});
function nSub(s) { N4.sub = s; N4.err = ''; loadTab(); }
const nTabs = () => `<div class="subtabs" role="tablist" aria-label="Secciones de Gestión de negocios">${SUBS.map(([k, n]) => `<button role="tab" aria-selected="${N4.sub === k}" class="${N4.sub === k ? 'on' : ''}" onclick="nSub('${k}')">${n}</button>`).join('')}</div>`;

function tNegocios() {
  const body = { resumen: nResumen, proyectos: nProyectos, productos: nProductos, ods: nOds }[N4.sub]();
  return `<span class="hu">Épica 4 · Gestión de negocios</span><h2 class="h2s">Gestión de negocios y licenciamientos</h2>${nTabs()}${nErr()}${body}`;
}

/* ---- Panel de control ---- */
function donut(items) { // items: [{label, n}] → SVG anillo con leyenda
  const tot = items.reduce((s, x) => s + x.n, 0), R0 = 42, C = 2 * Math.PI * R0, col = ['#0b4f8f', '#0e8fa0', '#e0a030', '#7a8aa0', '#b3261e']; let off = 0;
  if (!tot) return '<p class="mu">Aún no hay datos para graficar.</p>';
  return `<div class="dn"><svg viewBox="0 0 100 100" role="img" aria-label="${items.map((x) => x.label + ': ' + x.n).join(', ')}"><circle cx="50" cy="50" r="${R0}" fill="none" stroke="var(--b)" stroke-width="14"/>${items.map((x, i) => { const l = x.n / tot * C, s = `<circle cx="50" cy="50" r="${R0}" fill="none" stroke="${col[i % 5]}" stroke-width="14" stroke-dasharray="${l} ${C - l}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"/>`; off += l; return s; }).join('')}<text x="50" y="55" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor">${tot}</text></svg>
<ul class="lg">${items.map((x, i) => `<li><i style="background:${col[i % 5]}"></i>${esc(x.label)} <b>${x.n}</b></li>`).join('')}</ul></div>`;
}
function nResumen() {
  const d = N4.res; if (!d) return e4Skel();
  const l = d.licencias, ind = d.indicadores;
  return `<div class="inds kpi"><div class="ind"><b>${d.proyectos.total}</b><span>Proyectos e iniciativas</span><small>${d.proyectos.activos} activos · ${d.proyectos.atrasados} atrasados</small></div>
<div class="ind"><b>${d.productos_servicios.total}</b><span>Productos y servicios</span><small>${d.productos_servicios.productos} producto(s) · ${d.productos_servicios.servicios} servicio(s)</small></div>
<div class="ind"><b>${d.ods_cubiertos}<small>/17</small></b><span>ODS asociados a proyectos</span><small>Asociar ≠ cumplir</small></div>
<div class="ind"><b>${pct(ind.avance_promedio)}</b><span>Avance medido de indicadores</span><small>${ind.con_medicion} de ${ind.total} con mediciones</small></div>
${l ? `<div class="ind"><b>${l.activas}</b><span>Licencias vigentes</span><small>${l.por_vencer} por vencer (30 d) · ${l.vencidas} vencidas</small></div>` : ''}</div>
<div class="g2" style="margin-top:12px"><div class="card"><h3>Proyectos por estado</h3>${donut(d.proyectos.por_estado.filter((x) => x.total).map((x) => ({ label: x.estado, n: x.total })))}</div>
<div class="card"><h3>Indicadores por dimensión</h3>${donut(ind.por_dimension.filter((x) => x.total).map((x) => ({ label: x.dimension, n: x.total })))}</div></div>
<div class="card"><h3>Avance de indicadores</h3>${ind.lista.map((i) => `<div class="rw"><span><b>${i.codigo}</b> ${esc(i.nombre)} <span class="tag">ODS ${i.ods}</span></span>${bar4(i.progreso, i.nombre)}</div>`).join('') || '<p class="mu">Todavía no hay indicadores.</p>'}</div>
<div class="g2"><div class="card"><h3>Alertas de licenciamiento</h3>${d.alertas.length ? d.alertas.map((a) => `<div class="li"><span>${vTag(a.criticidad)} ${esc(a.mensaje)}</span></div>`).join('') : '<p class="mu">Sin alertas pendientes (o tu rol no tiene acceso al módulo de alertas).</p>'}</div>
<div class="card"><h3>Actividad reciente</h3>${d.actividad.map((a) => `<div class="li"><span><b>${esc(a.accion)}</b> · ${esc(a.entidad_id)}<br><span class="sm mu">${dt(a.fecha)} · ${esc(a.actor)}${a.resultado === 'Rechazado' ? ' · Rechazado' : ''}</span></span></div>`).join('') || '<p class="mu">Sin actividad.</p>'}</div></div>`;
}

/* ---- Proyectos ---- */
function nProyectos() {
  const d = N4.pry; if (!d) return e4Skel(); const f = N4.f.pry || {};
  return `<div class="card"><div class="g3"><div><label for="p_q">Buscar</label><input id="p_q" value="${esc(f.q || '')}" placeholder="Código o nombre"></div><div><label for="p_t">Tipo</label>${s4('p_t', d.tipos.map((k) => [k, k]), f.tipo, 'Todos')}</div>
<div><label for="p_e">Estado</label>${s4('p_e', d.estados.map((k) => [k, k]), f.estado, 'Todos')}</div><div><label for="p_o">ODS</label>${s4('p_o', d.ods.map((o) => [o.id, 'ODS ' + o.id + ' · ' + o.nombre]), f.ods, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="N4.f.pry={q:v$('p_q'),tipo:v$('p_t'),estado:v$('p_e'),ods:v$('p_o')};loadTab()">Filtrar</button><button class="btn s" onclick="N4.f.pry={};loadTab()">Limpiar</button>${act('negocios', 'c', 'pryForm()', '+ Nuevo proyecto o iniciativa', '')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Proyectos</caption><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Responsable</th><th>Periodo</th><th>ODS</th><th>Estado</th><th></th></tr>
${d.items.map((p) => `<tr><td><b>${p.codigo}</b></td><td>${esc(p.nombre)}${p.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}${p.atrasado ? ' <span class="tag er">Atrasado</span>' : ''}</td><td>${esc(p.tipo)}</td><td>${esc(p.responsable || '')}</td><td>${dia4(p.fecha_inicio)} → ${dia4(p.fecha_fin_prevista)}</td><td>${p.ods.map((o) => `<span class="tag">${o.id}</span>`).join(' ') || '—'}</td><td>${eTag(p.estado)}</td>
<td><button class="btn s sm" onclick="pryVer('${p.codigo}')">Ver</button> ${act('negocios', 'u', `pryForm('${p.codigo}')`, 'Editar')}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">No hay proyectos con esos filtros.</td></tr>'}</table></div></div>`;
}
async function pryVer(c) {
  const p = await g('/negocios/proyectos/' + c); if (!p) return;
  e4Modal(`${p.nombre} (${p.codigo})`, `<p>${eTag(p.estado)} <span class="tag">${esc(p.tipo)}</span> <span class="tag">${esc(p.area)}</span></p><dl class="dl"><dt>Descripción</dt><dd>${esc(p.descripcion)}</dd><dt>Objetivos</dt><dd>${esc(p.objetivos)}</dd><dt>Responsable</dt><dd>${esc(p.responsable)}</dd><dt>Periodo</dt><dd>${dia4(p.fecha_inicio)} → ${dia4(p.fecha_fin_prevista)}</dd>
<dt>ODS asociados</dt><dd>${p.ods.map((o) => `<span class="tag">ODS ${o.id} · ${esc(o.nombre)}</span>`).join(' ') || '—'}</dd></dl>
<h4>Indicadores (${p.indicadores_detalle.length})</h4>${p.indicadores_detalle.map((i) => `<div class="rw"><span><b>${i.codigo}</b> ${esc(i.nombre)} · ODS ${i.ods.id}</span>${bar4(i.progreso, i.nombre)}</div>`).join('') || '<p class="mu">Sin indicadores.</p>'}
<h4>Productos y servicios</h4><p>${p.productos_servicios.map((s) => `<span class="tag">${esc(s.nombre)}</span>`).join(' ') || '<span class="mu">Ninguno.</span>'}</p><h4>Software y licencias</h4><p>${p.software.map((s) => `<span class="tag">${esc(s.nombre)} ${esc(s.version)}</span>`).join(' ') || '<span class="mu">Sin componentes asociados.</span>'}</p>
<h4>Historial</h4>${p.historial.map((h) => `<div class="li"><span>${dt(h.fecha)} · ${esc(h.actor)} · ${esc(h.accion)}${h.resultado === 'Rechazado' ? ' (rechazado: ' + esc(h.detalle) + ')' : ''}</span></div>`).join('') || '<p class="mu">Sin historial.</p>'}`, null);
}
async function pryForm(c) {
  const d = N4.pry, p = c ? await g('/negocios/proyectos/' + c) : { tipo: 'Proyecto', fecha_inicio: hoy4(), ods: [] }; if (c && !p) return;
  const sel = (p.ods || []).map((o) => o.id), tr = c ? [p.estado, ...(d.transiciones[p.estado] || [])] : [];
  e4Modal(c ? 'Editar ' + c : 'Nuevo proyecto o iniciativa', `<div class="g2">${f4('j_n', 'Nombre *', i4('j_n', p.nombre))}${f4('j_t', 'Tipo *', s4('j_t', d.tipos.map((k) => [k, k]), p.tipo))}${f4('j_a', 'Área *', i4('j_a', p.area))}${f4('j_r', 'Responsable *', s4('j_r', d.responsables.map((u) => [u.id, u.nombre]), p.responsable_id, 'Selecciona…'))}
${f4('j_i', 'Fecha de inicio *', i4('j_i', p.fecha_inicio, 'type="date"'))}${f4('j_f', 'Fecha prevista de fin *', i4('j_f', p.fecha_fin_prevista, 'type="date"'))}${c ? f4('j_e', 'Estado', s4('j_e', tr.map((k) => [k, k]), p.estado), 'Solo se permiten las transiciones válidas.') : ''}</div>
${f4('j_d', 'Descripción * (mín. 10 caracteres)', `<textarea id="j_d" rows="2">${esc(p.descripcion || '')}</textarea>`)}${f4('j_o', 'Objetivos *', `<textarea id="j_o" rows="2">${esc(p.objetivos || '')}</textarea>`)}
<fieldset class="fs"><legend>ODS asociados</legend><p class="hint">Asociar un ODS indica intención; el avance real solo se mide con indicadores.</p><div class="odsg">${d.ods.map((o) => `<label class="chk"><input type="checkbox" name="j_ods" value="${o.id}" ${sel.includes(o.id) ? 'checked' : ''}> ${o.id}. ${esc(o.nombre)}</label>`).join('')}</div></fieldset>`, async () => {
    const b = { nombre: v$('j_n'), tipo: v$('j_t'), area: v$('j_a'), responsable_id: v$('j_r'), fecha_inicio: v$('j_i'), fecha_fin_prevista: v$('j_f'), descripcion: v$('j_d'), objetivos: v$('j_o'), ods: [...document.querySelectorAll('input[name=j_ods]:checked')].map((x) => +x.value) };
    if (c) b.estado = v$('j_e'); const r = await (c ? api('PUT', '/negocios/proyectos/' + c, b) : api('POST', '/negocios/proyectos', b)); if (r.ok) r.msg = c ? 'Proyecto actualizado' : 'Proyecto creado (' + r.codigo + ')'; return r;
  });
}

/* ---- Productos y servicios ---- */
function nProductos() {
  const d = N4.ps; if (!d) return e4Skel(); const f = N4.f.ps || {};
  return `<div class="card"><div class="g3"><div><label for="d_q">Buscar</label><input id="d_q" value="${esc(f.q || '')}"></div><div><label for="d_t">Tipo</label>${s4('d_t', [['Producto', 'Producto'], ['Servicio', 'Servicio']], f.tipo, 'Todos')}</div><div><label for="d_e">Estado</label>${s4('d_e', d.estados.map((k) => [k, k]), f.estado, 'Todos')}</div>
<div><label for="d_p">Proyecto</label>${s4('d_p', d.proyectos.map((p) => [p.codigo, p.nombre]), f.proyecto, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="N4.f.ps={q:v$('d_q'),tipo:v$('d_t'),estado:v$('d_e'),proyecto:v$('d_p')};loadTab()">Filtrar</button><button class="btn s" onclick="N4.f.ps={};loadTab()">Limpiar</button>${act('negocios', 'c', 'psForm()', '+ Nuevo producto o servicio', '')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Productos y servicios</caption><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Clasificación</th><th>Proyecto</th><th>Responsable</th><th>Estado</th><th></th></tr>
${d.items.map((s) => `<tr><td><b>${s.codigo}</b></td><td>${esc(s.nombre)}${s.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</td><td>${esc(s.tipo)}</td><td>${esc(s.clasificacion)}</td><td>${s.proyecto ? esc(s.proyecto.nombre) : '—'}</td><td>${esc(s.responsable || '')}</td><td>${eTag(s.estado)}</td>
<td><button class="btn s sm" onclick="psHist('${s.codigo}')">Historial</button> ${act('negocios', 'u', `psForm('${s.codigo}')`, 'Editar')}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">No hay productos o servicios con esos filtros.</td></tr>'}</table></div></div>`;
}
function psForm(c) {
  const d = N4.ps, s = c ? d.items.find((x) => x.codigo === c) : { tipo: 'Servicio', estado: 'En desarrollo' };
  e4Modal(c ? 'Editar ' + c : 'Nuevo producto o servicio', `<div class="g2">${f4('h_n', 'Nombre *', i4('h_n', s.nombre))}${f4('h_t', 'Tipo *', s4('h_t', [['Producto', 'Producto'], ['Servicio', 'Servicio']], s.tipo))}${f4('h_c', 'Clasificación *', i4('h_c', s.clasificacion))}
${f4('h_p', 'Proyecto *', s4('h_p', d.proyectos.map((p) => [p.codigo, p.nombre]), s.proyecto && s.proyecto.codigo, 'Selecciona…'))}${f4('h_r', 'Responsable *', s4('h_r', d.responsables.map((u) => [u.id, u.nombre]), s.responsable_id, 'Selecciona…'))}${f4('h_e', 'Estado', s4('h_e', d.estados.map((k) => [k, k]), s.estado))}</div>${f4('h_d', 'Descripción', i4('h_d', s.descripcion))}`,
    async () => { const b = { nombre: v$('h_n'), tipo: v$('h_t'), clasificacion: v$('h_c'), proyecto: v$('h_p'), responsable_id: v$('h_r'), estado: v$('h_e'), descripcion: v$('h_d') }; const r = await (c ? api('PUT', '/negocios/productos/' + c, b) : api('POST', '/negocios/productos', b)); if (r.ok) r.msg = c ? 'Actualizado' : 'Registrado (' + r.codigo + ')'; return r; });
}
async function psHist(c) {
  const r = await g('/negocios/productos/' + c + '/historial'); if (!r) return;
  e4Modal('Historial de ' + c, r.items.map((h) => `<div class="li"><span>${dt(h.fecha)} · ${esc(h.actor)} · <b>${esc(h.accion)}</b>${h.resultado === 'Rechazado' ? ' (rechazado)' : ''}<br><span class="sm mu">${esc(dif(h.antes, h.despues))}</span></span></div>`).join('') || '<p class="mu">Sin cambios registrados.</p>', null);
}

/* ---- ODS e indicadores ---- */
function nOds() {
  const o = N4.ods, d = N4.ind; if (!o || !d) return e4Skel(); const f = N4.f.ind || {};
  return `<div class="banner" role="note">${esc(o.aviso)}</div>
<div class="card"><h3>Catálogo ODS 2030</h3><div class="odsc">${o.items.map((x) => `<button type="button" class="odsk ${f.ods == x.id ? 'on' : ''}" title="${esc(x.descripcion)}" onclick="N4.f.ind={ods:${f.ods == x.id ? "''" : x.id}};loadTab()"><b>${x.id}</b><span>${esc(x.nombre)}</span><small>${x.proyectos.length ? x.proyectos.length + ' proy. · ' + (x.avance_promedio === null ? 'sin medición' : x.avance_promedio + ' %') : 'sin proyectos'}</small></button>`).join('')}</div></div>
<div class="card"><h3>Indicadores${f.ods ? ' · ODS ' + f.ods : ''}</h3><div class="g3"><div><label for="i_d">Dimensión</label>${s4('i_d', d.dimensiones.map((k) => [k, k]), f.dimension, 'Todas')}</div><div><label for="i_p">Proyecto</label>${s4('i_p', d.proyectos.map((p) => [p.codigo, p.nombre]), f.proyecto, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="N4.f.ind={ods:'${f.ods || ''}',dimension:v$('i_d'),proyecto:v$('i_p')};loadTab()">Filtrar</button><button class="btn s" onclick="N4.f.ind={};loadTab()">Limpiar</button>${act('negocios', 'c', 'indForm()', '+ Nuevo indicador', '')}</div>
<div class="tw"><table><caption class="sr">Indicadores</caption><tr><th>Código</th><th>Indicador</th><th>ODS · Proyecto</th><th>Dimensión</th><th>Inicial → Meta</th><th>Actual</th><th>Avance</th><th></th></tr>
${d.items.map((i) => `<tr><td><b>${i.codigo}</b></td><td>${esc(i.nombre)}${i.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}<div class="sm mu">${i.origen === 'sistema' ? 'Calculado del sistema: ' + esc(i.formula || '') : 'Medición manual · fuente: ' + esc(i.fuente)}</div></td><td>ODS ${i.ods.id}<div class="sm mu">${esc(i.proyecto.nombre)}</div></td><td>${esc(i.dimension)}</td>
<td>${i.valor_inicial} → ${i.meta} ${esc(i.unidad)}</td><td>${i.valor_actual === null ? '—' : i.valor_actual}${i.fecha_medicion ? `<div class="sm mu">${dia4(i.fecha_medicion)}</div>` : ''}</td><td>${bar4(i.progreso, i.nombre)}<div>${eTag(i.estado)}</div></td>
<td><button class="btn s sm" onclick="indHist('${i.codigo}')">Historial</button> ${i.origen === 'manual' ? act('negocios', 'u', `indMed('${i.codigo}')`, 'Registrar medición') : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">No hay indicadores con esos filtros.</td></tr>'}</table></div></div>`;
}
function indForm() {
  const d = N4.ind;
  e4Modal('Nuevo indicador', `<div class="g2">${f4('n_n', 'Nombre *', i4('n_n', ''))}${f4('n_u', 'Unidad de medida *', i4('n_u', '', 'placeholder="p. ej. hogares, %, m³"'))}${f4('n_p', 'Proyecto *', s4('n_p', d.proyectos.map((p) => [p.codigo, p.nombre]), '', 'Selecciona…'))}
${f4('n_o', 'ODS (debe estar asociado al proyecto) *', s4('n_o', d.ods.map((o) => [o.id, 'ODS ' + o.id + ' · ' + o.nombre]), '', 'Selecciona…'))}${f4('n_d', 'Dimensión *', s4('n_d', d.dimensiones.map((k) => [k, k]), '', 'Selecciona…'))}${f4('n_i', 'Valor inicial', i4('n_i', 0, 'type="number" step="any"'))}${f4('n_m', 'Meta *', i4('n_m', '', 'type="number" step="any"'))}
${f4('n_r', 'Responsable', s4('n_r', d.responsables.map((u) => [u.id, u.nombre]), ''))}</div>${f4('n_f', 'Fuente o evidencia *', i4('n_f', ''), 'De dónde saldrán las mediciones. El avance no se inventa: solo se calcula con mediciones registradas.')}${f4('n_s', 'Descripción', i4('n_s', ''))}`,
    async () => { const r = await api('POST', '/negocios/indicadores', { nombre: v$('n_n'), unidad: v$('n_u'), proyecto: v$('n_p'), ods_id: v$('n_o'), dimension: v$('n_d'), valor_inicial: v$('n_i'), meta: v$('n_m'), responsable_id: v$('n_r'), fuente: v$('n_f'), descripcion: v$('n_s') }); if (r.ok) r.msg = 'Indicador creado (' + r.codigo + ')'; return r; });
}
function indMed(c) {
  e4Modal('Registrar medición · ' + c, `<div class="g2">${f4('m_v', 'Valor medido *', i4('m_v', '', 'type="number" step="any"'))}${f4('m_f', 'Fecha *', i4('m_f', hoy4(), 'type="date" max="' + hoy4() + '"'))}</div>${f4('m_s', 'Fuente o evidencia *', i4('m_s', ''))}`,
    async () => { const r = await api('POST', `/negocios/indicadores/${c}/mediciones`, { valor: v$('m_v'), fecha: v$('m_f'), fuente: v$('m_s') }); if (r.ok) r.msg = 'Medición registrada'; return r; });
}
async function indHist(c) {
  const r = await g('/negocios/indicadores/' + c); if (!r) return;
  e4Modal(`${r.codigo} · ${r.nombre}`, `<p class="mu">${esc(r.descripcion || '')}</p><p>${bar4(r.progreso, r.nombre)} ${eTag(r.estado)}</p>${r.historial.length ? `<div class="tw"><table><tr><th>Fecha</th><th>Valor</th><th>Fuente</th><th>Registró</th></tr>${r.historial.map((h) => `<tr><td>${dia4(h.fecha)}</td><td>${h.valor} ${esc(r.unidad)}</td><td>${esc(h.fuente)}</td><td>${esc(h.usuario || '')}</td></tr>`).join('')}</table></div>` : `<p class="mu">${r.origen === 'sistema' ? 'Este indicador se calcula automáticamente con datos reales del sistema (' + esc(r.formula || '') + ').' : 'Aún no hay mediciones registradas.'}</p>`}`, null);
}

Object.assign(TABS_EXTRA, { negocios: tNegocios });
