/* Agua Clara RD · Accesos separados: Ciudadano y Personal.
   Solo contiene pantallas e interacción; la separación real de permisos se valida en el servidor (/api/login con `acceso`, `need()`/`auth`). */
const ICO = {
  user: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5"/></svg>',
  id: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.6 1.8-2.3 3.2-2.3s2.6.7 3.2 2.3M14.5 10h4M14.5 13.5h3"/></svg>',
  eye: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.2A10 10 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4M6.6 6.7C3.9 8.5 2 12 2 12s3.6 7 10 7a9.700 9.700 0 004.100-.9M9.900 9.900a3 3 0 004.200 4.200"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
};

/* ---- Menú desplegable «Iniciar sesión» ---- */
function closeDd() { const m = document.getElementById('dd-m'), b = document.querySelector('.dd-b'); if (m && !m.hidden) { m.hidden = true; if (b) b.setAttribute('aria-expanded', 'false'); } }
function toggleDd(e) {
  e.stopPropagation(); const m = document.getElementById('dd-m'), b = e.currentTarget; if (!m) return;
  const abrir = m.hidden; m.hidden = !abrir; b.setAttribute('aria-expanded', String(abrir));
  if (abrir) { const f = m.querySelector('button'); if (f && e.detail === 0) f.focus(); }
}
document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('.dd')) closeDd(); });
document.addEventListener('keydown', (e) => {
  const m = document.getElementById('dd-m'); if (!m || m.hidden) return;
  if (e.key === 'Escape') { closeDd(); const b = document.querySelector('.dd-b'); if (b) b.focus(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const it = [...m.querySelectorAll('button')], i = it.indexOf(document.activeElement);
    e.preventDefault(); it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length].focus();
  }
});

/* ---- Campos con etiqueta animada y ojo para la contraseña ---- */
const fld = (id, label, o = {}) => `<div class="ff ${o.err ? 'bad' : ''}"><input id="${id}" type="${o.type || 'text'}" placeholder=" " ${o.ac ? `autocomplete="${o.ac}"` : ''} ${o.val ? `value="${esc(o.val)}"` : ''} ${o.req === false ? '' : 'required aria-required="true"'} ${o.enter ? `onkeydown="if(event.key=='Enter')${o.enter}"` : ''} ${o.err ? `aria-invalid="true" aria-describedby="${id}-e"` : ''}><label for="${id}">${label}</label>${o.type == 'password' ? `<button type="button" class="eye" aria-label="Mostrar contraseña" aria-pressed="false" onclick="eyeTg(this)">${ICO.eye}</button>` : ''}</div>`;
function eyeTg(b) {
  const i = b.parentElement.querySelector('input'), ver = i.type == 'password'; i.type = ver ? 'text' : 'password';
  b.innerHTML = ver ? ICO.eyeoff : ICO.eye; b.setAttribute('aria-pressed', String(ver)); b.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
}
const msgEr = (m) => m ? `<div class="msg er" role="alert"><b>No se pudo continuar.</b> ${esc(m)}</div>` : '';
const msgOk = (m) => m ? `<div class="msg ok" role="status">${esc(m)}</div>` : '';
const drops = () => '<span class="drops" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';

/* Bienvenida animada tras iniciar sesión */
function uiWelcome(nombre) {
  const d = document.createElement('div'); d.className = 'welcome'; d.setAttribute('role', 'status');
  d.innerHTML = `<div class="wl-c"><span class="wl-d">${DROP}</span><b>¡Bienvenido/a, ${esc((nombre || '').split(' ')[0])}!</b><small>Tu sesión está lista</small></div>`;
  document.body.appendChild(d); setTimeout(() => d.classList.add('out'), 1700); setTimeout(() => d.remove(), 2200);
}
function btnBusy(id, on) { const b = document.getElementById(id); if (!b) return; b.classList.toggle('is-loading', on); b.disabled = on; b.setAttribute('aria-busy', String(on)); }

/* ---- Pantalla de selección ---- */
function vAcceso() {
  return `<section class="acc-hero">${drops()}<span class="tag">Iniciar sesión</span><h1>¿Cómo quieres ingresar?</h1><p class="lead">Elige el acceso que corresponde. Son independientes: cada uno tiene su propio formulario y sus propios permisos.</p>
<div class="acc-sel" role="group" aria-label="Tipo de acceso">
<button type="button" class="acc-card" style="--i:0" onclick="pickAcc('ciudadano',this)"><span class="ac-i">${ICO.user}</span><span class="ac-t"><b>Soy ciudadano</b><small>Reporta averías, consulta el historial y el seguimiento de tus reportes y administra tu perfil.</small></span><span class="ac-go">Entrar o crear cuenta ${ICO.arrow}</span></button>
<button type="button" class="acc-card" style="--i:1" onclick="pickAcc('personal',this)"><span class="ac-i">${ICO.id}</span><span class="ac-t"><b>Soy trabajador</b><small>Acceso exclusivo del personal: paneles internos según tu rol. No hay registro público de trabajadores.</small></span><span class="ac-go">Acceso del Personal ${ICO.arrow}</span></button>
<button type="button" class="acc-card" style="--i:2" onclick="pickAcc('invitado',this)"><span class="ac-i">${ICO.user}</span><span class="ac-t"><b>Entrar como invitado</b><small>Reporta una avería con tu cédula, sin crear cuenta, y sigue su estado paso a paso.</small></span><span class="ac-go">Entrar como invitado ${ICO.arrow}</span></button></div>
<p class="hint" style="text-align:center">¿Solo quieres reportar? No necesitas cuenta: <button class="fl lnk" onclick="go('reportar')">Reportar una avería</button> o <button class="fl lnk" onclick="go('consultar')">Consultar un reporte</button>.</p></section>`;
}
function pickAcc(k, el) { el.classList.add('sel'); document.querySelectorAll('.acc-card').forEach((c) => { if (c !== el) c.classList.add('dim'); }); setTimeout(() => go(k), matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.dataset.motion == 'o' ? 0 : 260); }

/* ---- Acceso Ciudadano: iniciar sesión / registrarse / recuperar ---- */
function vCiu() {
  const m = mem.cm || 'login', tabs = [['login', 'Iniciar sesión'], ['reg', 'Crear cuenta'], ['rec', 'Recuperar contraseña']];
  const T = `<div class="seg" role="tablist" aria-label="Acceso ciudadano">${tabs.map(([k, n]) => `<button role="tab" aria-selected="${m == k}" class="${m == k ? 'on' : ''}" onclick="cm('${k}')">${n}</button>`).join('')}</div>`;
  let f;
  if (m == 'reg') f = `<h2>Crea tu cuenta ciudadana</h2><p class="mu sm">Con tu cuenta podrás reportar averías, ver tu historial y dar seguimiento. Las cuentas nuevas son siempre de ciudadano.</p>${msgEr(mem.err)}
${fld('n1', 'Nombre completo', { ac: 'name', val: mem.f && mem.f.n })}${fld('m1', 'Correo electrónico', { type: 'email', ac: 'email', val: mem.f && mem.f.m })}${fld('t1', 'Teléfono (opcional)', { type: 'tel', ac: 'tel', req: false, val: mem.f && mem.f.t })}${fld('w1', 'Contraseña (mínimo 8 caracteres)', { type: 'password', ac: 'new-password', enter: 'selfReg()' })}
<div class="row"><button id="bReg" class="btn cta" onclick="selfReg()">Crear cuenta</button></div>`;
  else if (m == 'rec') f = vRecCiu();
  else f = `<h2>Acceso Ciudadano</h2>${NEXT&&NEXT.v=='reportar'?'<div class="banner" role="note"><b>Inicia sesión para reportar una avería.</b> Así tu reporte queda en tu historial y puedes darle seguimiento. ¿No tienes cuenta? Usa «Crear cuenta».</div>':''}<p class="mu sm">Ingresa con tu correo y contraseña.</p>${msgOk(mem.ok)}${msgEr(mem.err)}${fld('e', 'Correo electrónico', { type: 'email', ac: 'username', val: mem.em })}${fld('p', 'Contraseña', { type: 'password', ac: 'current-password', enter: "doLogin('ciudadano')" })}
<div class="row"><button id="bLog" class="btn cta" onclick="doLogin('ciudadano')">Entrar</button><button class="btn s" onclick="cm('rec')">Olvidé mi contraseña</button></div>`;
  return `<section class="acc-wrap">${drops()}<div class="acc-side"><span class="ac-i big">${ICO.user}</span><h1>Acceso Ciudadano</h1><p>Un espacio personal para reportar averías y seguir su atención.</p><ul class="ticks"><li>Reportar averías</li><li>Historial y seguimiento</li><li>Perfil personal</li></ul><button class="fl lnk" onclick="go('personal')">¿Eres trabajador? Ir al Acceso del Personal</button></div>
<div class="card acc-card-f">${T}<div class="swap" id="swap">${f}</div></div></section>`;
}
function cm(k) { mem = { cm: k, em: mem.em }; R(); }
function vRecCiu() {
  if (mem.step == 'new') return `<h2>Crea tu nueva contraseña</h2>${msgEr(mem.err)}${fld('np', 'Nueva contraseña (mínimo 8)', { type: 'password', ac: 'new-password', enter: 'setNew()' })}<div class="row"><button id="bNew" class="btn cta" onclick="setNew()">Guardar contraseña</button></div>`;
  const t = mem.tk;
  return `<h2>Recupera tu acceso</h2><p class="mu sm">Escribe el correo de tu cuenta y te enviaremos un enlace.</p>${msgEr(mem.err && !mem.info ? mem.err : '')}${mem.info ? msgOk(mem.info) : ''}${fld('re', 'Correo de tu cuenta', { type: 'email', ac: 'email', val: mem.em })}<div class="row"><button id="bRec" class="btn cta" onclick="doReq()">Enviar enlace</button><button class="btn s" onclick="cm('login')">Volver</button></div>
${t && t.k ? `<div class="card" style="background:var(--mint)"><b>Correo simulado</b><p class="sm">El enlace vence a las ${new Date(t.exp).toLocaleTimeString('es-DO')} (${db.cfg.resetMin} min).</p><button class="btn sm" onclick="mem.step='new';mem.k='${t.k}';mem.err='';R()">Abrir enlace de recuperación</button></div>` : ''}`;
}

/* ---- Acceso del Personal ---- */
function vPer() {
  return `<section class="acc-wrap staff">${drops()}<div class="acc-side"><span class="ac-i big">${ICO.id}</span><h1>Acceso del Personal</h1><p>Inicio de sesión exclusivo para trabajadores. Verás solo los módulos que corresponden a tu rol.</p><ul class="ticks"><li>Paneles internos por rol</li><li>Permisos validados en el servidor</li><li>Sin registro público de trabajadores</li></ul><button class="fl lnk" onclick="go('ciudadano')">¿Eres ciudadano? Ir al Acceso Ciudadano</button></div>
<div class="acc-col"><div class="card acc-card-f"><h2>Iniciar sesión</h2><p class="mu sm">Las cuentas del personal las crea un administrador.</p>${msgEr(mem.err)}${fld('e', 'Correo institucional', { type: 'email', ac: 'username', val: mem.em })}${fld('p', 'Contraseña', { type: 'password', ac: 'current-password', enter: "doLogin('personal')" })}
<div class="row"><button id="bLog" class="btn cta" onclick="doLogin('personal')">Entrar al panel</button><button class="btn s" onclick="go('recuperar')">Olvidé mi contraseña</button></div></div>
<div class="card rv" style="margin-top:14px"><h3>Cuentas de demostración</h3><p class="mu sm">Contraseña de todas: <b>${PW}</b>. Toca una para llenar el formulario.</p><div class="row" style="margin:10px 0 0">${DEMO.filter(d => d[1] != 'cliente').map(([r, c]) => `<button class="btn s sm" onclick="demoFill('${c}')">${r}</button>`).join('')}</div></div></div></section>`;
}
function demoFill(c) { const e = $('#e'), p = $('#p'); e.value = c + '@aguaclara.do'; p.value = PW; [e, p].forEach(i => i.dispatchEvent(new Event('input'))); p.focus(); }
function vRecuperar() { /* recuperación para el personal (mismo servicio, pantalla propia) */
  if (mem.step == 'new') return `<section class="acc-wrap staff"><div class="acc-side"><span class="ac-i big">${ICO.id}</span><h1>Nueva contraseña</h1><p>Crea una contraseña nueva para tu cuenta.</p></div><div class="card acc-card-f"><h2>Crea tu nueva contraseña</h2>${msgEr(mem.err)}${fld('np', 'Nueva contraseña (mínimo 8)', { type: 'password', ac: 'new-password', enter: 'setNew()' })}<div class="row"><button id="bNew" class="btn cta" onclick="setNew()">Guardar contraseña</button></div></div></section>`;
  const t = mem.tk;
  return `<section class="acc-wrap staff"><div class="acc-side"><span class="ac-i big">${ICO.id}</span><h1>Recuperar contraseña</h1><p>Te enviaremos un enlace para restablecerla.</p></div><div class="card acc-card-f"><h2>Recupera tu acceso</h2>${msgEr(mem.err && !mem.info ? mem.err : '')}${mem.info ? msgOk(mem.info) : ''}${fld('re', 'Correo de tu cuenta', { type: 'email', ac: 'email', val: mem.em })}<div class="row"><button id="bRec" class="btn cta" onclick="doReq()">Enviar enlace</button><button class="btn s" onclick="go('personal')">Volver</button></div>
${t && t.k ? `<div class="card" style="background:var(--mint)"><b>Correo simulado</b><p class="sm">El enlace vence a las ${new Date(t.exp).toLocaleTimeString('es-DO')} (${db.cfg.resetMin} min).</p><button class="btn sm" onclick="mem.step='new';mem.k='${t.k}';mem.err='';R()">Abrir enlace de recuperación</button></div>` : ''}</div></section>`;
}

/* ---- Acciones ---- */
async function doLogin(acceso) {
  const e = $('#e').value.trim(), p = $('#p').value; if (!e || !p) { mem = { ...mem, err: 'Escribe tu correo y tu contraseña.', em: e }; return R(); }
  btnBusy('bLog', true);
  const r = await api('POST', '/login', { correo: e, clave: p, acceso });
  if (!r.ok) { mem = { ...mem, err: r.error || 'Correo o contraseña incorrectos.', em: e, ok: '' }; return R(); }
  await load(); uiWelcome(cur() && cur().name);
  if (NEXT) { const n = NEXT; NEXT = null; v = n.v; mem = n.mem || {}; R(); scrollTo(0, 0); return; } // vuelve a lo que quería hacer (reportar)
  if (acceso == 'ciudadano') { go('cuenta'); return; }
  go('panel', can('operaciones', 'r') ? 'operaciones' : 'reportes'); if (window.loadTab) loadTab();
}
async function selfReg() {
  const o = { nombre: $('#n1').value.trim(), correo: $('#m1').value.trim(), telefono: $('#t1').value.trim(), clave: $('#w1').value };
  if (!o.nombre || !o.correo || !o.clave) { mem = { ...mem, err: 'Completa nombre, correo y contraseña.', f: { n: o.nombre, m: o.correo, t: o.telefono } }; return R(); }
  btnBusy('bReg', true); const r = await api('POST', '/registro', o);
  if (!r.ok) { mem = { ...mem, err: r.error, f: { n: o.nombre, m: o.correo, t: o.telefono } }; return R(); }
  mem = { cm: 'login', em: o.correo, ok: 'Cuenta creada. Ya puedes iniciar sesión.' }; R();
}
async function doReq() {
  const e = $('#re').value.trim(); btnBusy('bRec', true); const r = await api('POST', '/recuperar', { correo: e });
  mem = { ...mem, em: e, tk: r.ok ? r : null, err: r.ok ? '' : r.error, info: r.ok && !r.k ? 'Si el correo existe, recibirás un enlace.' : '' }; R();
}
async function setNew() {
  btnBusy('bNew', true); const r = await api('POST', '/recuperar/usar', { token: mem.k, clave: $('#np').value });
  if (r.ok) { const ciu = v == 'ciudadano'; toast('Contraseña actualizada. Ya puedes iniciar sesión.'); mem = { cm: 'login', ok: 'Contraseña actualizada. Ya puedes iniciar sesión.' }; go(ciu ? 'ciudadano' : 'personal'); }
  else { mem.err = r.error; R(); }
}

/* ---- Cuenta ciudadana: perfil, nuevos reportes e historial ---- */
async function cargaMis() { const r = await api('GET', '/mis-reportes'); mem.mis = r.ok ? r.items : []; mem.misOk = true; if (v == 'cuenta') R(); }
const EST = ['Recibido', 'En revisión', 'Atendido'];
function vCuenta() {
  const u = cur(); if (!mem.misOk && !mem.misLoading) { mem.misLoading = true; cargaMis(); }
  const L = mem.mis || [], f = (t) => new Date(t).toLocaleDateString('es-DO', { day: '2-digit', month: 'short', year: 'numeric' });
  return `<section class="cuenta"><div class="cu-head"><span class="ac-i big">${ICO.user}</span><div><span class="tag">Cuenta ciudadana</span><h1>Hola, ${esc(u.name.split(' ')[0])}</h1><p class="mu">Desde aquí reportas averías y sigues su atención.</p></div><div class="row"><button class="btn cta" onclick="go('reportar')">Reportar una avería</button><button class="btn s" onclick="out()">Cerrar sesión</button></div></div>
<div class="cu-g"><article class="card"><h2>Mis reportes</h2>${!mem.misOk ? '<p class="mu">Cargando…</p>' : L.length ? `<div class="tw"><table><caption class="vh">Historial de reportes</caption><tr><th>Código</th><th>Fecha</th><th>Tipo</th><th>Sector</th><th>Estado</th><th></th></tr>${L.map(r => `<tr><td><b>${esc(r.code)}</b></td><td>${f(r.creado)}</td><td>${esc(r.tipo)}</td><td>${esc(r.sec)}</td><td><span class="tag ${r.est == 2 ? 'ok' : 'warn'}">${EST[r.est] || ''}</span></td><td><button class="btn s sm" onclick="seguir('${esc(r.code)}')">Ver seguimiento</button></td></tr>`).join('')}</table></div>` : '<p class="mu">Aún no tienes reportes. Cuando envíes uno con tu cuenta, aparecerá aquí.</p><div class="row"><button class="btn" onclick="go(\'reportar\')">Reportar una avería</button></div>'}</article>
<article class="card"><h2>Mi perfil</h2>${mem.pm ? `<div class="msg ${mem.pe ? 'er' : 'ok'}" role="status">${esc(mem.pm)}</div>` : ''}${fld('pn', 'Nombre completo', { val: u.name, ac: 'name' })}${fld('pt', 'Teléfono', { val: u.phone || '', type: 'tel', ac: 'tel', req: false })}<p class="mu sm">Correo: <b>${esc(u.email)}</b></p><div class="row"><button id="bPf" class="btn" onclick="guardaPerfil()">Guardar perfil</button></div>
<h3 style="margin-top:18px">Cambiar contraseña</h3>${fld('pa', 'Contraseña actual', { type: 'password', ac: 'current-password' })}${fld('pw', 'Nueva contraseña (mínimo 8)', { type: 'password', ac: 'new-password' })}<div class="row"><button id="bPw" class="btn s" onclick="cambiaClave()">Cambiar contraseña</button></div></article></div></section>`;
}
async function seguir(c) { const r = await api('GET', '/reportes/publico/' + encodeURIComponent(c)); if (r.ok) { mem = { rep: r.item }; v = 'seguimiento'; R(); scrollTo(0, 0); } else toast(r.error || 'No se encontró el reporte', 'er'); }
async function guardaPerfil() { btnBusy('bPf', true); const r = await api('PUT', '/perfil', { nombre: $('#pn').value.trim(), telefono: $('#pt').value.trim() }); if (r.ok) { await load(); mem.pm = 'Perfil actualizado.'; mem.pe = 0; } else { mem.pm = r.error; mem.pe = 1; } R(); }
async function cambiaClave() { btnBusy('bPw', true); const r = await api('PUT', '/perfil/clave', { actual: $('#pa').value, nueva: $('#pw').value }); mem.pm = r.ok ? 'Contraseña actualizada.' : r.error; mem.pe = r.ok ? 0 : 1; R(); }
