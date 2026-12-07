/* Épica 5 – Gestión de implementación en cloud (HU-5.1 a HU-5.10).
   Reutiliza helpers de licencias.js (e4Modal, f4, i4, s4, vTag, dia4, hoy4) y de app.js/operaciones.js (g, api, act, esc, opts, qs, dt, v$). */
var C5 = { sub: 'resumen', f: {}, err: '', d: {}, sel: null };
const C5SUBS = [['resumen', 'Resumen', 'cloud_apps'], ['apps', 'Aplicaciones y ambientes', 'cloud_apps'], ['prov', 'Proveedores', 'cloud_prov'], ['cfg', 'Variables y secretos', 'cloud_cfg'], ['pipe', 'Pipelines CI/CD', 'cloud_pipe'],
  ['desp', 'Despliegues', 'cloud_desp'], ['mon', 'Monitoreo y alertas', 'cloud_mon'], ['costos', 'Costos', 'cloud_costos'], ['hist', 'Historial', 'cloud_desp']];
const c5Err = () => (C5.err ? `<div class="banner er" role="alert">${esc(C5.err)}</div>` : '');
const clTag = (e) => `<span class="tag ${['Caído', 'Fallido', 'Fallida', 'Rechazado', 'Crítica', 'Alta', 'Revertido', 'Deshabilitado', 'Retirada'].includes(e) ? 'er' : ['Degradado', 'Solicitado', 'Borrador', 'Sin publicar', 'Abierta', 'Media', 'Reconocida', 'En mantenimiento', 'Cancelado', 'Omitida'].includes(e) ? 'warn' : ['Operativo', 'Verificado', 'Habilitado', 'Activa', 'Correcta', 'Exitosa', 'Resuelta', 'Aprobado', 'Publicado'].includes(e) ? 'ok' : ''}">${esc(e)}</span>`;
const c5Ver = (v) => (v ? esc(v) : '<span class="mu">—</span>');
const c5Users = () => (C5.d.res ? C5.d.res.usuarios : (C5.d.usuarios || []));
const c5UserSel = (id, sel) => s4(id, c5Users().map((u) => [u.id, u.nombre]), sel, 'Selecciona…');

Object.assign(LOAD_EXTRA, {
  async cloud_apps() {
    const s = C5.sub, d = C5.d;
    d.res = d.res || await g('/cloud/resumen'); if (s === 'resumen') d.res = await g('/cloud/resumen');
    if (['resumen', 'apps', 'cfg', 'pipe', 'desp', 'costos', 'hist', 'mon'].includes(s)) d.apps = (await g('/cloud/apps') || { items: [] }).items;
    if (s === 'prov') d.prov = (await g('/cloud/proveedores') || { items: [] }).items;
    if (s === 'resumen' || s === 'mon') { d.mon = await g('/cloud/monitoreo'); d.alertas = (await g('/cloud/alertas') || { items: [] }).items; }
    if (s === 'mon') d.err = (await g('/cloud/errores') || { items: [] }).items;
    if (s === 'cfg' && C5.sel) d.cfg = await g(`/cloud/ambientes/${C5.sel}/config`);
    if (s === 'cfg') { const a = (d.apps || []).find((x) => x.codigo === C5.app) || (d.apps || [])[0]; if (a) { C5.app = a.codigo; d.matriz = await g(`/cloud/apps/${a.codigo}/config`); } }
    if (s === 'pipe') { d.pipes = (await g('/cloud/pipelines') || { items: [] }).items; d.ejec = (await g('/cloud/ejecuciones?' + qs(C5.f.ej || {})) || { items: [] }).items; }
    if (s === 'desp') d.desp = (await g('/cloud/despliegues?' + qs(C5.f.dp || {})) || { items: [] }).items;
    if (s === 'hist') d.hist = (await g('/cloud/despliegues?' + qs(C5.f.hi || {})) || { items: [] }).items;
    if (s === 'costos') d.costos = await g('/cloud/costos?' + qs(C5.f.co || {}));
  },
});
function cSub(s) { C5.sub = s; C5.err = ''; C5.sel = null; loadTab(); }
const cTabs = () => `<div class="subtabs" role="tablist" aria-label="Secciones de Gestión cloud">${C5SUBS.filter((x) => can(x[2], 'r')).map(([k, n]) => `<button role="tab" aria-selected="${C5.sub === k}" class="${C5.sub === k ? 'on' : ''}" onclick="cSub('${k}')">${n}</button>`).join('')}</div>`;
function tCloud() {
  if (!C5SUBS.some((x) => x[0] === C5.sub && can(x[2], 'r'))) C5.sub = 'resumen';
  const body = { resumen: cResumen, apps: cApps, prov: cProv, cfg: cCfg, pipe: cPipe, desp: cDesp, mon: cMon, costos: cCostos, hist: cHist }[C5.sub]();
  return `<span class="hu">Épica 5 · Implementación en cloud</span><h2 class="h2s">Gestión de implementación en cloud</h2>${cTabs()}${c5Err()}${body}`;
}
TABS_EXTRA.cloud_apps = tCloud;
const cCaja = (a, t) => `<div class="card"><div class="tw"><table><caption class="sr">${t}</caption>${a}</table></div></div>`;

/* ---- Resumen ---- */
function cResumen() {
  const r = C5.d.res; if (!r) return e4Skel(); const m = C5.d.mon, al = (C5.d.alertas || []).filter((a) => a.estado !== 'Resuelta').slice(0, 5);
  return `<div class="inds kpi"><div class="ind"><b>${r.apps}</b><span>Aplicaciones</span><small>${r.ambientes} ambientes · ${r.operativos} operativos</small></div>
<div class="ind"><b>${r.proveedores_habilitados}</b><span>Proveedores habilitados</span><small>Solo con ellos se despliega</small></div>
<div class="ind"><b>${r.pendientes_aprobacion}</b><span>Pendientes de aprobación</span><small>Despliegues solicitados</small></div>
<div class="ind"><b>${r.despliegues_30d}</b><span>Despliegues (30 días)</span><small>${r.fallidos_30d} fallido(s) o revertido(s)</small></div>
<div class="ind"><b>${r.alertas_abiertas}</b><span>Alertas abiertas</span><small>Monitoreo y costos</small></div></div>
<div class="g2" style="margin-top:12px"><div class="card"><h3>Estado de ambientes</h3>${m ? m.items.map((e) => `<div class="li"><span><b>${esc(e.app)}</b> · ${e.tipo} ${clTag(e.estado)}<br><span class="sm mu">${c5Ver(e.version)} · ${e.disponibilidad_pct === null ? 'sin comprobaciones' : 'disponibilidad ' + e.disponibilidad_pct + ' %'}</span></span></div>`).join('') : '<p class="mu">Sin acceso al monitoreo.</p>'}</div>
<div class="card"><h3>Alertas por atender</h3>${al.length ? al.map((a) => `<div class="li"><span>${clTag(a.severidad)} <b>${esc(a.tipo)}</b> · ${esc(a.app)} ${esc(a.ambiente)}<br><span class="sm mu">${esc(a.mensaje)}</span></span></div>`).join('') : '<p class="mu">Sin alertas abiertas.</p>'}</div></div>
<div class="banner" role="note"><b>Cómo funciona:</b> el sistema controla y deja constancia del ciclo de publicación (aprobación → publicación → verificación → rollback). La publicación en sí la ejecuta el pipeline de CI/CD o el proveedor. Los costos se registran con su fuente; no se consultan automáticamente.</div>`;
}

/* ---- HU-5.1 Aplicaciones y ambientes ---- */
function cApps() {
  const a = C5.d.apps; if (!a) return e4Skel();
  return `<div class="row">${act('cloud_apps', 'c', 'cAppForm()', '+ Registrar aplicación', '')}</div>` + (a.map((x) => `<div class="card"><h3>${esc(x.nombre)} <span class="sm mu">${x.codigo}</span> ${clTag(x.estado)}${x.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</h3>
<p class="sm"><b>Repositorio:</b> <a href="${esc(x.repositorio)}" target="_blank" rel="noopener noreferrer">${esc(x.repositorio)}</a> · <b>Tecnología:</b> ${esc(x.tecnologia)} · <b>Responsable:</b> ${esc(x.responsable ? x.responsable.nombre : '—')} ${act('cloud_apps', 'u', `cAppForm('${x.codigo}')`, 'Editar')}</p>
<div class="tw"><table><caption class="sr">Ambientes de ${esc(x.nombre)}</caption><tr><th>Ambiente</th><th>Estado</th><th>Versión publicada</th><th>Proveedor</th><th>Política</th><th></th></tr>
${x.ambientes.map((e) => `<tr><td><b>${e.tipo}</b><br><span class="sm mu">${e.url ? esc(e.url) : 'sin URL'}</span></td><td>${clTag(e.estado)}</td><td>${c5Ver(e.version_actual)}${e.ultima_publicacion ? `<br><span class="sm mu">${dt(e.ultima_publicacion)}</span>` : ''}</td>
<td>${e.proveedor ? esc(e.proveedor.nombre) + ' ' + clTag(e.proveedor.estado) : '<span class="mu">Sin proveedor</span>'}</td><td class="sm">${e.requiere_aprobacion ? `Aprobación (${e.aprobaciones_min})` : 'Sin aprobación'}${e.requiere_pipeline ? ' · exige CI' : ''}</td>
<td>${act('cloud_apps', 'u', `cAmbForm(${e.id},'${x.codigo}')`, 'Configurar')} <button class="btn s sm" onclick="cSel(${e.id},'${x.codigo}')">Variables</button></td></tr>`).join('')}</table></div></div>`).join('') || '<div class="card"><p class="mu">Aún no hay aplicaciones registradas.</p></div>');
}
function cSel(id, app) { C5.sub = 'cfg'; C5.sel = id; C5.app = app; loadTab(); }
function cAppForm(c) {
  const a = c && C5.d.apps.find((x) => x.codigo === c) || { tecnologia: 'Node.js' };
  e4Modal(c ? 'Editar aplicación' : 'Registrar aplicación', `<div class="g2">${f4('a_n', 'Nombre *', i4('a_n', a.nombre))}${f4('a_t', 'Tecnología *', i4('a_t', a.tecnologia))}${f4('a_r', 'Repositorio (URL) *', i4('a_r', a.repositorio, 'placeholder="https://github.com/…"'))}${f4('a_p', 'Responsable *', c5UserSel('a_p', a.responsable && a.responsable.id))}
${c ? f4('a_e', 'Estado', s4('a_e', ['Activa', 'En mantenimiento', 'Retirada'].map((k) => [k, k]), a.estado)) : ''}</div>${f4('a_d', 'Descripción', i4('a_d', a.descripcion))}${c ? '' : '<p class="sm mu">Se crean los ambientes Desarrollo, Pruebas y Producción (Producción exige aprobación).</p>'}`,
    async () => { const b = { nombre: v$('a_n'), tecnologia: v$('a_t'), repositorio: v$('a_r'), responsable_id: v$('a_p'), descripcion: v$('a_d') }; if (c) b.estado = v$('a_e'); const r = await api(c ? 'PUT' : 'POST', c ? '/cloud/apps/' + c : '/cloud/apps', b); if (r.ok) r.msg = c ? 'Aplicación actualizada' : 'Aplicación registrada'; return r; }, 'Guardar');
}
async function cAmbForm(id, app) {
  const provs = ((await g('/cloud/proveedores')) || { items: [] }).items;
  const e = C5.d.apps.find((x) => x.codigo === app).ambientes.find((y) => y.id === id), us = c5Users();
  const lista = (nm, sel) => `<fieldset class="chk-set"><legend>${nm}</legend>${us.map((u) => `<label class="chk"><input type="checkbox" name="${nm === 'Aprobadores' ? 'ap' : 'ej'}" value="${u.id}" ${sel.includes(u.id) ? 'checked' : ''}> ${esc(u.nombre)}</label>`).join('')}<div class="hint">Sin selección = cualquier usuario con el permiso.</div></fieldset>`;
  const ids = (n) => [...document.querySelectorAll(`input[name=${n}]:checked`)].map((x) => +x.value);
  e4Modal('Configurar ambiente ' + e.tipo, `<div class="g2">${f4('e_u', 'URL pública', i4('e_u', e.url, 'placeholder="https://mi-app.onrender.com"'), 'Se usa para verificar la publicación.')}${f4('e_s', 'Ruta de salud', i4('e_s', e.ruta_salud))}
${f4('e_p', 'Proveedor del ambiente', `<select id="e_p"><option value="">Sin proveedor</option>${provs.filter((p) => p.ambiente === e.tipo).map((p) => `<option value="${p.id}" ${e.proveedor && e.proveedor.codigo === p.codigo ? 'selected' : ''}>${esc(p.proveedor + ' · ' + p.servicio + ' (' + p.estado + ')')}</option>`).join('')}</select>`)}
${f4('e_a', 'Aprobaciones requeridas', i4('e_a', e.aprobaciones_min, 'type="number" min="1" max="5"'))}${f4('e_l', 'Umbral de latencia (ms)', i4('e_l', e.umbral_latencia_ms, 'type="number" min="50"'))}${f4('e_f', 'Fallos consecutivos para alertar', i4('e_f', e.umbral_fallos, 'type="number" min="1" max="10"'))}
${f4('e_b', 'Presupuesto mensual', i4('e_b', e.presupuesto_mensual == null ? '' : e.presupuesto_mensual, 'type="number" min="0" step="0.01"'))}${f4('e_m', 'Moneda', i4('e_m', e.moneda, 'maxlength="3"'))}</div>
<label class="chk"><input type="checkbox" id="e_ra" ${e.requiere_aprobacion ? 'checked' : ''}> Exigir aprobación antes de publicar</label> <label class="chk"><input type="checkbox" id="e_rp" ${e.requiere_pipeline ? 'checked' : ''}> Exigir pipeline exitoso para la versión</label>
<div class="g2">${lista('Aprobadores', e.aprobadores)}${lista('Ejecutores', e.ejecutores)}</div>`,
    async () => { const b = { url: v$('e_u'), ruta_salud: v$('e_s'), proveedor_id: v$('e_p') || null, aprobaciones_min: +v$('e_a'), umbral_latencia_ms: +v$('e_l'), umbral_fallos: +v$('e_f'), presupuesto_mensual: v$('e_b'), moneda: v$('e_m'),
      requiere_aprobacion: $('#e_ra').checked, requiere_pipeline: $('#e_rp').checked, aprobadores: ids('ap'), ejecutores: ids('ej') };
      const r = await api('PUT', '/cloud/ambientes/' + id, b); if (r.ok) r.msg = 'Ambiente actualizado'; return r; }, 'Guardar');
}

/* ---- HU-5.2 Proveedores ---- */
function cProv() {
  const p = C5.d.prov; if (!p) return e4Skel();
  return `<div class="row">${act('cloud_prov', 'c', 'cProvForm()', '+ Registrar proveedor o servicio', '')}</div>` + cCaja(`<tr><th>Código</th><th>Proveedor · servicio</th><th>Región</th><th>Ambiente</th><th>Responsable</th><th>Credenciales (referencia)</th><th>Estado</th><th></th></tr>
${p.map((x) => `<tr><td><b>${x.codigo}</b></td><td>${esc(x.proveedor)} · ${esc(x.servicio)}${x.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</td><td>${esc(x.region)}</td><td>${x.ambiente}</td><td>${esc(x.responsable ? x.responsable.nombre : '—')}</td><td class="sm">${esc(x.credencial_ref) || '<span class="mu">Sin referencia</span>'}</td><td>${clTag(x.estado)}</td>
<td>${act('cloud_prov', 'u', `cProvForm('${x.codigo}')`, 'Editar')} ${x.estado !== 'Habilitado' ? act('cloud_prov', 'u', `cProvEst('${x.codigo}','Habilitado')`, 'Habilitar') : act('cloud_prov', 'u', `cProvEst('${x.codigo}','Deshabilitado')`, 'Deshabilitar')}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">Sin proveedores registrados.</td></tr>'}`, 'Proveedores cloud');
}
async function cProvEst(c, estado) { const r = await api('PUT', '/cloud/proveedores/' + c, { estado }); if (r.ok) { toast('Proveedor ' + estado.toLowerCase()); C5.err = ''; } else C5.err = r.error; loadTab(); }
function cProvForm(c) {
  const p = c && C5.d.prov.find((x) => x.codigo === c) || { proveedor: 'Render', ambiente: 'Producción' };
  e4Modal(c ? 'Editar proveedor' : 'Registrar proveedor o servicio', `<div class="g2">${f4('p_n', 'Proveedor *', i4('p_n', p.proveedor))}${f4('p_s', 'Servicio *', i4('p_s', p.servicio, 'placeholder="Web Service, Base de datos…"'))}${f4('p_r', 'Región *', i4('p_r', p.region))}${f4('p_a', 'Ambiente *', s4('p_a', ['Desarrollo', 'Pruebas', 'Producción'].map((k) => [k, k]), p.ambiente))}${f4('p_p', 'Responsable *', c5UserSel('p_p', p.responsable && p.responsable.id))}</div>
${f4('p_c', 'Referencia de credenciales', i4('p_c', p.credencial_ref, 'placeholder="Nombre de la variable o del gestor de secretos"'), 'Solo una referencia. NUNCA pegues aquí la clave o el token: se rechaza.')}${f4('p_o', 'Notas', i4('p_o', p.notas))}`,
    async () => { const b = { proveedor: v$('p_n'), servicio: v$('p_s'), region: v$('p_r'), ambiente: v$('p_a'), responsable_id: v$('p_p'), credencial_ref: v$('p_c'), notas: v$('p_o') }; const r = await api(c ? 'PUT' : 'POST', c ? '/cloud/proveedores/' + c : '/cloud/proveedores', b); if (r.ok) r.msg = 'Proveedor guardado'; return r; }, 'Guardar');
}

/* ---- HU-5.4 Variables y secretos ---- */
function cCfg() {
  const apps = C5.d.apps; if (!apps) return e4Skel(); const m = C5.d.matriz, app = apps.find((x) => x.codigo === C5.app);
  const selApp = `<div class="card"><div class="g3"><div><label for="c_app">Aplicación</label>${s4('c_app', apps.map((x) => [x.codigo, x.nombre]), C5.app)}</div></div><div class="row"><button class="btn" onclick="C5.app=v$('c_app');C5.sel=null;loadTab()">Ver</button></div></div>`;
  if (!app) return selApp + '<p class="mu">Registra una aplicación primero.</p>';
  const matriz = m ? cCaja(`<tr><th>Variable</th>${m.ambientes.map((a) => `<th>${a}</th>`).join('')}</tr>${m.items.map((i) => `<tr><td><b>${esc(i.clave)}</b> ${i.secreto ? '<span class="tag warn">Secreto</span>' : ''}</td>${m.ambientes.map((a) => `<td>${i.ambientes[a] === undefined ? '<span class="mu">—</span>' : esc(i.ambientes[a])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${m.ambientes.length + 1}" class="mu">Sin variables.</td></tr>`}`, 'Variables por ambiente') : '';
  const cfg = C5.d.cfg;
  return selApp + `<h3>Separación por ambiente</h3><p class="sm mu">Los secretos se guardan cifrados y no se pueden ver ni recuperar desde esta pantalla; solo se reemplazan o rotan.</p>${matriz}
<div class="card"><h3>Administrar variables de un ambiente</h3><div class="row">${app.ambientes.map((e) => `<button class="btn ${C5.sel === e.id ? '' : 's'}" onclick="C5.sel=${e.id};loadTab()">${e.tipo}</button>`).join('')}</div>
${cfg ? `<div class="row">${act('cloud_cfg', 'c', `cCfgForm(${C5.sel})`, '+ Variable o secreto', '')}</div>` + `<div class="tw"><table><caption class="sr">Variables del ambiente</caption><tr><th>Clave</th><th>Valor</th><th>Versión</th><th>Último cambio</th><th></th></tr>
${cfg.items.map((v) => `<tr><td><b>${esc(v.clave)}</b>${v.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</td><td>${v.secreto ? `<span class="tag warn">Secreto</span> •••••• <span class="sm mu">(huella ${esc(v.huella)})</span>` : esc(v.valor)}</td><td>${v.version}</td><td>${v.rotado ? 'Rotado ' + dt(v.rotado) : dt(v.actualizado)}</td>
<td>${v.secreto ? act('cloud_cfg', 'u', `cRotar(${C5.sel},'${v.clave}')`, 'Rotar') : act('cloud_cfg', 'c', `cCfgForm(${C5.sel},'${v.clave}')`, 'Cambiar')} ${act('cloud_cfg', 'd', `cCfgDel(${C5.sel},'${v.clave}')`, 'Eliminar')}</td></tr>`).join('') || '<tr><td colspan="5" class="mu">Sin variables en este ambiente.</td></tr>'}</table></div>` : '<p class="mu">Elige un ambiente para administrar sus variables.</p>'}</div>`;
}
function cCfgForm(amb, clave) {
  e4Modal(clave ? 'Cambiar ' + clave : 'Nueva variable o secreto', `${f4('v_k', 'Clave *', i4('v_k', clave || '', clave ? 'readonly' : 'placeholder="DATABASE_URL"'), 'MAYÚSCULAS, números y guion bajo.')}${f4('v_v', 'Valor *', '<input id="v_v" type="password" autocomplete="off">', 'Si es secreto, se cifra y no se vuelve a mostrar.')}
<label class="chk"><input type="checkbox" id="v_s"> Es un secreto (contraseña, token, clave)</label>`,
    async () => { const r = await api('PUT', `/cloud/ambientes/${amb}/config`, { clave: v$('v_k'), valor: $('#v_v').value, secreto: $('#v_s').checked }); if (r.ok) r.msg = 'Variable guardada'; return r; }, 'Guardar');
}
function cRotar(amb, clave) {
  e4Modal('Rotar secreto ' + clave, `${f4('r_v', 'Nuevo valor *', '<input id="r_v" type="password" autocomplete="off">', 'Debe ser distinto al actual. Actualiza también el valor en el proveedor.')}`,
    async () => { const r = await api('POST', `/cloud/ambientes/${amb}/config/${clave}/rotar`, { valor: $('#r_v').value }); if (r.ok) r.msg = 'Secreto rotado'; return r; }, 'Rotar');
}
async function cCfgDel(amb, clave) { if (!(await uiConfirm('Eliminar variable', `¿Eliminar ${clave}? Esta acción queda registrada.`))) return; const r = await api('DELETE', `/cloud/ambientes/${amb}/config/${clave}`); if (r.ok) { toast('Variable eliminada'); C5.err = ''; } else C5.err = r.error; loadTab(); }

/* ---- HU-5.3 Pipelines ---- */
function cPipe() {
  const p = C5.d.pipes; if (!p) return e4Skel(); const f = C5.f.ej || {};
  return `<div class="row">${act('cloud_pipe', 'u', 'cPipeForm()', '+ Definir pipeline', '')}</div>
${p.map((x) => `<div class="card"><h3>${esc(x.nombre)} <span class="sm mu">${esc(x.app.nombre)}</span>${x.ejemplo ? ' <span class="tag">Ejemplo</span>' : ''}</h3><p class="sm">${x.etapas.map((e, i) => `${i + 1}. ${esc(e.nombre)} <span class="tag ${e.obligatoria ? '' : 'warn'}">${e.obligatoria ? 'obligatoria' : 'opcional'}</span>`).join(' → ')}</p>
<div class="row">${act('cloud_pipe', 'c', `cEjForm(${x.id})`, 'Registrar ejecución', '')}</div></div>`).join('') || '<div class="card"><p class="mu">Sin pipelines definidos.</p></div>'}
<div class="card"><h3>Ejecuciones</h3><div class="row"><div>${s4('x_e', ['Exitosa', 'Fallida'].map((k) => [k, k]), f.estado, 'Todas')}</div><button class="btn" onclick="C5.f.ej={estado:v$('x_e')};loadTab()">Filtrar</button></div>
<div class="tw"><table><caption class="sr">Ejecuciones de pipeline</caption><tr><th>Código</th><th>App</th><th>Versión</th><th>Commit</th><th>Estado</th><th>Duración</th><th>Origen</th><th>Fecha</th><th></th></tr>
${(C5.d.ejec || []).map((e) => `<tr><td><b>${e.codigo}</b></td><td>${esc(e.app)}</td><td>${esc(e.version)}</td><td>${esc((e.commit || '').slice(0, 7)) || '—'}</td><td>${clTag(e.estado)}</td><td>${(e.duracion_ms / 1000).toFixed(1)} s</td><td>${esc(e.origen)}</td><td>${dt(e.fecha)}</td><td><button class="btn s sm" onclick="cEjVer('${e.codigo}')">Ver etapas y log</button></td></tr>`).join('') || '<tr><td colspan="9" class="mu">Sin ejecuciones.</td></tr>'}</table></div></div>`;
}
function cEjVer(c) {
  const e = C5.d.ejec.find((x) => x.codigo === c);
  e4Modal('Ejecución ' + c, `<p>${clTag(e.estado)} versión <b>${esc(e.version)}</b> · ${(e.duracion_ms / 1000).toFixed(1)} s · ${esc(e.origen)}</p><ol>${e.etapas.map((s) => `<li>${esc(s.nombre)} ${clTag(s.estado)} <span class="sm mu">${s.obligatoria ? 'obligatoria' : 'opcional'} · ${s.ms} ms</span></li>`).join('')}</ol><h4>Log depurado</h4><pre class="sm" style="white-space:pre-wrap;max-height:240px;overflow:auto">${esc(e.log) || 'Sin log.'}</pre><p class="sm mu">Los valores sensibles (contraseñas, tokens, claves) se reemplazan por «[oculto]» antes de guardar.</p>`, null);
}
function cPipeForm() {
  const base = [['Instalar dependencias', 'compilacion', 1], ['Análisis de sintaxis', 'analisis', 1], ['Pruebas automáticas (npm test)', 'pruebas', 1], ['Auditoría de dependencias', 'analisis', 0], ['Publicación', 'despliegue', 1]];
  e4Modal('Definir pipeline', `<div class="g2">${f4('q_a', 'Aplicación *', s4('q_a', C5.d.apps.map((x) => [x.codigo, x.nombre])))}${f4('q_n', 'Nombre *', i4('q_n', 'CI/CD principal'))}</div><p class="sm mu">Debe incluir etapas de compilación, análisis y pruebas (obligatoria). Si falla una etapa obligatoria, las siguientes se omiten.</p>
${base.map((b, i) => `<div class="g3"><div>${i4('q_e' + i, b[0])}</div><div>${s4('q_t' + i, ['compilacion', 'analisis', 'pruebas', 'despliegue'].map((k) => [k, k]), b[1])}</div><label class="chk"><input type="checkbox" id="q_o${i}" ${b[2] ? 'checked' : ''}> Obligatoria</label></div>`).join('')}`,
    async () => { const et = base.map((_, i) => ({ nombre: v$('q_e' + i), tipo: v$('q_t' + i), obligatoria: $('#q_o' + i).checked })).filter((x) => x.nombre); const r = await api('POST', '/cloud/pipelines', { app: v$('q_a'), nombre: v$('q_n'), etapas: et }); if (r.ok) r.msg = 'Pipeline definido'; return r; }, 'Guardar');
}
function cEjForm(id) {
  const p = C5.d.pipes.find((x) => x.id === id);
  e4Modal('Registrar ejecución de ' + p.nombre, `<div class="g2">${f4('z_v', 'Versión *', i4('z_v', '', 'placeholder="2.1.0"'))}${f4('z_c', 'Commit', i4('z_c', '', 'placeholder="a1b2c3d"'))}</div>
${p.etapas.map((e, i) => `<div class="g3"><div><b>${esc(e.nombre)}</b></div><div>${s4('z_r' + i, [['Exitosa', 'Exitosa'], ['Fallida', 'Fallida']], 'Exitosa')}</div><div>${i4('z_m' + i, '', 'type="number" min="0" placeholder="ms" aria-label="Duración en ms de ' + esc(e.nombre) + '"')}</div></div>`).join('')}${f4('z_l', 'Log (opcional)', '<textarea id="z_l" rows="3"></textarea>', 'Se depura: los secretos se ocultan.')}
<p class="sm mu">Normalmente el CI (GitHub Actions) registra esto automáticamente; aquí puedes registrarlo a mano.</p>`,
    async () => { const res = p.etapas.map((e, i) => ({ nombre: e.nombre, resultado: v$('z_r' + i), ms: +v$('z_m' + i) || 0, log: i === 0 ? v$('z_l') : '' })); const r = await api('POST', `/cloud/pipelines/${id}/ejecuciones`, { version: v$('z_v'), commit: v$('z_c'), resultados: res }); if (r.ok) r.msg = 'Ejecución registrada: ' + r.estado; return r; }, 'Registrar');
}

/* ---- HU-5.5 / 5.6 / 5.8 Despliegues ---- */
function cDespAcc(d) {
  const a = [];
  if (d.estado === 'Solicitado') a.push(act('cloud_aprob', 'u', `cAprob('${d.codigo}')`, 'Decidir'));
  if (['Solicitado', 'Aprobado'].includes(d.estado)) a.push(act('cloud_desp', 'r', `cCancel('${d.codigo}')`, 'Cancelar'));
  if (d.estado === 'Aprobado') a.push(act('cloud_desp', 'u', `cDepAcc('${d.codigo}','publicar')`, 'Publicar', ''));
  if (['Publicado', 'Fallido', 'Verificado'].includes(d.estado)) a.push(act('cloud_desp', 'u', `cVerificar('${d.codigo}')`, 'Verificar'));
  if (d.tipo === 'Despliegue' && ['Publicado', 'Verificado', 'Fallido'].includes(d.estado)) a.push(act('cloud_desp', 'u', `cRollback('${d.codigo}')`, 'Rollback'));
  return a.join(' ');
}
const cFilaDep = (d, acc) => `<tr><td><b>${d.codigo}</b>${d.tipo === 'Rollback' ? ' <span class="tag warn">Rollback</span>' : ''}</td><td>${esc(d.app.nombre)}</td><td>${d.ambiente.tipo}</td><td>${esc(d.version)}${d.commit ? `<br><span class="sm mu">${esc(d.commit.slice(0, 7))}</span>` : ''}</td><td>${clTag(d.estado)}</td><td>${esc(d.solicitante)}<br><span class="sm mu">${dt(d.solicitado)}</span></td><td>${esc(d.ejecutor) || '—'}</td><td class="sm">${esc(d.resultado || '')}</td><td><button class="btn s sm" onclick="cDepVer('${d.codigo}')">Ver</button> ${acc ? cDespAcc(d) : ''}</td></tr>`;
function cDesp() {
  const d = C5.d.desp; if (!d) return e4Skel(); const f = C5.f.dp || {};
  return `<div class="card"><div class="g3"><div><label for="d_a">Aplicación</label>${s4('d_a', (C5.d.apps || []).map((x) => [x.codigo, x.nombre]), f.app, 'Todas')}</div><div><label for="d_e">Estado</label>${s4('d_e', ['Solicitado', 'Aprobado', 'Rechazado', 'Cancelado', 'Publicado', 'Verificado', 'Fallido', 'Revertido'].map((k) => [k, k]), f.estado, 'Todos')}</div></div>
<div class="row"><button class="btn" onclick="C5.f.dp={app:v$('d_a'),estado:v$('d_e')};loadTab()">Filtrar</button><button class="btn s" onclick="C5.f.dp={};loadTab()">Limpiar</button>${act('cloud_desp', 'c', 'cDepForm()', '+ Solicitar despliegue', '')}</div></div>
${cCaja(`<tr><th>Código</th><th>Aplicación</th><th>Ambiente</th><th>Versión</th><th>Estado</th><th>Solicitante</th><th>Ejecutor</th><th>Resultado</th><th></th></tr>${d.map((x) => cFilaDep(x, true)).join('') || '<tr><td colspan="9" class="mu">No hay despliegues con esos filtros.</td></tr>'}`, 'Despliegues')}`;
}
function cDepForm() {
  const ambs = (C5.d.apps || []).flatMap((a) => a.ambientes.map((e) => [e.id, `${a.nombre} · ${e.tipo}${e.requiere_aprobacion ? ' (con aprobación)' : ''}`]));
  e4Modal('Solicitar despliegue', `${f4('s_a', 'Aplicación y ambiente *', s4('s_a', ambs))}<div class="g2">${f4('s_v', 'Versión *', i4('s_v', '', 'placeholder="2.1.0"'))}${f4('s_c', 'Commit', i4('s_c', '', 'placeholder="a1b2c3d"'))}</div>${f4('s_m', 'Motivo o cambio', i4('s_m', ''))}
<p class="sm mu">Si el ambiente exige pipeline, debe existir una ejecución exitosa de esa versión. Producción requiere aprobación; quien solicita no puede aprobar.</p>`,
    async () => { const r = await api('POST', '/cloud/despliegues', { ambiente_id: +v$('s_a'), version: v$('s_v'), commit: v$('s_c'), motivo: v$('s_m') }); if (r.ok) r.msg = r.estado === 'Solicitado' ? 'Solicitud registrada; falta aprobación' : 'Solicitud aprobada automáticamente (el ambiente no exige aprobación)'; return r; }, 'Solicitar');
}
async function cDepAcc(c, acc) { const r = await api('POST', `/cloud/despliegues/${c}/${acc}`); if (r.ok) { toast('Despliegue publicado. Ahora verifícalo.'); C5.err = ''; } else C5.err = r.error; loadTab(); }
function cAprob(c) {
  e4Modal('Decidir despliegue ' + c, `${f4('b_d', 'Decisión *', s4('b_d', [['Aprobado', 'Aprobar'], ['Rechazado', 'Rechazar']], 'Aprobado'))}${f4('b_c', 'Comentario', i4('b_c', ''), 'Obligatorio si rechazas.')}`,
    async () => { const r = await api('POST', `/cloud/despliegues/${c}/aprobar`, { decision: v$('b_d'), comentario: v$('b_c') }); if (r.ok) r.msg = 'Decisión registrada: ' + r.estado; return r; }, 'Registrar decisión');
}
function cCancel(c) { e4Modal('Cancelar ' + c, f4('k_m', 'Motivo *', i4('k_m', '')), async () => { const r = await api('POST', `/cloud/despliegues/${c}/cancelar`, { motivo: v$('k_m') }); if (r.ok) r.msg = 'Despliegue cancelado'; return r; }, 'Cancelar despliegue'); }
async function cVerificar(c) {
  toast('Verificando… (petición HTTP real)'); const r = await api('POST', `/cloud/despliegues/${c}/verificar`, {}); C5.err = r.ok ? '' : r.error; if (r.ok) toast('Resultado: ' + r.estado); await loadTab();
  if (r.ok) e4Modal('Verificación de ' + c, `<p>${clTag(r.estado)}</p>` + `<ul>${r.resultados.map((x) => `<li>${esc(x.nombre)} ${clTag(x.resultado)} <span class="sm mu">${x.obligatoria ? 'obligatoria' : 'opcional'} · ${esc(x.detalle)}</span></li>`).join('')}</ul>`, null);
}
function cRollback(c) {
  e4Modal('Rollback de ' + c, `<p class="sm">Se restaura la <b>última versión estable verificada</b> de este ambiente y se comprueba su salud. Si no existe, el sistema lo indicará y deberás recuperar manualmente (ver guía en docs/epica-5).</p>${f4('o_m', 'Motivo *', i4('o_m', ''), 'Mínimo 10 caracteres.')}`,
    async () => { const r = await api('POST', `/cloud/despliegues/${c}/rollback`, { motivo: v$('o_m') }); if (r.ok) r.msg = `Restaurada ${r.version_restaurada}. Salud: ${r.salud}`; return r; }, 'Revertir');
}
async function cDepVer(c) {
  const d = await g('/cloud/despliegues/' + c); if (!d) return;
  e4Modal(`${d.tipo} ${c}`, `<p>${clTag(d.estado)} <b>${esc(d.app.nombre)}</b> · ${d.ambiente.tipo} · versión <b>${esc(d.version)}</b> ${d.commit ? '(' + esc(d.commit.slice(0, 7)) + ')' : ''}</p><p class="sm">Solicitó: ${esc(d.solicitante)} · Ejecutó: ${esc(d.ejecutor) || '—'} · ${dt(d.solicitado)}${d.origen ? ' · revierte ' + esc(d.origen) : ''}</p>${d.motivo ? `<p class="sm">Motivo: ${esc(d.motivo)}</p>` : ''}${d.resultado ? `<p class="sm">Resultado: ${esc(d.resultado)}</p>` : ''}
${d.ejecucion ? `<p class="sm"><b>Pipeline:</b> ${d.ejecucion.codigo} · ${esc(d.ejecucion.estado)}</p>` : ''}<h4>Aprobaciones</h4>${d.aprobaciones.map((a) => `<div class="li"><span>${clTag(a.decision)} ${esc(a.usuario)} · ${dt(a.fecha)}<br><span class="sm mu">${esc(a.comentario)}</span></span></div>`).join('') || '<p class="mu sm">Sin aprobaciones registradas.</p>'}
<h4>Verificaciones (evidencia)</h4>${d.verificaciones.map((v) => `<div class="li"><span>${clTag(v.resultado)} ${esc(v.nombre)} <span class="sm mu">${v.http || ''} · ${v.ms ?? ''} ms · ${dt(v.fecha)}<br>${esc(v.url)}</span></span></div>`).join('') || '<p class="mu sm">Sin verificaciones.</p>'}`, null);
}

/* ---- HU-5.7 Monitoreo y alertas ---- */
function cMon() {
  const m = C5.d.mon; if (!m) return e4Skel(); const l = m.local;
  return `<div class="inds kpi"><div class="ind"><b>${l.solicitudes}</b><span>Solicitudes atendidas</span><small>desde el último inicio</small></div><div class="ind"><b>${l.errores_5xx}</b><span>Errores del servidor (5xx)</span><small>${l.errores_4xx} errores del cliente (4xx)</small></div>
<div class="ind"><b>${l.latencia_media_ms} ms</b><span>Latencia media</span><small>p95: ${l.latencia_p95_ms} ms</small></div><div class="ind"><b>${l.memoria_mb} MB</b><span>Memoria del proceso</span><small>activo ${Math.round(l.uptime_s / 60)} min · Node ${esc(l.node)}</small></div></div>
<p class="sm mu">Métricas reales de este servidor. Para otros ambientes solo se muestran comprobaciones HTTP que el sistema realiza (no se consultan métricas internas del proveedor).</p>
${cCaja(`<tr><th>Ambiente</th><th>Estado</th><th>Versión</th><th>Última comprobación</th><th>Disponibilidad</th><th>Umbral</th><th>Alertas</th><th></th></tr>${m.items.map((e) => `<tr><td><b>${esc(e.app)}</b> · ${e.tipo}</td><td>${clTag(e.estado)}</td><td>${c5Ver(e.version)}</td><td>${e.ultima ? `${clTag(e.ultima.resultado)} ${e.ultima.ms ?? '—'} ms<br><span class="sm mu">${dt(e.ultima.fecha)}</span>` : '<span class="mu">Sin comprobaciones</span>'}</td><td>${e.disponibilidad_pct === null ? '—' : e.disponibilidad_pct + ' %'}</td><td class="sm">${e.umbral_latencia_ms} ms · ${e.umbral_fallos} fallo(s)</td><td>${e.alertas_abiertas}</td>
<td>${act('cloud_mon', 'c', `cComprobar(${e.ambiente_id})`, 'Comprobar ahora')}</td></tr>`).join('')}`, 'Monitoreo')}
<div class="card"><h3>Alertas</h3><div class="tw"><table><caption class="sr">Alertas</caption><tr><th>Código</th><th>Aplicación</th><th>Tipo</th><th>Severidad</th><th>Mensaje</th><th>Estado</th><th>Responsable</th><th></th></tr>
${(C5.d.alertas || []).map((a) => `<tr><td><b>${a.codigo}</b></td><td>${esc(a.app)} · ${a.ambiente}</td><td>${esc(a.tipo)}</td><td>${clTag(a.severidad)}</td><td class="sm">${esc(a.mensaje)}<br><span class="mu">${dt(a.fecha)}</span></td><td>${clTag(a.estado)}</td><td>${esc(a.responsable ? a.responsable.nombre : '—')}</td>
<td>${a.estado === 'Abierta' ? act('cloud_mon', 'u', `cAlerta('${a.codigo}','Reconocida')`, 'Reconocer') : ''} ${a.estado !== 'Resuelta' ? act('cloud_mon', 'u', `cAlerta('${a.codigo}','Resuelta')`, 'Resolver') : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">Sin alertas.</td></tr>'}</table></div></div>
<div class="card"><h3>Registro de errores del servidor (depurado)</h3>${(C5.d.err || []).length ? (C5.d.err).map((e) => `<div class="li"><span class="sm"><b>${e.codigo}</b> ${esc(e.metodo)} ${esc(e.ruta)} · ${esc(e.mensaje)}<br><span class="mu">${dt(e.fecha)}</span></span></div>`).join('') : '<p class="mu">Sin errores internos registrados.</p>'}</div>`;
}
async function cComprobar(id) { toast('Comprobando…'); const r = await api('POST', `/cloud/ambientes/${id}/comprobar`); C5.err = r.ok ? '' : r.error; if (r.ok) toast(`${r.resultado}: ${r.detalle}`); loadTab(); }
async function cAlerta(c, estado) { const r = await api('PUT', '/cloud/alertas/' + c, { estado }); C5.err = r.ok ? '' : r.error; if (r.ok) toast('Alerta ' + estado.toLowerCase()); loadTab(); }

/* ---- HU-5.9 Costos ---- */
function cCostos() {
  const c = C5.d.costos; if (!c) return e4Skel(); const f = C5.f.co || {}, ambs = (C5.d.apps || []).flatMap((a) => a.ambientes.map((e) => [e.id, `${a.nombre} · ${e.tipo}`]));
  return `<div class="card"><div class="g3"><div><label for="o_a">Aplicación</label>${s4('o_a', (C5.d.apps || []).map((x) => [x.codigo, x.nombre]), f.app, 'Todas')}</div><div><label for="o_e">Ambiente</label>${s4('o_e', ['Desarrollo', 'Pruebas', 'Producción'].map((k) => [k, k]), f.ambiente, 'Todos')}</div><div><label for="o_s">Servicio</label>${i4('o_s', f.servicio)}</div><div><label for="o_d">Desde (AAAA-MM)</label>${i4('o_d', f.desde, 'placeholder="2026-01"')}</div><div><label for="o_h">Hasta (AAAA-MM)</label>${i4('o_h', f.hasta, 'placeholder="2026-12"')}</div></div>
<div class="row"><button class="btn" onclick="C5.f.co={app:v$('o_a'),ambiente:v$('o_e'),servicio:v$('o_s'),desde:v$('o_d'),hasta:v$('o_h')};loadTab()">Filtrar</button><button class="btn s" onclick="C5.f.co={};loadTab()">Limpiar</button>${act('cloud_costos', 'c', `cCostoForm()`, '+ Registrar costo', '')}</div></div>
<p class="sm mu">${esc(c.nota)} ${c.actualizado ? 'Última actualización: ' + dt(c.actualizado) + '.' : ''} Total del filtro: ${Object.entries(c.totales).map(([m, t]) => `<b>${t} ${m}</b>`).join(' · ') || 'sin datos'}.</p>
${cCaja(`<tr><th>Periodo</th><th>Aplicación</th><th>Ambiente</th><th>Servicio</th><th>Costo</th><th>Consumo</th><th>Fuente</th><th>Registrado</th></tr>${c.items.map((x) => `<tr><td>${x.periodo}</td><td>${esc(x.app)}</td><td>${x.ambiente}</td><td>${esc(x.servicio)}</td><td><b>${x.monto.toFixed(2)} ${x.moneda}</b></td><td>${esc(x.consumo) || '—'}</td><td class="sm">${esc(x.fuente)}</td><td class="sm">${dt(x.actualizado)}</td></tr>`).join('') || '<tr><td colspan="8" class="mu">Aún no hay costos registrados. Se registran manualmente con su fuente (factura o consola del proveedor).</td></tr>'}`, 'Costos')}` + (ambs.length ? '' : '');
}
function cCostoForm() {
  const ambs = (C5.d.apps || []).flatMap((a) => a.ambientes.map((e) => [e.id, `${a.nombre} · ${e.tipo}${e.presupuesto_mensual != null ? ' (presupuesto ' + e.presupuesto_mensual + ' ' + e.moneda + ')' : ''}`]));
  e4Modal('Registrar costo', `${f4('t_a', 'Aplicación y ambiente *', s4('t_a', ambs))}<div class="g2">${f4('t_s', 'Servicio *', i4('t_s', '', 'placeholder="Web Service"'))}${f4('t_p', 'Periodo (AAAA-MM) *', i4('t_p', hoy4().slice(0, 7)))}${f4('t_m', 'Monto *', i4('t_m', '', 'type="number" min="0" step="0.01"'))}${f4('t_o', 'Moneda', i4('t_o', 'USD', 'maxlength="3"'))}</div>
${f4('t_u', 'Consumo (opcional)', i4('t_u', '', 'placeholder="120 GB de transferencia"'))}${f4('t_f', 'Fuente del dato *', i4('t_f', '', 'placeholder="Factura de Render, octubre 2026"'), 'Factura, consola del proveedor o «estimación manual». No se aceptan costos sin origen.')}`,
    async () => { const r = await api('POST', '/cloud/costos', { ambiente_id: +v$('t_a'), servicio: v$('t_s'), periodo: v$('t_p'), monto: v$('t_m'), moneda: v$('t_o'), consumo: v$('t_u'), fuente: v$('t_f') }); if (r.ok) r.msg = r.alerta ? 'Costo registrado · se generó una alerta de presupuesto' : 'Costo registrado'; return r; }, 'Registrar');
}

/* ---- HU-5.10 Historial ---- */
function cHist() {
  const d = C5.d.hist; if (!d) return e4Skel(); const f = C5.f.hi || {};
  const q = qs({ ...f }), exp = (fm) => `/api/cloud/despliegues/exportar?${q}${q ? '&' : ''}formato=${fm}`;
  return `<div class="card"><div class="g3"><div><label for="h_a">Aplicación</label>${s4('h_a', (C5.d.apps || []).map((x) => [x.codigo, x.nombre]), f.app, 'Todas')}</div><div><label for="h_e">Ambiente</label>${s4('h_e', ['Desarrollo', 'Pruebas', 'Producción'].map((k) => [k, k]), f.ambiente, 'Todos')}</div>
<div><label for="h_s">Estado</label>${s4('h_s', ['Solicitado', 'Aprobado', 'Rechazado', 'Cancelado', 'Publicado', 'Verificado', 'Fallido', 'Revertido'].map((k) => [k, k]), f.estado, 'Todos')}</div><div><label for="h_t">Tipo</label>${s4('h_t', ['Despliegue', 'Rollback'].map((k) => [k, k]), f.tipo, 'Todos')}</div>
<div><label for="h_d">Desde</label>${i4('h_d', f.desde, 'type="date"')}</div><div><label for="h_h">Hasta</label>${i4('h_h', f.hasta, 'type="date"')}</div></div>
<div class="row"><button class="btn" onclick="C5.f.hi={app:v$('h_a'),ambiente:v$('h_e'),estado:v$('h_s'),tipo:v$('h_t'),desde:v$('h_d'),hasta:v$('h_h')};loadTab()">Filtrar</button><button class="btn s" onclick="C5.f.hi={};loadTab()">Limpiar</button>
<a class="btn s" href="${exp('csv')}" download>Exportar CSV</a><a class="btn s" href="${exp('json')}" download>Exportar JSON</a></div></div>
${cCaja(`<tr><th>Código</th><th>Aplicación</th><th>Ambiente</th><th>Versión</th><th>Estado</th><th>Solicitante</th><th>Ejecutor</th><th>Resultado</th><th></th></tr>${d.map((x) => cFilaDep(x, false)).join('') || '<tr><td colspan="9" class="mu">No hay registros con esos filtros.</td></tr>'}`, 'Historial de despliegues')}<p class="sm mu">«Ver» muestra la evidencia: aprobaciones, pipeline y verificaciones de cada despliegue. La exportación queda registrada en la bitácora.</p>`;
}
