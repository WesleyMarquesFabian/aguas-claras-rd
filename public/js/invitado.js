/* Acceso de invitado: identificación con cédula, panel propio, reporte de averías y seguimiento visual.
   Solo pantallas: las reglas (cédula, verificación, propiedad de los reportes) se validan en el servidor. */
var INV = { tab: 'reportar', data: null, f: {}, err: '', ok: null, nuevo: null, consulta: null, G: { ced: '', estado: '', verificada: false, disp: null, nombres: '', apellidos: '', docs: [] }, fotos: [] };
const FLUJO = ['Reportada', 'Pendiente', 'Asignada', 'En proceso', 'Resuelta', 'Cerrada'];
const IC_FLUJO = { Reportada: 'M4 4h16v12H8l-4 4z', Pendiente: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z', Asignada: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c0-4 3.6-6 8-6s8 2 8 6', 'En proceso': 'M14.7 6.3a4 4 0 00-5 5L3 18l3 3 6.7-6.7a4 4 0 005-5l-2.4 2.4-2-.6-.6-2z', Resuelta: 'M5 12.5l4.5 4.5L19 7.5', Cerrada: 'M6 11V8a6 6 0 0112 0v3M5 11h14v9H5z' };
const svgF = (e) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC_FLUJO[e]}"/></svg>`;
const fch = (t) => (t ? new Date(t).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const fmtCed = (v) => { const d = String(v).replace(/\D/g, '').slice(0, 11); return d.length > 10 ? `${d.slice(0, 3)}-${d.slice(3, 10)}-${d.slice(10)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d; };
function cedOk(v) { // misma regla que el servidor (módulo 10 con pesos 1,2); el servidor vuelve a validar
  const d = String(v).replace(/\D/g, ''); if (d.length !== 11) return { ok: false, msg: 'Escribe los 11 dígitos de tu cédula.' }; if (/^(\d)\1{10}$/.test(d) || d.slice(0, 3) === '000') return { ok: false, msg: 'El número de cédula no es válido.' };
  let s = 0; for (let i = 0; i < 10; i++) { let p = +d[i] * (i % 2 ? 2 : 1); if (p > 9) p -= 9; s += p; } return (10 - (s % 10)) % 10 === +d[10] ? { ok: true } : { ok: false, msg: 'El dígito verificador no coincide: revisa que el número esté bien escrito.' };
}

/* ---------- Formulario de identificación ---------- */
function vInvitado() {
  const G = INV.G;
  return `<section class="acc-wrap"><span class="drops" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><div class="acc-side"><span class="ac-i big">${ICO.user}</span><h1>Entrar como invitado</h1><p>Reporta una avería sin crear cuenta. Solo necesitamos identificarte para dar seguimiento a tu reporte.</p>
<ul class="ticks"><li>Reporte con fotos y ubicación</li><li>Seguimiento paso a paso</li><li>Acceso solo a tus reportes</li></ul></div>
<div class="card acc-card-f"><h2>Identifícate</h2>${INV.err ? msgEr(INV.err) : ''}
<div class="ff"><input id="i_ced" inputmode="numeric" autocomplete="off" maxlength="13" placeholder=" " value="${esc(G.ced)}" oninput="invCed(this)" aria-describedby="i_ced_s" required><label for="i_ced">Número de cédula</label></div>
<div id="i_ced_s" class="ced-s" role="status" aria-live="polite">${cedEstado()}</div>
<label for="i_doc">Tipo de documento</label><select id="i_doc">${(G.docs.length ? G.docs : ['Cédula dominicana (ciudadano)', 'Cédula dominicana emitida a extranjero residente']).map((d) => `<option ${INV.f.doc === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
<p class="hint">Se admiten cédulas dominicanas, incluidas las emitidas por la JCE a extranjeros residentes. Los pasaportes u otros documentos no se admiten en este acceso.</p>
<div id="i_cons" ${G.verDisp && cedOk(G.ced).ok && !G.verificada && G.estado !== 'manual' ? '' : 'hidden'}><label class="chk"><input type="checkbox" id="i_aut" onchange="invVerif()"> Autorizo consultar mi identidad ante el servicio de verificación autorizado.</label></div>
<div class="g2"><div class="ff"><input id="i_nom" placeholder=" " value="${esc(INV.f.nombres || G.nombres)}" ${G.verificada ? 'readonly' : ''} required><label for="i_nom">Nombres</label></div><div class="ff"><input id="i_ape" placeholder=" " value="${esc(INV.f.apellidos || G.apellidos)}" ${G.verificada ? 'readonly' : ''} required><label for="i_ape">Apellidos</label></div></div>
<div class="g2"><div class="ff"><input id="i_tel" type="tel" autocomplete="tel" placeholder=" " value="${esc(INV.f.telefono || '')}" required><label for="i_tel">Teléfono</label></div><div class="ff"><input id="i_cor" type="email" autocomplete="email" placeholder=" " value="${esc(INV.f.correo || '')}"><label for="i_cor">Correo (opcional)</label></div></div>
<label class="chk"><input type="checkbox" id="i_ok" ${INV.f.acepta ? 'checked' : ''}> Acepto el tratamiento de mis datos personales para gestionar mis reportes. Guardamos la cédula cifrada y no la usamos como contraseña.</label>
<div class="row"><button id="bInv" class="btn cta" onclick="invEntrar()">Entrar como invitado</button><button class="btn s" onclick="go('acceso')">Volver</button></div></div></section>`;
}
function cedEstado() {
  const G = INV.G, c = cedOk(G.ced), d = G.ced.replace(/\D/g, '').length;
  if (!d) return '<span class="mu">Escribe tu cédula (000-0000000-0); el formato se aplica solo.</span>';
  if (d < 11) return `<span class="mu">${d} de 11 dígitos</span>`;
  if (!c.ok) return `<span class="bad-t">✕ ${esc(c.msg)}</span>`;
  if (G.estado === 'verificando') return '<span class="spin" aria-hidden="true"></span> <b>Verificando identificación…</b>';
  if (G.verificada) return '<span class="ok-t">✔ Identidad verificada por un servicio autorizado. Tus nombres se completaron automáticamente.</span>';
  if (G.estado === 'manual') return `<span class="warn-t">⚠ ${esc(G.motivo || 'Identidad no verificada: escribe tus nombres y apellidos.')}</span>`;
  return G.verDisp ? '<span class="ok-t">✔ Estructura válida. Autoriza la consulta para verificar tu identidad.</span>' : '<span class="ok-t">✔ Estructura válida.</span> <span class="warn-t">No hay un servicio de verificación configurado: escribe tus nombres; quedará como «sin verificar».</span>';
}
async function invIniciar() { // al abrir la pantalla
  INV.err = ''; INV.G = { ced: '', estado: '', verificada: false, disp: null, nombres: '', apellidos: '', docs: [], verDisp: false }; INV.f = {};
  const r = await api('GET', '/invitado/identidad/estado'); INV.G.verDisp = !!r.verificacion_disponible; INV.G.docs = r.documentos || []; INV.G.aviso = r.aviso; if (v === 'invitado') R();
}
function invCed(el) {
  const G = INV.G, antes = G.ced; el.value = G.ced = fmtCed(el.value); if (G.ced !== antes) { G.verificada = false; G.estado = ''; G.motivo = ''; }
  $('#i_ced_s').innerHTML = cedEstado(); const ok = cedOk(G.ced).ok; $('#i_cons').hidden = !(G.verDisp && ok && !G.verificada && G.estado !== 'manual');
  ['i_nom', 'i_ape'].forEach((i) => { $('#' + i).readOnly = false; });
}
async function invVerif() {
  const G = INV.G; if (!$('#i_aut').checked) return; G.estado = 'verificando'; $('#i_ced_s').innerHTML = cedEstado();
  const r = await api('POST', '/invitado/identidad', { cedula: G.ced, acepta_consulta: true });
  if (!r.ok) { G.estado = 'manual'; G.motivo = r.error; }
  else if (r.verificada) { G.estado = 'ok'; G.verificada = true; G.nombres = r.nombres; G.apellidos = r.apellidos; $('#i_nom').value = r.nombres; $('#i_ape').value = r.apellidos; $('#i_nom').readOnly = $('#i_ape').readOnly = true; }
  else { G.estado = 'manual'; G.motivo = r.mensaje; }
  $('#i_ced_s').innerHTML = cedEstado(); $('#i_cons').hidden = G.verificada || G.estado === 'manual';
}
async function invEntrar() {
  const G = INV.G; INV.f = { nombres: v$('i_nom'), apellidos: v$('i_ape'), telefono: v$('i_tel'), correo: v$('i_cor'), acepta: $('#i_ok').checked, doc: v$('i_doc') };
  const c = cedOk(G.ced); if (!c.ok) { INV.err = c.msg; return R(); }
  btnBusy('bInv', true);
  const r = await api('POST', '/invitado/entrar', { cedula: G.ced, categoria_documento: INV.f.doc, nombres: INV.f.nombres, apellidos: INV.f.apellidos, telefono: INV.f.telefono, correo: INV.f.correo, acepta_datos: INV.f.acepta });
  if (!r.ok) { INV.err = r.error || 'No se pudo continuar.'; return R(); }
  INV.err = ''; INV.f = {}; INV.tab = 'reportar'; INV.data = null; INV.nuevo = null; await load(); uiWelcome(cur() && cur().name); go('invitado_panel'); invCargar();
}

/* ---------- Panel del invitado ---------- */
async function invCargar() { const r = await api('GET', '/invitado/averias'); if (r.ok) INV.data = r; else if (r.s === 401) { ME = null; go('acceso'); return; } if (v === 'invitado_panel' && !document.querySelector('dialog[open]')) R(); }
function linea(lt, cls) { // seguimiento tipo «estado de pedido», con fechas reales
  return `<ol class="tl ${cls || ''}" aria-label="Seguimiento del reporte">${lt.map((p, i) => `<li class="${p.alcanzado ? 'done' : ''} ${p.actual ? 'now' : ''}" ${p.actual ? 'aria-current="step"' : ''}><span class="tl-d">${p.alcanzado && !p.actual ? RI.ok : svgF(p.estado)}</span><b>${p.estado}</b><small>${p.fecha ? fch(p.fecha) : (p.actual ? 'En curso' : 'Pendiente')}</small></li>`).join('')}</ol>`;
}
function tarjetaAv(a, privado) {
  const col = { Baja: '', Media: '', Alta: 'warn', Crítica: 'er' }[a.urgencia];
  return `<article class="card av-c"><div class="av-h"><div><span class="hu">${esc(a.codigo)}</span><h3>${esc(a.tipo)} · ${esc(a.categoria || 'General')}</h3><p class="mu sm">${esc(a.ubicacion || a.sector)}, ${esc(a.sector)} · ${esc(a.municipio)} · Reportada ${fch(a.creado)}</p></div><span class="tag ${col}">Urgencia ${esc(a.urgencia)}</span></div>
${linea(a.linea_tiempo)}<p class="av-d">${esc(a.descripcion)}</p>
${a.tecnico ? `<p class="hint">Atiende: personal técnico de <b>${esc(a.tecnico.especialidad)}</b> · Fecha estimada: <b>${esc(a.tecnico.fecha_estimada)}</b></p>` : ''}
${a.fotos && a.fotos.length ? `<p class="hint">${a.fotos.length} fotografía(s) adjunta(s)${privado ? ` · <button class="fl lnk" onclick="invFoto('${a.codigo}',${a.fotos[0].id})">ver</button>` : ''}</p>` : ''}
<details><summary>Historial de actividad (${a.eventos.length})</summary><ul class="ev">${a.eventos.slice().reverse().map((e) => `<li><b>${fch(e.fecha)}</b> · ${esc(e.texto || e.estado)}</li>`).join('')}</ul></details></article>`;
}
async function invFoto(cod, id) { const r = await api('GET', `/invitado/averias/${cod}/fotos/${id}`); if (!r.ok) return toast(r.error, 'er'); if (window.e4Modal) e4Modal('Fotografía · ' + cod, `<img src="${r.datos}" alt="Fotografía adjunta al reporte ${esc(cod)}" style="max-width:100%;border-radius:10px">`, null); }
function vInvPanel() {
  const d = INV.data, tabs = [['reportar', 'Reportar una avería'], ['mis', 'Mis reportes' + (d ? ` (${d.items.length})` : '')], ['consultar', 'Consultar con clave']];
  let b;
  if (!d) b = '<div class="card"><div class="skel" style="height:18px;width:40%"></div><div class="skel" style="height:14px;margin-top:12px"></div></div>';
  else if (INV.tab === 'reportar') b = invForm(d);
  else if (INV.tab === 'mis') b = d.items.length ? d.items.map((a) => tarjetaAv(a, true)).join('') : '<div class="card"><h3>Aún no has reportado averías</h3><p class="mu">Cuando envíes un reporte aparecerá aquí con su seguimiento en tiempo real.</p><button class="btn" onclick="INV.tab=\'reportar\';R()">Reportar una avería</button></div>';
  else b = invConsulta();
  const i = d && d.invitado;
  return `<section class="inv-p"><div class="card bar"><span>Entraste como <b>invitado</b>${i ? ` · ${esc(i.nombre)} · ${i.verificada ? '<span class="tag ok">Identidad verificada</span>' : '<span class="tag warn">Identidad sin verificar</span>'}` : ''}</span><button class="btn r" onclick="out()">Salir</button></div>
<div class="seg" role="tablist" aria-label="Panel del invitado">${tabs.map(([k, n]) => `<button role="tab" aria-selected="${INV.tab === k}" class="${INV.tab === k ? 'on' : ''}" onclick="INV.tab='${k}';INV.err='';R()">${n}</button>`).join('')}</div>${INV.err ? msgEr(INV.err) : ''}${b}</section>`;
}
function invForm(d) {
  if (INV.nuevo) { const n = INV.nuevo; return `<div class="card ok-box"><h2>✔ Reporte enviado</h2><p>Tu código es <b class="big-c">${esc(n.codigo)}</b>. Guarda también tu <b>clave de consulta</b>:</p><div class="clave" id="clv">${esc(n.clave_consulta)}</div><p class="warn-t">${esc(n.aviso)}</p><div class="row"><button class="btn s" onclick="navigator.clipboard&&navigator.clipboard.writeText('${esc(n.codigo)} ${esc(n.clave_consulta)}');toast('Código y clave copiados')">Copiar código y clave</button><button class="btn" onclick="INV.nuevo=null;INV.tab='mis';R()">Ver el seguimiento</button></div></div>`; }
  const f = INV.f.rep || { urgencia: 'Media', municipio: 'Santo Domingo Este', tipo: d.tipos[1], categoria: 'Acueducto' };
  return `<div class="card"><span class="hu">Nuevo reporte</span><h2>Reportar una avería</h2>
<div class="g2"><div><label for="r_tipo">Tipo de avería *</label><select id="r_tipo">${d.tipos.map((t) => `<option ${f.tipo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div><div><label for="r_cat">Categoría *</label><select id="r_cat">${d.categorias.map((t) => `<option ${f.categoria === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
<div><label for="r_mun">Municipio *</label><select id="r_mun">${['Santo Domingo Este', 'Santo Domingo Norte', 'Santo Domingo Oeste', 'Distrito Nacional', 'Santiago'].map((m) => `<option ${f.municipio === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div><div><label for="r_sec">Sector *</label><input id="r_sec" value="${esc(f.sector || '')}"></div></div>
<label for="r_ubi">Ubicación exacta * <span class="hint">calle, número o referencia</span></label><input id="r_ubi" value="${esc(f.ubicacion || '')}">
<label for="r_des">Descripción * <span class="hint">mínimo 10 caracteres</span></label><textarea id="r_des" rows="3">${esc(f.descripcion || '')}</textarea>
<fieldset class="fs"><legend>Nivel de urgencia sugerido</legend><div class="urg">${d.urgencias.map((u) => `<label class="chk"><input type="radio" name="r_urg" value="${u}" ${f.urgencia === u ? 'checked' : ''}> ${u}</label>`).join('')}</div><p class="hint">El personal confirma la prioridad final al asignar el trabajo.</p></fieldset>
<label for="r_fot">Fotografías de evidencia <span class="hint">hasta 3 · PNG o JPG · máx. 200 KB cada una</span></label><input id="r_fot" type="file" accept="image/png,image/jpeg" multiple onchange="invFotos(this)"><div class="prev" id="r_prev">${INV.fotos.map((x) => `<img src="${x.datos}" alt="Vista previa de ${esc(x.nombre)}">`).join('')}</div>
<p class="hint">La fecha y hora se registran automáticamente y se asigna un código único.</p><div class="row"><button id="bRep" class="btn cta" onclick="invEnviar()">Enviar reporte</button></div></div>`;
}
async function invFotos(el) {
  INV.fotos = []; INV.err = ''; const fs = [...el.files].slice(0, 3);
  for (const f of fs) { if (f.size > 200 * 1024) { INV.err = `«${f.name}» supera los 200 KB.`; el.value = ''; INV.fotos = []; $('#r_prev').innerHTML = ''; return toast(INV.err, 'er'); }
    INV.fotos.push({ nombre: f.name, datos: await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(f); }) }); }
  $('#r_prev').innerHTML = INV.fotos.map((x) => `<img src="${x.datos}" alt="Vista previa de ${esc(x.nombre)}">`).join('');
}
async function invEnviar() {
  INV.f.rep = { tipo: v$('r_tipo'), categoria: v$('r_cat'), municipio: v$('r_mun'), sector: v$('r_sec'), ubicacion: v$('r_ubi'), descripcion: v$('r_des'), urgencia: (document.querySelector('input[name=r_urg]:checked') || {}).value || 'Media' };
  btnBusy('bRep', true); const r = await api('POST', '/invitado/averias', { ...INV.f.rep, fotos: INV.fotos });
  if (!r.ok) { INV.err = r.error || 'No se pudo enviar el reporte.'; btnBusy('bRep', false); return R(); }
  INV.err = ''; INV.nuevo = r; INV.f.rep = null; INV.fotos = []; await invCargar();
}
function invConsulta() {
  const c = INV.consulta;
  return `<div class="card"><h2>Consultar un reporte con su clave</h2><p class="mu">Úsalo para ver reportes anteriores. Necesitas el código (AV-0000) y la clave de consulta de 8 caracteres que recibiste al reportar.</p><div class="g2"><div><label for="q_c">Código</label><input id="q_c" placeholder="AV-0001"></div><div><label for="q_k">Clave de consulta</label><input id="q_k" autocomplete="off" maxlength="12"></div></div><div class="row"><button class="btn" onclick="invConsultar()">Consultar</button></div></div>${c ? tarjetaAv(c, false) : ''}`;
}
async function invConsultar() { const r = await api('POST', '/invitado/consulta', { codigo: v$('q_c'), clave: v$('q_k') }); if (!r.ok) { INV.consulta = null; INV.err = r.error; } else { INV.err = ''; INV.consulta = r.item; } R(); }

Object.assign(window.VIEWS_EXTRA = window.VIEWS_EXTRA || {}, { invitado: vInvitado, invitado_panel: vInvPanel });
