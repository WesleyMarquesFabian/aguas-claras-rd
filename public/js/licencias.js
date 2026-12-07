/* Épica 4 – Licenciamiento de software (HU-4.1 a HU-4.8). Usa app.js / operaciones.js: api, g, can, act, esc, toast, R, tab, opts, dt, qs, v$ */
var E4 = { f: {}, err: '', aviso: '', cache: {} };
const e4Err = () => (E4.err ? `<div class="banner er" role="alert">${esc(E4.err)}</div>` : '') + (E4.aviso ? `<div class="banner" role="status">${esc(E4.aviso)}</div>` : '');
const dia4 = (f) => (f ? f.split('-').reverse().join('/') : '—');
const hoy4 = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const vTag = (e) => `<span class="tag ${['Vencida', 'Cancelada', 'Requiere atención', 'Crítica'].includes(e) ? 'er' : ['Por vencer', 'Pendiente', 'En revisión', 'Alta', 'Media'].includes(e) ? 'warn' : ['Vigente', 'Revisado', 'Atendida', 'Sin vencimiento'].includes(e) ? 'ok' : ''}">${esc(e)}</span>`;
const e4Skel = () => '<div class="card"><div class="skel" style="height:18px;width:40%"></div><div class="skel" style="height:14px;margin-top:12px"></div><div class="skel" style="height:14px;margin-top:8px;width:80%"></div><div class="skel" style="height:14px;margin-top:8px;width:60%"></div></div>';
const f4 = (id, label, inner, hint) => `<div><label for="${id}">${label}</label>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
const i4 = (id, v, extra) => `<input id="${id}" value="${esc(v == null ? '' : v)}" ${extra || ''}>`;
const s4 = (id, arr, sel, vacio) => `<select id="${id}">${opts(arr, sel, vacio)}</select>`;

/* Diálogo modal accesible con formulario; el error del servidor se muestra dentro sin perder lo escrito */
function e4Modal(titulo, cuerpo, guardar, txtGuardar) {
  const d = document.createElement('dialog'); d.className = 'md'; d.setAttribute('aria-labelledby', 'md-t');
  d.innerHTML = `<form method="dialog" novalidate><div class="md-h"><h3 id="md-t">${esc(titulo)}</h3><button type="button" class="btn s sm" aria-label="Cerrar" data-x>✕</button></div><div id="md_err"></div><div class="md-b">${cuerpo}</div><div class="row md-f"><button type="button" class="btn s" data-x>Cancelar</button>${guardar ? `<button type="submit" class="btn" id="md_ok">${txtGuardar || 'Guardar'}</button>` : ''}</div></form>`;
  const prev = document.activeElement;
  d.addEventListener('click', (e) => { if (e.target.hasAttribute && e.target.hasAttribute('data-x')) d.close(); });
  d.addEventListener('close', () => { d.remove(); try { if (prev && document.contains(prev)) prev.focus(); } catch (e) {} });
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!guardar) return; const b = $('#md_ok'); b.disabled = true;
    const r = await guardar(); b.disabled = false;
    if (r && r.ok === false) { $('#md_err').innerHTML = `<div class="banner er" role="alert">${esc(r.error || 'No se pudo completar la acción.')}</div>`; if (r.requiere_confirmacion) $('#md_err').innerHTML += '<label class="chk"><input type="checkbox" id="m_conf"> Confirmo que deseo registrarlo de todos modos</label>'; return; }
    d.close(); if (r && r.msg) toast(r.msg); await loadTab();
  });
  document.body.appendChild(d); d.showModal(); const p = d.querySelector('input,select,textarea'); if (p) p.focus(); return d;
}
const chk4 = (id) => ($('#' + id) ? $('#' + id).checked : false);

/* ---- carga por pestaña ---- */
Object.assign(LOAD_EXTRA, {
  async lic_catalogo() { const r = await g('/lic/catalogo?' + qs({ ...E4.f.cat, activo: 'todos' })); E4.cat = r || { items: [], tipos: {}, estados: [] }; },
  async lic_software() { const r = await g('/lic/software?' + qs(E4.f.sw || {})); E4.sw = r || { items: [], tipos: [], proyectos: [], licencias: [], responsables: [] }; },
  async lic_adquiridas() { const r = await g('/lic/adquiridas?' + qs(E4.f.adq || {})); E4.adq = r || { items: [], totales: {}, modalidades: [], proveedores: [], proyectos: [] }; },
  async lic_asignaciones() { const [a, c, d] = await Promise.all([g('/lic/asignaciones?' + qs(E4.f.asg || {})), g('/lic/conciliacion'), g('/lic/adquiridas')]); E4.asg = a || { items: [], destinos: [], usuarios: [], aplicaciones: [] }; E4.conc = c || { items: [], totales: {} }; E4.adqLista = d ? d.items : []; },
  async lic_cumplimiento() { const r = await g('/lic/cumplimiento?' + qs(E4.f.cum || {})); E4.cum = r || { items: [], estados: [], aviso: '' }; },
  async lic_alertas() { const r = await g('/lic/alertas?' + qs(E4.f.ale || {})); E4.ale = r || { items: [], contadores: {}, ventanas: [], tipos: [], responsables: [] }; },
  async lic_evidencias() { const [r, s, a, p] = await Promise.all([g('/lic/evidencias?' + qs(E4.f.evi || {})), g('/lic/software'), g('/lic/adquiridas'), g('/negocios/proyectos')]); E4.evi = r || { items: [], tipos: [], clasificaciones: [] }; E4.swLista = s ? s.items : []; E4.adqLista = a ? a.items : []; E4.pryLista = p ? p.items : []; },
  async lic_reportes() { const r = await g('/lic/reportes/' + (E4.repTipo || 'vencimientos') + '?' + qs(E4.f.rep || {})); E4.rep = r; if (!E4.provs) { const a = await g('/lic/adquiridas'); E4.provs = a ? a.proveedores : []; E4.proys = a ? a.proyectos : []; } },
});

/* ---- HU-4.1 Catálogo ---- */
function tLicCatalogo() {
  const d = E4.cat; if (!d) return e4Skel(); const f = E4.f.cat || {};
  const cats = f.tipo ? d.tipos[f.tipo] || [] : [...new Set(Object.values(d.tipos).flat())];
  return `<span class="hu">HU-4.1 · Catálogo de licencias</span><h2 class="h2s">Catálogo de licencias</h2>${e4Err()}
<div class="card"><div class="g3"><div><label for="c_q">Buscar</label><input id="c_q" value="${esc(f.q || '')}" placeholder="Nombre, código o fuente"></div>
<div><label for="c_t">Tipo</label>${s4('c_t', Object.keys(d.tipos).map((k) => [k, k]), f.tipo, 'Todos')}</div><div><label for="c_c">Categoría</label>${s4('c_c', cats.map((k) => [k, k]), f.categoria, 'Todas')}</div>
<div><label for="c_e">Estado de revisión</label>${s4('c_e', d.estados.map((k) => [k, k]), f.estado, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="E4.f.cat={q:v$('c_q'),tipo:v$('c_t'),categoria:v$('c_c'),estado:v$('c_e')};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.cat={};loadTab()">Limpiar</button>${act('lic_catalogo', 'c', 'licForm()', '+ Nueva licencia', '')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Catálogo de licencias</caption><tr><th>Código</th><th>Licencia</th><th>Tipo / categoría</th><th>Revisión</th><th>Verificada</th><th>Componentes</th><th></th></tr>
${d.items.map((l) => `<tr><td><b>${l.codigo}</b></td><td>${esc(l.nombre)} ${esc(l.version)}${l.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}${l.activo ? '' : ' <span class="tag er">Inactiva</span>'}</td><td>${esc(l.tipo)} · ${esc(l.categoria)}</td><td>${vTag(l.estado_revision)}</td><td>${dia4(l.fecha_verificacion)}</td><td>${l.componentes}</td>
<td><button class="btn s sm" onclick="licVer('${l.codigo}')">Ver</button> ${act('lic_catalogo', 'u', `licForm('${l.codigo}')`, 'Editar')} ${act('lic_catalogo', 'd', `licDel('${l.codigo}')`, 'Eliminar', 'r')}</td></tr>`).join('') || '<tr><td colspan="7" class="mu">No hay licencias con esos filtros. Limpia los filtros o registra una nueva licencia.</td></tr>'}</table></div></div>`;
}
async function licVer(c) {
  const l = await g('/lic/catalogo/' + c); if (!l) return;
  e4Modal(`${l.nombre} ${l.version}`, `<p><span class="tag">${esc(l.tipo)}</span> <span class="tag">${esc(l.categoria)}</span> ${vTag(l.estado_revision)}</p>
<dl class="dl"><dt>Resumen de obligaciones</dt><dd>${esc(l.resumen_obligaciones)}</dd><dt>Atribución</dt><dd>${esc(l.atribucion) || '—'}</dd><dt>Redistribución</dt><dd>${esc(l.redistribucion) || '—'}</dd><dt>Modificación</dt><dd>${esc(l.modificacion) || '—'}</dd><dt>Restricciones</dt><dd>${esc(l.restricciones) || '—'}</dd>
<dt>Fuente verificable</dt><dd>${/^https?:/.test(l.fuente) ? `<a href="${esc(l.fuente)}" target="_blank" rel="noopener">${esc(l.fuente)}</a>` : esc(l.fuente)}</dd><dt>Fecha de verificación</dt><dd>${dia4(l.fecha_verificacion)}</dd></dl>
<h4>Componentes que la usan (${(l.software || []).length})</h4><p>${(l.software || []).map((s) => `<span class="tag">${esc(s.nombre)} ${esc(s.version)}</span>`).join(' ') || '<span class="mu">Ninguno todavía.</span>'}</p><p class="hint">Resumen informativo con fuente verificable; no sustituye la revisión legal.</p>`, null);
}
async function licForm(c) {
  const d = E4.cat, l = c ? await g('/lic/catalogo/' + c) : { tipo: 'Open Source', fecha_verificacion: hoy4() }; if (c && !l) return;
  const cats = (t) => (d.tipos[t] || []).map((k) => [k, k]);
  const m = e4Modal(c ? 'Editar licencia ' + c : 'Nueva licencia', `<div class="g2">${f4('l_n', 'Nombre *', i4('l_n', l.nombre))}${f4('l_v', 'Versión', i4('l_v', l.version))}
${f4('l_t', 'Tipo *', s4('l_t', Object.keys(d.tipos).map((k) => [k, k]), l.tipo))}${f4('l_c', 'Categoría *', s4('l_c', cats(l.tipo), l.categoria, 'Selecciona…'))}
${f4('l_f', 'Fuente verificable *', i4('l_f', l.fuente), 'Enlace al texto de la licencia o referencia del contrato.')}${f4('l_d', 'Fecha de verificación *', i4('l_d', l.fecha_verificacion, 'type="date" max="' + hoy4() + '"'))}</div>
${f4('l_r', 'Resumen de obligaciones * (mín. 10 caracteres)', `<textarea id="l_r" rows="2">${esc(l.resumen_obligaciones || '')}</textarea>`)}
<div class="g2">${f4('l_a', 'Atribución', i4('l_a', l.atribucion))}${f4('l_rd', 'Redistribución', i4('l_rd', l.redistribucion))}${f4('l_m', 'Modificación', i4('l_m', l.modificacion))}${f4('l_x', 'Restricciones', i4('l_x', l.restricciones))}
${c ? f4('l_e', 'Estado de revisión', s4('l_e', d.estados.map((k) => [k, k]), l.estado_revision)) : ''}</div>`, async () => {
    const b = { nombre: v$('l_n'), version: v$('l_v'), tipo: v$('l_t'), categoria: v$('l_c'), fuente: v$('l_f'), fecha_verificacion: v$('l_d'), resumen_obligaciones: v$('l_r'), atribucion: v$('l_a'), redistribucion: v$('l_rd'), modificacion: v$('l_m'), restricciones: v$('l_x') };
    if (c) b.estado_revision = v$('l_e'); const r = await (c ? api('PUT', '/lic/catalogo/' + c, b) : api('POST', '/lic/catalogo', b)); if (r.ok) r.msg = c ? 'Licencia actualizada' : 'Licencia registrada (' + r.codigo + ')'; return r;
  });
  $('#l_t').onchange = () => { $('#l_c').innerHTML = opts(cats(v$('l_t')), '', 'Selecciona…'); };
}
async function licDel(c) {
  if (!(await uiConfirm('Eliminar licencia', `Se eliminará ${c} del catálogo. Si tiene componentes o licencias adquiridas asociadas, el sistema no lo permitirá.`, 'Eliminar'))) return;
  const r = await api('DELETE', '/lic/catalogo/' + c); E4.err = r.ok ? '' : r.error; if (r.ok) toast('Licencia eliminada'); loadTab();
}

/* ---- HU-4.2 Inventario de software ---- */
function tLicSoftware() {
  const d = E4.sw; if (!d) return e4Skel(); const f = E4.f.sw || {};
  return `<span class="hu">HU-4.2 · Inventario de software</span><h2 class="h2s">Inventario de software</h2>${e4Err()}
<div class="card"><div class="g3"><div><label for="s_q">Buscar</label><input id="s_q" value="${esc(f.q || '')}" placeholder="Nombre, código o repositorio"></div><div><label for="s_t">Tipo</label>${s4('s_t', d.tipos.map((k) => [k, k]), f.tipo, 'Todos')}</div>
<div><label for="s_p">Proyecto</label>${s4('s_p', d.proyectos.map((p) => [p.codigo, p.nombre]), f.proyecto, 'Todos')}</div><div><label for="s_l">Licencia</label>${s4('s_l', d.licencias.map((l) => [l.codigo, l.nombre + ' ' + l.version]), f.licencia, 'Todas')}</div></div>
<label class="chk"><input type="checkbox" id="s_pe" ${f.pendiente ? 'checked' : ''}> Solo sin licencia confirmada</label> <label class="chk"><input type="checkbox" id="s_du" ${f.duplicados ? 'checked' : ''}> Solo posibles duplicados</label>
<div class="row"><button class="btn" onclick="E4.f.sw={q:v$('s_q'),tipo:v$('s_t'),proyecto:v$('s_p'),licencia:v$('s_l'),pendiente:chk4('s_pe')?'1':'',duplicados:chk4('s_du')?'1':''};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.sw={};loadTab()">Limpiar</button>${act('lic_software', 'c', 'swForm()', '+ Registrar software', '')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Inventario de software</caption><tr><th>Código</th><th>Componente</th><th>Tipo</th><th>Licencia</th><th>Proyecto</th><th>Revisión</th><th></th></tr>
${d.items.map((s) => `<tr><td><b>${s.codigo}</b></td><td>${esc(s.nombre)} ${esc(s.version)}${s.posible_duplicado ? ' <span class="tag warn" title="Coincide con ' + esc(s.posible_duplicado.join(', ')) + '">Posible duplicado</span>' : ''}${s.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</td><td>${esc(s.tipo)}</td>
<td>${s.licencia ? esc(s.licencia.nombre) : '<span class="tag warn">Pendiente de confirmar</span>'}</td><td>${s.proyecto ? esc(s.proyecto.nombre) : '—'}</td><td>${vTag(s.revision)}${s.incompatibilidad ? ' <span class="tag warn">Incompatibilidad potencial</span>' : ''}</td>
<td>${act('lic_software', 'u', `swForm('${s.codigo}')`, 'Editar')}</td></tr>`).join('') || '<tr><td colspan="7" class="mu">No hay componentes con esos filtros.</td></tr>'}</table></div></div>`;
}
async function swForm(c) {
  const d = E4.sw, s = c ? await g('/lic/software/' + c) : { tipo: 'Librería', fecha_incorporacion: hoy4() }; if (c && !s) return;
  e4Modal(c ? 'Editar ' + c : 'Registrar software', `<div class="g2">${f4('w_n', 'Nombre *', i4('w_n', s.nombre))}${f4('w_v', 'Versión *', i4('w_v', s.version))}${f4('w_t', 'Tipo *', s4('w_t', d.tipos.map((k) => [k, k]), s.tipo))}
${f4('w_r', 'Repositorio (http/https)', i4('w_r', s.repositorio))}${f4('w_l', 'Licencia del catálogo', s4('w_l', d.licencias.map((l) => [l.codigo, l.nombre + ' ' + l.version]), s.licencia && s.licencia.codigo, 'Sin confirmar'))}
${f4('w_p', 'Proyecto', s4('w_p', d.proyectos.map((p) => [p.codigo, p.nombre]), s.proyecto && s.proyecto.codigo, 'Ninguno'))}${f4('w_i', 'Fecha de incorporación', i4('w_i', s.fecha_incorporacion, 'type="date"'))}
${f4('w_u', 'Responsable', s4('w_u', d.responsables.map((u) => [u.id, u.nombre]), s.responsable_id))}</div>
<label class="chk"><input type="checkbox" id="w_pe" ${s.licencia_pendiente ? 'checked' : ''}> La licencia está pendiente de revisión (si no eliges una del catálogo)</label>${f4('w_o', 'Notas', i4('w_o', s.notas))}`, async () => {
    const b = { nombre: v$('w_n'), version: v$('w_v'), tipo: v$('w_t'), repositorio: v$('w_r'), licencia: v$('w_l'), licencia_pendiente: chk4('w_pe'), proyecto: v$('w_p'), fecha_incorporacion: v$('w_i'), responsable_id: v$('w_u'), notas: v$('w_o'), confirmar_duplicado: chk4('m_conf') };
    const r = await (c ? api('PUT', '/lic/software/' + c, b) : api('POST', '/lic/software', b)); if (r.ok) r.msg = c ? 'Software actualizado' : 'Software registrado (' + r.codigo + ')'; return r;
  });
}

/* ---- HU-4.3 Licencias adquiridas ---- */
function tLicAdq() {
  const d = E4.adq; if (!d) return e4Skel(); const f = E4.f.adq || {}, t = d.totales || {};
  return `<span class="hu">HU-4.3 · Licencias adquiridas</span><h2 class="h2s">Licencias comerciales adquiridas</h2>${e4Err()}
<div class="inds"><div class="ind"><b>${t.adquiridas ?? 0}</b><span>Unidades adquiridas</span></div><div class="ind"><b>${t.asignadas ?? 0}</b><span>Asignadas</span></div><div class="ind"><b>${t.disponibles ?? 0}</b><span>Disponibles</span></div></div>
<div class="card" style="margin-top:12px"><div class="g3"><div><label for="a_q">Buscar</label><input id="a_q" value="${esc(f.q || '')}" placeholder="Producto, proveedor o código"></div>
<div><label for="a_e">Estado</label>${s4('a_e', ['Vigente', 'Por vencer', 'Vencida', 'Sin vencimiento', 'Cancelada'].map((k) => [k, k]), f.estado, 'Todos')}</div><div><label for="a_m">Modalidad</label>${s4('a_m', d.modalidades.map((k) => [k, k]), f.modalidad, 'Todas')}</div>
<div><label for="a_v">Proveedor</label>${s4('a_v', d.proveedores.map((p) => [p.codigo, p.nombre]), f.proveedor, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="E4.f.adq={q:v$('a_q'),estado:v$('a_e'),modalidad:v$('a_m'),proveedor:v$('a_v')};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.adq={};loadTab()">Limpiar</button>${act('lic_adquiridas', 'c', 'adqForm()', '+ Registrar licencia adquirida', '')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Licencias adquiridas</caption><tr><th>Código</th><th>Producto</th><th>Proveedor</th><th>Modalidad</th><th>Uso</th><th>Vence</th><th>Estado</th><th></th></tr>
${d.items.map((a) => `<tr><td><b>${a.codigo}</b></td><td>${esc(a.producto)} ${esc(a.edicion)}${a.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</td><td>${esc(a.proveedor)}</td><td>${esc(a.modalidad)}</td>
<td>${a.limitada ? `<div class="meter" role="img" aria-label="${a.asignadas} de ${a.cantidad} asignadas"><i style="width:${Math.min(100, Math.round(a.asignadas * 100 / a.cantidad))}%"></i></div><span class="sm">${a.asignadas}/${a.cantidad} · ${a.disponibles} libres</span>` : '<span class="sm">Sin límite · ' + a.asignadas + ' asignadas</span>'}</td>
<td>${a.fecha_vencimiento ? dia4(a.fecha_vencimiento) + (a.dias_restantes !== null ? `<div class="sm mu">${a.dias_restantes >= 0 ? 'en ' + a.dias_restantes + ' d' : 'hace ' + -a.dias_restantes + ' d'}</div>` : '') : '—'}</td><td>${vTag(a.estado)}</td>
<td><button class="btn s sm" onclick="adqVer('${a.codigo}')">Ver</button> ${act('lic_adquiridas', 'u', `adqForm('${a.codigo}')`, 'Editar')}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">No hay licencias adquiridas con esos filtros.</td></tr>'}</table></div></div>`;
}
async function adqVer(c) {
  const a = await g('/lic/adquiridas/' + c); if (!a) return;
  e4Modal(`${a.producto} (${a.codigo})`, `<p>${vTag(a.estado)} <span class="tag">${esc(a.modalidad)}</span></p><dl class="dl"><dt>Proveedor</dt><dd>${esc(a.proveedor)}</dd><dt>Adquisición / vencimiento</dt><dd>${dia4(a.fecha_adquisicion)} → ${a.fecha_vencimiento ? dia4(a.fecha_vencimiento) : 'sin vencimiento'}</dd>
<dt>Cantidad</dt><dd>${a.limitada ? a.cantidad + ' (asignadas ' + a.asignadas + ', disponibles ' + a.disponibles + ')' : 'Sin límite'}</dd><dt>Condiciones</dt><dd>${esc(a.condiciones)}</dd><dt>Contrato</dt><dd>${a.contrato_restringido ? '<span class="tag">Restringido</span>' : esc(a.contrato_ref) || '—'}</dd>
<dt>Clave de activación</dt><dd><span id="clv">${esc(a.clave_mascara) || '—'}</span> ${a.clave_mascara && can('lic_adquiridas', 'u') ? `<button type="button" class="btn s sm" onclick="adqClave('${a.codigo}')">Mostrar (queda auditado)</button>` : ''}</dd></dl>
<h4>Asignaciones</h4>${a.asignaciones.length ? `<div class="tw"><table><tr><th>Destino</th><th>Cant.</th><th>Fecha</th><th>Estado</th></tr>${a.asignaciones.map((g) => `<tr><td>${esc(g.destino_tipo)}: ${esc(g.destino)}</td><td>${g.cantidad}</td><td>${dia4(g.fecha)}</td><td>${vTag(g.estado)}</td></tr>`).join('')}</table></div>` : '<p class="mu">Sin asignaciones.</p>'}`, null);
}
async function adqClave(c) { const r = await api('POST', '/lic/adquiridas/' + c + '/clave'); $('#clv').textContent = r.ok ? r.clave : r.error; }
async function adqForm(c) {
  const d = E4.adq, a = c ? await g('/lic/adquiridas/' + c) : { modalidad: 'Por usuario', limitada: true, fecha_adquisicion: hoy4() }; if (c && !a) return;
  const sw = await g('/lic/software'), cat = await g('/lic/catalogo');
  e4Modal(c ? 'Editar ' + c : 'Registrar licencia adquirida', `<div class="g2">${f4('q_v', 'Proveedor *', s4('q_v', d.proveedores.map((p) => [p.codigo, p.nombre]), a.proveedor_codigo, 'Selecciona…'))}${f4('q_p', 'Producto *', i4('q_p', a.producto))}${f4('q_e', 'Edición', i4('q_e', a.edicion))}
${f4('q_m', 'Modalidad *', s4('q_m', d.modalidades.map((k) => [k, k]), a.modalidad))}${f4('q_c', 'Cantidad adquirida', i4('q_c', a.cantidad, 'type="number" min="1"'), 'Déjala vacía si la licencia no tiene límite.')}
${f4('q_a', 'Fecha de adquisición *', i4('q_a', a.fecha_adquisicion, 'type="date"'))}${f4('q_x', 'Fecha de vencimiento', i4('q_x', a.fecha_vencimiento, 'type="date"'), 'Obligatoria salvo en licencias perpetuas.')}${f4('q_r', 'Referencia de contrato', i4('q_r', a.contrato_restringido ? '' : a.contrato_ref))}
${f4('q_l', 'Licencia del catálogo', s4('q_l', (cat ? cat.items : []).map((l) => [l.codigo, l.nombre + ' ' + l.version]), a.licencia && a.licencia.codigo, 'Ninguna'))}${f4('q_s', 'Software relacionado', s4('q_s', (sw ? sw.items : []).map((x) => [x.codigo, x.nombre + ' ' + x.version]), a.software && a.software.codigo, 'Ninguno'))}
${f4('q_y', 'Proyecto', s4('q_y', d.proyectos.map((p) => [p.codigo, p.nombre]), a.proyecto && a.proyecto.codigo, 'Ninguno'))}${f4('q_k', 'Clave de activación', i4('q_k', '', 'type="password" autocomplete="off"'), 'Se guarda cifrada. ' + (a.clave_mascara ? 'Actual: ' + esc(a.clave_mascara) + '. Déjala vacía para conservarla.' : ''))}</div>
${f4('q_o', 'Condiciones aplicables *', `<textarea id="q_o" rows="2">${esc(a.condiciones || '')}</textarea>`)}`, async () => {
    const cant = v$('q_c'), b = { proveedor: v$('q_v'), producto: v$('q_p'), edicion: v$('q_e'), modalidad: v$('q_m'), limitada: cant !== '', cantidad: cant, fecha_adquisicion: v$('q_a'), fecha_vencimiento: v$('q_x'), contrato_ref: v$('q_r'), licencia: v$('q_l'), software: v$('q_s'), proyecto: v$('q_y'), condiciones: v$('q_o'), clave: v$('q_k') };
    const r = await (c ? api('PUT', '/lic/adquiridas/' + c, b) : api('POST', '/lic/adquiridas', b)); if (r.ok) r.msg = c ? 'Licencia actualizada' : 'Licencia registrada (' + r.codigo + ')'; return r;
  });
}

/* ---- HU-4.4 Asignación y conciliación ---- */
function tLicAsg() {
  const d = E4.asg; if (!d || !E4.conc) return e4Skel(); const f = E4.f.asg || {}, t = E4.conc.totales;
  return `<span class="hu">HU-4.4 · Asignación y conciliación</span><h2 class="h2s">Asignación de licencias</h2>${e4Err()}
<div class="inds"><div class="ind"><b>${t.adquiridas ?? 0}</b><span>Adquiridas</span></div><div class="ind"><b>${t.asignadas ?? 0}</b><span>Asignadas</span></div><div class="ind"><b>${t.disponibles ?? 0}</b><span>Disponibles</span></div></div>
<div class="card" style="margin-top:12px"><h3>Conciliación: adquiridas = asignadas + disponibles</h3><div class="tw"><table><tr><th>Licencia</th><th>Adquiridas</th><th>Asignadas</th><th>Disponibles</th><th>Estado</th><th>Conciliación</th></tr>
${E4.conc.items.map((x) => `<tr><td><b>${x.codigo}</b> ${esc(x.producto)}</td><td>${x.limitada ? x.adquiridas : 'Sin límite'}</td><td>${x.asignadas}</td><td>${x.limitada ? x.disponibles : '—'}</td><td>${vTag(x.estado)}</td><td>${x.consistente ? '<span class="tag ok">Cuadra</span>' : '<span class="tag er">Inconsistente</span>'}</td></tr>`).join('')}</table></div></div>
<div class="card"><div class="g3"><div><label for="g_q">Buscar destinatario</label><input id="g_q" value="${esc(f.q || '')}"></div><div><label for="g_t">Tipo de destino</label>${s4('g_t', d.destinos.map((k) => [k, k]), f.destino_tipo, 'Todos')}</div>
<div><label for="g_e">Estado</label>${s4('g_e', [['Activa', 'Activa'], ['Liberada', 'Liberada']], f.estado, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="E4.f.asg={q:v$('g_q'),destino_tipo:v$('g_t'),estado:v$('g_e')};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.asg={};loadTab()">Limpiar</button>${act('lic_asignaciones', 'c', 'asgForm()', '+ Asignar licencia', '')}</div>
<div class="tw"><table><caption class="sr">Asignaciones</caption><tr><th>Licencia</th><th>Destino</th><th>Cant.</th><th>Fecha</th><th>Responsable</th><th>Estado</th><th></th></tr>
${d.items.map((g) => `<tr><td><b>${g.licencia}</b> ${esc(g.producto)}</td><td>${esc(g.destino_tipo)}: ${esc(g.destino)}${g.reasignada_de ? ' <span class="tag">Reasignada</span>' : ''}</td><td>${g.cantidad}</td><td>${dia4(g.fecha)}</td><td>${esc(g.responsable || '—')}</td><td>${vTag(g.estado)}${g.motivo_liberacion ? `<div class="sm mu">${esc(g.motivo_liberacion)}</div>` : ''}</td>
<td>${g.estado === 'Activa' ? act('lic_asignaciones', 'u', `asgLiberar(${g.id})`, 'Liberar') + ' ' + act('lic_asignaciones', 'u', `asgReasignar(${g.id})`, 'Reasignar') : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="mu">Sin asignaciones con esos filtros.</td></tr>'}</table></div></div>`;
}
function destCampos(d, p) { // campo de destino según el tipo elegido
  const t = v$(p + 't');
  return t === 'Usuario' ? f4(p + 'r', 'Usuario *', s4(p + 'r', d.usuarios.map((u) => [u.id, u.nombre]), '', 'Selecciona…')) : f4(p + 'r', t === 'Equipo' ? 'Nombre o identificador del equipo *' : t === 'Área' ? 'Nombre del área *' : 'Aplicación *', i4(p + 'r', '', t === 'Aplicación' ? 'list="apl_l"' : ''))
    + (t === 'Aplicación' ? `<datalist id="apl_l">${d.aplicaciones.map((a) => `<option value="${esc(a.nombre)}">`).join('')}</datalist>` : '');
}
function asgDest(p) { const t = v$(p + 't'), v = v$(p + 'r'); return t === 'Usuario' ? { destino_tipo: t, destino_ref: v } : { destino_tipo: t, destino_nombre: v }; }
function asgForm() {
  const d = E4.asg, ls = E4.adqLista.filter((a) => a.estado !== 'Cancelada');
  e4Modal('Asignar licencia', `<div class="g2">${f4('x_l', 'Licencia adquirida *', s4('x_l', ls.map((a) => [a.codigo, `${a.codigo} · ${a.producto} (${a.limitada ? a.disponibles + ' libres' : 'sin límite'}${a.estado === 'Vencida' ? ', VENCIDA' : ''})`]), '', 'Selecciona…'))}
${f4('x_t', 'Tipo de destinatario *', s4('x_t', d.destinos.map((k) => [k, k]), 'Usuario'))}<div id="x_d">${destCampos(d, 'x_')}</div>${f4('x_c', 'Cantidad', i4('x_c', 1, 'type="number" min="1"'))}${f4('x_f', 'Fecha', i4('x_f', hoy4(), 'type="date"'))}${f4('x_n', 'Nota', i4('x_n', ''))}</div>`,
    async () => { const r = await api('POST', '/lic/asignaciones', { licencia: v$('x_l'), ...asgDest('x_'), cantidad: v$('x_c'), fecha: v$('x_f'), nota: v$('x_n') }); if (r.ok) r.msg = 'Licencia asignada' + (r.disponibles !== null ? ` · quedan ${r.disponibles}` : ''); return r; });
  $('#x_t').onchange = () => { $('#x_d').innerHTML = destCampos(d, 'x_'); };
}
function asgLiberar(id) { e4Modal('Liberar licencia', f4('y_m', 'Motivo de la liberación *', i4('y_m', '')), async () => { const r = await api('POST', `/lic/asignaciones/${id}/liberar`, { motivo: v$('y_m') }); if (r.ok) r.msg = 'Licencia liberada'; return r; }, 'Liberar'); }
function asgReasignar(id) {
  const d = E4.asg; e4Modal('Reasignar licencia', `<div class="g2">${f4('z_t', 'Nuevo tipo de destinatario *', s4('z_t', d.destinos.map((k) => [k, k]), 'Usuario'))}<div id="z_d">${destCampos(d, 'z_')}</div></div>${f4('z_m', 'Motivo *', i4('z_m', ''))}`,
    async () => { const r = await api('POST', `/lic/asignaciones/${id}/reasignar`, { ...asgDest('z_'), motivo: v$('z_m') }); if (r.ok) r.msg = 'Licencia reasignada'; return r; }, 'Reasignar');
  $('#z_t').onchange = () => { $('#z_d').innerHTML = destCampos(d, 'z_'); };
}

/* ---- HU-4.5 Cumplimiento Open Source ---- */
function tLicCum() {
  const d = E4.cum; if (!d) return e4Skel(); const f = E4.f.cum || {};
  return `<span class="hu">HU-4.5 · Revisión de obligaciones Open Source</span><h2 class="h2s">Cumplimiento de licencias</h2>${e4Err()}<div class="banner" role="note">${esc(d.aviso)}</div>
<div class="card"><div class="g3"><div><label for="u_e">Estado de revisión</label>${s4('u_e', d.estados.map((k) => [k, k]), f.estado, 'Todos')}</div></div>
<label class="chk"><input type="checkbox" id="u_s" ${f.sin_licencia ? 'checked' : ''}> Solo sin licencia confirmada</label> <label class="chk"><input type="checkbox" id="u_i" ${f.incompatibilidad ? 'checked' : ''}> Solo con incompatibilidad potencial</label>
<div class="row"><button class="btn" onclick="E4.f.cum={estado:v$('u_e'),sin_licencia:chk4('u_s')?'1':'',incompatibilidad:chk4('u_i')?'1':''};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.cum={};loadTab()">Limpiar</button></div>
<div class="tw"><table><caption class="sr">Cumplimiento</caption><tr><th>Componente</th><th>Licencia</th><th>Obligaciones pendientes</th><th>Revisión</th><th>Última revisión</th><th></th></tr>
${d.items.map((s) => `<tr><td><b>${s.codigo}</b> ${esc(s.nombre)} ${esc(s.version)}</td><td>${s.licencia ? esc(s.licencia.nombre) : '<span class="tag warn">Sin confirmar</span>'}</td><td>${s.obligaciones_pendientes}/${s.obligaciones}</td><td>${vTag(s.revision)}${s.incompatibilidad ? ' <span class="tag warn">Incompatibilidad potencial</span>' : ''}</td>
<td>${s.ultima_revision ? dt(s.ultima_revision.fecha) + '<div class="sm mu">' + esc(s.ultima_revision.revisor || '') + '</div>' : '—'}</td><td><button class="btn s sm" onclick="cumVer('${s.codigo}')">Revisar</button></td></tr>`).join('') || '<tr><td colspan="6" class="mu">Sin componentes con esos filtros.</td></tr>'}</table></div></div>`;
}
async function cumVer(c) {
  const s = await g('/lic/software/' + c), x = await g('/lic/software/' + c + '/cumplimiento'); if (!s || !x) return;
  const OB = ['Atribución', 'Redistribución', 'Modificación', 'Aviso de licencia', 'Otra'];
  const m = e4Modal(`${s.nombre} ${s.version}`, `<p>${s.licencia ? '<span class="tag">' + esc(s.licencia.nombre) + '</span>' : '<span class="tag warn">Licencia sin confirmar</span>'} ${vTag(s.revision)}</p>
<h4>Obligaciones</h4>${x.obligaciones.map((o) => `<div class="li"><span><b>${esc(o.tipo)}</b> — ${esc(o.descripcion)}</span><select aria-label="Estado de la obligación" ${can('lic_cumplimiento', 'u') ? '' : 'disabled'} onchange="cumOb(${o.id},this.value,'${c}')">${opts(['Pendiente', 'Cumplida', 'No aplica'].map((k) => [k, k]), o.estado)}</select></div>`).join('') || '<p class="mu">Sin obligaciones registradas.</p>'}
${can('lic_cumplimiento', 'c') ? `<div class="g2"><div><label for="o_t">Tipo</label>${s4('o_t', OB.map((k) => [k, k]), '')}</div><div><label for="o_d">Descripción</label><input id="o_d"></div></div><button type="button" class="btn s sm" onclick="cumAddOb('${c}')">+ Añadir obligación</button>` : ''}
<h4>Historial de revisiones</h4>${x.revisiones.map((r) => `<div class="li"><span>${vTag(r.estado)} ${dt(r.fecha)} · ${esc(r.revisor || '')}<br><span class="sm">${esc(r.evaluacion)}${r.decision ? ' · Decisión: ' + esc(r.decision) : ''}${r.incompatibilidad ? ' · <b>Incompatibilidad potencial:</b> ' + esc(r.nota_incompatibilidad) : ''}</span></span></div>`).join('') || '<p class="mu">Aún no hay revisiones.</p>'}
${can('lic_cumplimiento', 'c') ? `<h4>Nueva revisión</h4><div class="g2"><div><label for="r_e">Estado *</label>${s4('r_e', E4.cum.estados.map((k) => [k, k]), 'En revisión')}</div><div><label for="r_d">Decisión (obligatoria si es Revisado)</label><input id="r_d"></div></div>
<label for="r_v">Evaluación * (mín. 10 caracteres)</label><textarea id="r_v" rows="2"></textarea><label class="chk"><input type="checkbox" id="r_i"> Se detecta una incompatibilidad potencial (requiere revisión humana)</label><label for="r_n">Descripción de la incompatibilidad</label><input id="r_n"><p class="hint">Es una señal de apoyo; el sistema no emite dictámenes legales.</p>` : ''}`,
    can('lic_cumplimiento', 'c') ? async () => { const r = await api('POST', `/lic/software/${c}/revisiones`, { estado: v$('r_e'), decision: v$('r_d'), evaluacion: v$('r_v'), incompatibilidad: chk4('r_i'), nota_incompatibilidad: v$('r_n') }); if (r.ok) r.msg = 'Revisión registrada'; return r; } : null, 'Registrar revisión');
}
async function cumOb(id, estado, c) { const r = await api('PUT', '/lic/obligaciones/' + id, { estado }); toast(r.ok ? 'Obligación actualizada' : r.error); }
async function cumAddOb(c) { const r = await api('POST', `/lic/software/${c}/obligaciones`, { tipo: v$('o_t'), descripcion: v$('o_d') }); if (!r.ok) { $('#md_err').innerHTML = `<div class="banner er" role="alert">${esc(r.error)}</div>`; return; } toast('Obligación añadida'); document.querySelector('dialog.md').close(); await loadTab(); cumVer(c); }

/* ---- HU-4.6 Alertas ---- */
function tLicAle() {
  const d = E4.ale; if (!d) return e4Skel(); const f = E4.f.ale || {}, c = d.contadores;
  return `<span class="hu">HU-4.6 · Alertas de cumplimiento</span><h2 class="h2s">Alertas de licencias</h2>${e4Err()}
<div class="inds"><div class="ind"><b>${c.Pendiente || 0}</b><span>Pendientes</span></div><div class="ind"><b>${c.Vencida || 0}</b><span>Vencidas</span></div><div class="ind"><b>${c.Atendida || 0}</b><span>Atendidas</span></div></div>
<div class="card" style="margin-top:12px"><div class="g3"><div><label for="e_e">Estado</label>${s4('e_e', ['Pendiente', 'Atendida', 'Vencida'].map((k) => [k, k]), f.estado, 'Todos')}</div><div><label for="e_c">Criticidad</label>${s4('e_c', ['Crítica', 'Alta', 'Media', 'Baja'].map((k) => [k, k]), f.criticidad, 'Todas')}</div><div><label for="e_t">Tipo</label>${s4('e_t', d.tipos.map((k) => [k, k]), f.tipo, 'Todos')}</div></div>
<p class="hint">Se avisa ${d.ventanas.join(', ')} días antes del vencimiento; cada aviso se genera una sola vez (sin duplicados).</p>
<div class="row"><button class="btn" onclick="E4.f.ale={estado:v$('e_e'),criticidad:v$('e_c'),tipo:v$('e_t')};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.ale={};loadTab()">Limpiar</button>${act('lic_alertas', 'u', 'aleCfg()', 'Configurar períodos')}${act('lic_alertas', 'u', 'aleGen()', 'Revisar ahora')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Alertas</caption><tr><th>Criticidad</th><th>Tipo</th><th>Mensaje</th><th>Fecha objetivo</th><th>Responsable</th><th>Estado</th><th></th></tr>
${d.items.map((a) => `<tr><td>${vTag(a.criticidad)}</td><td>${esc(a.tipo)}</td><td>${esc(a.mensaje)}${a.seguimiento ? `<div class="sm mu">Seguimiento: ${esc(a.seguimiento)}</div>` : ''}</td><td>${dia4(a.fecha_objetivo)}</td><td>${esc(a.responsable || '—')}</td><td>${vTag(a.estado_vista)}</td><td>${act('lic_alertas', 'u', `aleGest(${a.id})`, 'Gestionar')}</td></tr>`).join('') || '<tr><td colspan="7" class="mu">No hay alertas con esos filtros.</td></tr>'}</table></div></div>`;
}
function aleGest(id) {
  const x = E4.ale.items.find((a) => a.id === id);
  e4Modal('Gestionar alerta', `<p>${esc(x.mensaje)}</p>${f4('k_r', 'Responsable', s4('k_r', E4.ale.responsables.map((u) => [u.id, u.nombre]), x.responsable_id, 'Sin asignar'))}${f4('k_s', 'Seguimiento realizado', i4('k_s', x.seguimiento), 'Obligatorio para marcar la alerta como atendida.')}${f4('k_e', 'Estado', s4('k_e', [['Pendiente', 'Pendiente'], ['Atendida', 'Atendida']], x.estado))}`,
    async () => { const r = await api('PUT', '/lic/alertas/' + id, { responsable_id: v$('k_r'), seguimiento: v$('k_s'), estado: v$('k_e') }); if (r.ok) r.msg = 'Alerta actualizada'; return r; });
}
function aleCfg() { e4Modal('Períodos de alerta', f4('p_d', 'Días antes del vencimiento (separados por coma)', i4('p_d', E4.ale.ventanas.join(', ')), 'Ejemplo: 60, 30, 15, 7'), async () => { const r = await api('PUT', '/lic/alertas/config', { ventanas: v$('p_d') }); if (r.ok) r.msg = 'Períodos guardados'; return r; }); }
async function aleGen() { const r = await api('POST', '/lic/alertas/generar'); E4.err = r.ok ? '' : r.error; toast(r.ok ? 'Revisión ejecutada' : r.error); loadTab(); }

/* ---- HU-4.7 Evidencias ---- */
function tLicEvi() {
  const d = E4.evi; if (!d) return e4Skel(); const f = E4.f.evi || {};
  return `<span class="hu">HU-4.7 · Evidencias</span><h2 class="h2s">Evidencias de licenciamiento</h2>${e4Err()}
<div class="card"><div class="g3"><div><label for="v_q">Buscar</label><input id="v_q" value="${esc(f.q || '')}" placeholder="Título o código"></div><div><label for="v_t">Tipo</label>${s4('v_t', d.tipos.map((k) => [k, k]), f.tipo, 'Todos')}</div><div><label for="v_c">Clasificación</label>${s4('v_c', d.clasificaciones.map((k) => [k, k]), f.clasificacion, 'Todas')}</div></div>
<div class="row"><button class="btn" onclick="E4.f.evi={q:v$('v_q'),tipo:v$('v_t'),clasificacion:v$('v_c')};loadTab()">Filtrar</button><button class="btn s" onclick="E4.f.evi={};loadTab()">Limpiar</button>${act('lic_evidencias', 'c', 'eviForm()', '+ Registrar evidencia', '')}</div></div>
<div class="card"><div class="tw"><table><caption class="sr">Evidencias</caption><tr><th>Código</th><th>Título</th><th>Tipo</th><th>Clasificación</th><th>Relacionada con</th><th>Autor / fecha</th><th></th></tr>
${d.items.map((e) => `<tr><td><b>${e.codigo}</b></td><td>${esc(e.titulo)}${e.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}<div class="sm mu">v${esc(e.version)}</div></td><td>${esc(e.tipo)}</td><td>${vTag(e.clasificacion)}${e.restringida ? ' <span class="tag">Restringida</span>' : ''}</td>
<td>${[e.componente && e.componente.nombre, e.licencia_adquirida, e.proyecto && e.proyecto.nombre].filter(Boolean).map(esc).join(' · ') || '—'}</td><td>${esc(e.autor || '')}<div class="sm mu">${dt(e.fecha)}</div></td>
<td>${e.restringida ? '' : `<button class="btn s sm" onclick="eviAbrir('${e.codigo}')">Abrir</button>`} ${act('lic_evidencias', 'd', `eviDel('${e.codigo}')`, 'Eliminar', 'r')}</td></tr>`).join('') || '<tr><td colspan="7" class="mu">No hay evidencias con esos filtros.</td></tr>'}</table></div></div>`;
}
async function eviAbrir(c) {
  const r = await g('/lic/evidencias/' + c + '/contenido'); if (!r) { toast('No tienes permiso para abrir esta evidencia'); return; }
  if (r.enlace) { window.open(r.enlace, '_blank', 'noopener'); return; }
  const a = document.createElement('a'); a.href = r.datos; a.download = r.nombre; a.click();
}
async function eviDel(c) { if (!(await uiConfirm('Eliminar evidencia', `Se eliminará ${c}. La acción queda registrada en la bitácora.`, 'Eliminar'))) return; const r = await api('DELETE', '/lic/evidencias/' + c); E4.err = r.ok ? '' : r.error; if (r.ok) toast('Evidencia eliminada'); loadTab(); }
function eviForm() {
  const d = E4.evi;
  e4Modal('Registrar evidencia', `<div class="g2">${f4('n_t', 'Título *', i4('n_t', ''))}${f4('n_y', 'Tipo *', s4('n_y', d.tipos.map((k) => [k, k]), '', 'Selecciona…'))}${f4('n_c', 'Clasificación de acceso *', s4('n_c', d.clasificaciones.map((k) => [k, k]), 'Interna'))}${f4('n_v', 'Versión', i4('n_v', '1.0'))}
${f4('n_s', 'Componente', s4('n_s', E4.swLista.map((s) => [s.codigo, s.nombre + ' ' + s.version]), '', 'Ninguno'))}${f4('n_a', 'Licencia adquirida', s4('n_a', E4.adqLista.map((a) => [a.codigo, a.codigo + ' · ' + a.producto]), '', 'Ninguna'))}${f4('n_p', 'Proyecto', s4('n_p', E4.pryLista.map((p) => [p.codigo, p.nombre]), '', 'Ninguno'))}</div>
<p class="hint">Relaciona la evidencia con al menos un componente, una licencia adquirida o un proyecto.</p><div class="g2">${f4('n_l', 'Enlace (http/https)', i4('n_l', ''))}${f4('n_f', 'o archivo (PDF, PNG, JPG, TXT · máx. 200 KB)', '<input id="n_f" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt">')}</div>`,
    async () => {
      const b = { titulo: v$('n_t'), tipo: v$('n_y'), clasificacion: v$('n_c'), version: v$('n_v'), componente: v$('n_s'), licencia_adquirida: v$('n_a'), proyecto: v$('n_p'), enlace: v$('n_l') }, fl = $('#n_f').files[0];
      if (!b.enlace && fl) { if (fl.size > 200 * 1024) return { ok: false, error: 'El archivo no puede superar los 200 KB.' }; b.archivo_nombre = fl.name; b.archivo = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(fl); }); }
      const r = await api('POST', '/lic/evidencias', b); if (r.ok) r.msg = 'Evidencia registrada (' + r.codigo + ')'; return r;
    });
}

/* ---- HU-4.8 Reportes ---- */
function tLicRep() {
  const d = E4.rep; if (!d) return e4Skel(); const f = E4.f.rep || {}, t = E4.repTipo || 'vencimientos';
  return `<span class="hu">HU-4.8 · Reportes de licenciamiento</span><h2 class="h2s">Reportes</h2>${e4Err()}
<div class="card"><div class="g3"><div><label for="t_t">Reporte</label>${s4('t_t', Object.entries(d.tipos), t)}</div><div><label for="t_c">Fecha de corte</label><input id="t_c" type="date" value="${esc(f.corte || '')}"></div>
<div><label for="t_p">Proveedor</label>${s4('t_p', (E4.provs || []).map((p) => [p.codigo, p.nombre]), f.proveedor, 'Todos')}</div><div><label for="t_y">Proyecto</label>${s4('t_y', (E4.proys || []).map((p) => [p.codigo, p.nombre]), f.proyecto, 'Todos')}</div>
<div><label for="t_d">Vencen en los próximos (días)</label><input id="t_d" type="number" min="1" value="${esc(f.dias || '')}"></div></div>
<div class="row"><button class="btn" onclick="repGen()">Generar reporte</button><button class="btn s" onclick="E4.f.rep={};E4.repTipo='vencimientos';loadTab()">Limpiar</button>
${act('lic_reportes', 'c', "repExp('pdf')", 'Exportar PDF')}${act('lic_reportes', 'c', "repExp('xlsx')", 'Exportar Excel')}${act('lic_reportes', 'c', "repExp('csv')", 'Exportar CSV')}</div>${can('lic_reportes', 'c') ? '' : '<p class="hint">Tu rol puede consultar reportes pero no exportarlos.</p>'}</div>
<div class="card"><h3>${esc(d.titulo)}</h3><p class="hint">Generado ${esc(d.fecha_generacion)} · Corte ${dia4(d.fecha_corte)} · Filtros: ${esc(d.filtros)}</p>
<div class="inds">${d.resumen.map(([k, v]) => `<div class="ind"><b>${v}</b><span>${esc(k)}</span></div>`).join('')}</div>
<div class="tw" style="margin-top:12px"><table><caption class="sr">${esc(d.titulo)}</caption><tr>${d.columnas.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${d.filas.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${d.columnas.length}" class="mu">No hay datos para esos filtros.</td></tr>`}</table></div></div>`;
}
const repQ = () => ({ corte: v$('t_c'), proveedor: v$('t_p'), proyecto: v$('t_y'), dias: v$('t_d') });
function repGen() { E4.repTipo = v$('t_t'); E4.f.rep = repQ(); loadTab(); }
async function repExp(fm) {
  const q = qs({ ...repQ(), formato: fm }), r = await fetch('/api/lic/reportes/' + v$('t_t') + '?' + q, { credentials: 'same-origin' });
  if (!r.ok) { E4.err = (await r.json().catch(() => ({}))).error || 'No se pudo exportar.'; return R(); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `licencias-${v$('t_t')}-${hoy4()}.${fm}`; a.click(); toast('Reporte exportado (' + fm.toUpperCase() + ')');
}

Object.assign(TABS_EXTRA, { lic_catalogo: tLicCatalogo, lic_software: tLicSoftware, lic_adquiridas: tLicAdq, lic_asignaciones: tLicAsg, lic_cumplimiento: tLicCum, lic_alertas: tLicAle, lic_evidencias: tLicEvi, lic_reportes: tLicRep });
