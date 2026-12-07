/* Agua Clara RD · Centro de Configuraciones.
   Todas las opciones modifican la interfaz de verdad (atributos data-* en <html> + CSS) y se guardan en localStorage (ver accesibilidad.js).
   No se toca la base de datos, la API, las sesiones ni los permisos. */
const CF = { cat: 'apariencia' };
const CFI = (p) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const CFC = [
  ['apariencia', 'Apariencia', CFI('<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 3a9 9 0 010 18"/>')],
  ['accesibilidad', 'Accesibilidad', CFI('<circle cx="12" cy="4.500" r="1.800"/><path d="M5 8.500l7 1.500 7-1.500M12 10v4.500M8.500 20l3.500-5.500 3.500 5.500"/>')],
  ['animaciones', 'Animaciones', CFI('<path d="M5 12h4l2-6 3 12 2-6h3"/>')],
  ['interfaz', 'Interfaz y navegación', CFI('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M13 9h5M13 13h5"/>')],
  ['notificaciones', 'Notificaciones', CFI('<path d="M6 17V11a6 6 0 1112 0v6l1.500 2h-15zM10 21h4"/>')],
  ['perfil', 'Perfil y cuenta', CFI('<circle cx="12" cy="8" r="3.600"/><path d="M5 20c0-3.600 3.100-6 7-6s7 2.400 7 6"/>')],
  ['privacidad', 'Privacidad y preferencias', CFI('<path d="M12 3l8 3v6c0 4.500-3.200 7.800-8 9-4.800-1.200-8-4.500-8-9V6z"/><path d="M9 12l2 2 4-4"/>')]
];
const CFCK = '<span class="cf-ck" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></span>';
const cfEff = (k) => (k == 'mov' ? ACC.mov() : ACC.get(k));

/* Tarjeta de opción (radio). `vis` = miniatura opcional. */
function cfR(k, val, txt, desc, vis) {
  const c = cfEff(k) == val;
  return `<label class="cf-opt${c ? ' on' : ''}"><input type="radio" name="cf-${k}" value="${val}" ${c ? 'checked' : ''} onchange="cfSet('${k}','${val}','${esc(txt)}')">${vis || ''}<span class="cf-ot"><b>${txt}</b>${desc ? `<small>${desc}</small>` : ''}</span>${CFCK}</label>`;
}
/* Interruptor real (checkbox con role=switch). */
function cfS(k, txt, desc, on = '1', off = '0') {
  const c = ACC.get(k) == on;
  return `<label class="sw cf-sw"><input type="checkbox" role="switch" ${c ? 'checked' : ''} onchange="cfSet('${k}',this.checked?'${on}':'${off}','${esc(txt)}')"><span class="sw-t"></span><span><b>${txt}</b><small>${desc}</small></span></label>`;
}
function cfSet(k, val, nombre) {
  ACC.set(k, val);
  document.querySelectorAll(`input[name=cf-${k}]`).forEach((i) => i.closest('label').classList.toggle('on', i.checked));
  cfMsg('Guardado: ' + nombre + '. Se aplicó en este dispositivo.');
  if (k == 'mov' || k == 'dens' || k == 'acento') cfRefreshPrev();
  if (window.uiToast) uiToast('Preferencia guardada', 'ok');
}
function cfMsg(t) { const e = document.getElementById('cf-st'); if (e) { e.textContent = ''; setTimeout(() => { e.textContent = t; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }, 30); } }
function cfRefreshPrev() { const p = document.getElementById('cf-prev'); if (p) p.outerHTML = cfPrev(); }

/* Vista previa: usa los componentes reales (card, btn, tag, enlace, input), por lo que refleja exactamente el sitio. */
function cfPrev() {
  return `<aside class="card cf-prev" id="cf-prev" aria-label="Vista previa de tus ajustes"><div class="cf-ph"><b>Vista previa</b><span class="tag">Ejemplo</span></div>
<h3>Fuga en vía pública</h3><p>Texto de ejemplo para comprobar tamaño, espaciado, contraste y lectura. <a href="#" onclick="return false">Enlace de ejemplo</a>.</p>
<div class="row"><button type="button" class="btn cta" onclick="cfDemo()">Botón principal</button><button type="button" class="btn s" onclick="cfDemo()">Botón secundario</button></div>
<label for="cf-pi">Campo de ejemplo</label><input id="cf-pi" placeholder="Escribe aquí para probar el foco"><div class="cf-sem"><span class="tag ok">Confirmación</span><span class="tag warn">Advertencia</span><span class="tag er">Error</span></div></aside>`;
}

/* Tema: miniaturas que representan cada modo. */
const cfMini = (m) => `<span class="cf-mini ${m}" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i><i class="b4"></i></span>`;
const cfDens = (m) => `<span class="cf-dn ${m}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
const cfSw = (m) => `<span class="cf-swc ${m}" aria-hidden="true"></span>`;

function cfPanel(c) {
  const u = cur(), staff = u && u.role != 'Cliente', mods = staff ? Object.keys(MODS).filter((k) => can(k, 'r')).map((k) => MODS[k]) : [];
  const rst = (g, t) => `<div class="cf-rs"><button type="button" class="btn s sm" onclick="cfReset('${g}')">${t}</button></div>`;
  if (c == 'apariencia') return `<h2>Apariencia</h2><p class="mu">Elige cómo se ve la plataforma. El cambio es inmediato.</p>
<h3>Tema</h3><div class="cf-grid3" role="radiogroup" aria-label="Tema">${cfR('tema', 'light', 'Claro', 'Fondo blanco, ideal con mucha luz.', cfMini('light'))}${cfR('tema', 'dark', 'Oscuro', 'Más cómodo de noche.', cfMini('dark'))}${cfR('tema', 'auto', 'Automático', 'Sigue a tu dispositivo.', cfMini('auto'))}</div>
<h3>Color de acento</h3><p class="hint">Solo cambia botones, enlaces y selecciones. Los colores de error, advertencia y confirmación no cambian. Todas las opciones mantienen contraste suficiente.</p>
<div class="cf-grid3" role="radiogroup" aria-label="Color de acento">${cfR('acento', 'az', 'Azul institucional', 'Predeterminado.', cfSw('az'))}${cfR('acento', 'tq', 'Turquesa', '', cfSw('tq'))}${cfR('acento', 'vt', 'Verde azulado', '', cfSw('vt'))}</div>
<h3>Densidad visual</h3><p class="hint">Ajusta espacios de tarjetas, formularios y tablas. Los botones mantienen un tamaño táctil seguro.</p>
<div class="cf-grid3" role="radiogroup" aria-label="Densidad visual">${cfR('dens', 'c', 'Cómoda', 'Más aire entre elementos.', cfDens('c'))}${cfR('dens', 'n', 'Normal', 'Equilibrada.', cfDens('n'))}${cfR('dens', 'k', 'Compacta', 'Más contenido a la vez.', cfDens('k'))}</div>${rst('apariencia', 'Restaurar apariencia')}`;
  if (c == 'accesibilidad') return `<h2>Accesibilidad</h2><p class="mu">Cada interruptor cambia la interfaz de inmediato; puedes comprobarlo en la vista previa.</p>
<h3>Tamaño del texto</h3><div class="cf-grid3" role="radiogroup" aria-label="Tamaño del texto">${cfR('tam', 'n', 'Normal', '')}${cfR('tam', 'm', 'Grande', '+12 %')}${cfR('tam', 'g', 'Muy grande', '+25 %')}</div>
<h3>Contraste</h3><div class="cf-grid2" role="radiogroup" aria-label="Contraste">${cfR('cont', 'n', 'Estándar', '')}${cfR('cont', 'a', 'Alto contraste', 'Textos y bordes más marcados.')}</div>
<h3>Lectura</h3><div class="cf-list">${cfS('esp', 'Espaciado de texto ampliado', 'Más separación entre letras, palabras y líneas.', 'a', 'n')}${cfS('lect', 'Lectura cómoda', 'Más altura de línea y separación entre párrafos; líneas más cortas en bloques largos.')}</div>
<h3>Navegación y enlaces</h3><div class="cf-list">${cfS('foco', 'Foco reforzado', 'Contorno grueso y visible al navegar con la tecla Tab.')}${cfS('enl', 'Enlaces siempre subrayados', 'Los enlaces se distinguen sin depender del color.')}${cfS('efx', 'Reducir efectos decorativos', 'Quita sombras, transparencias y degradados que no son esenciales.')}</div>${rst('accesibilidad', 'Restaurar accesibilidad')}`;
  if (c == 'animaciones') {
    const m = ACC.mov(), aviso = ACC.get('mov') == 'a' && ACC.os();
    return `<h2>Animaciones</h2><p class="mu">Controla el movimiento de la interfaz. Se respeta siempre tu elección.</p>${aviso ? '<div class="banner" role="note"><b>Tu dispositivo pide reducir el movimiento</b>, por eso se muestra «Reducidas». Elige «Normales» si prefieres verlas igualmente.</div>' : ''}
<div class="cf-grid3" role="radiogroup" aria-label="Animaciones">${cfR('mov', 'n', 'Normales', 'Elevaciones, transiciones y microanimaciones.', '<span class="cf-mv n" aria-hidden="true"><i></i></span>')}${cfR('mov', 'r', 'Reducidas', 'Solo cambios de color; sin desplazamientos ni zoom.', '<span class="cf-mv r" aria-hidden="true"><i></i></span>')}${cfR('mov', 'o', 'Desactivadas', 'Sin animaciones ni transiciones.', '<span class="cf-mv o" aria-hidden="true"><i></i></span>')}</div>
<div class="card cf-test"><div><b>Probar animación</b><p class="mu sm" id="cf-demo-t">${m == 'o' ? 'En este modo no hay animaciones: el cambio es instantáneo.' : m == 'r' ? 'En este modo solo cambia el color.' : 'Verás una transición suave. Dura menos de un segundo.'}</p></div><div class="cf-demo-box"><span id="cf-demo" class="cf-demo" aria-hidden="true"></span><button type="button" class="btn s" onclick="cfDemo()">Probar</button></div></div>${rst('animaciones', 'Restaurar animaciones')}`;
  }
  if (c == 'interfaz') return `<h2>Interfaz y navegación</h2><p class="mu">Ajustes que se aplican al panel del personal y a las tablas.</p>
${staff ? `<h3>Menú lateral</h3><div class="cf-list">${cfS('menu', 'Menú lateral compacto', 'Reduce el ancho y el espacio del menú del panel. Todas tus opciones autorizadas siguen disponibles.')}<div class="cf-row"><span><b>Grupos del menú</b><small>El panel recuerda qué grupos dejas contraídos o expandidos${ACC.grupos().length ? `. Ahora hay ${ACC.grupos().length} contraído(s).` : '.'}</small></span><button type="button" class="btn s sm" onclick="cfGrupos()" ${ACC.grupos().length ? '' : 'disabled'}>Expandir todos</button></div></div>` : '<div class="banner" role="note">El menú lateral compacto y los grupos del menú aparecen cuando inicias sesión como personal.</div>'}
<h3>Tablas</h3><div class="cf-grid2" role="radiogroup" aria-label="Densidad de tablas">${cfR('tabla', 'c', 'Cómoda', 'Filas con más espacio.')}${cfR('tabla', 'k', 'Compacta', 'Más filas visibles.')}</div>
<h3>Confirmaciones</h3><div class="cf-lock"><span class="cf-lk" aria-hidden="true">${CFI('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>')}</span><span><b>Siempre activas</b><small>Eliminar, anular, cancelar o desactivar pide confirmación. No se puede desactivar para proteger tus datos.</small></span></div>${rst('navegacion', 'Restaurar navegación')}`;
  if (c == 'notificaciones') return `<h2>Notificaciones</h2><p class="mu">La plataforma muestra avisos dentro de la página. No envía correos, SMS ni notificaciones push.</p>
<h3>Opcionales</h3><div class="cf-list">${cfS('avisos', 'Avisos informativos emergentes', 'Mensajes breves como «Preferencia guardada» o «Estado actualizado».')}${staff ? cfS('contal', 'Contador de alertas sin leer', 'Muestra el número de alertas pendientes en el panel del personal.') : ''}</div>
<h3>Obligatorios</h3><div class="cf-lock"><span class="cf-lk" aria-hidden="true">${CFI('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>')}</span><span><b>Errores y avisos de seguridad</b><small>Siempre se muestran: acceso denegado, sesión vencida o fallos al guardar.</small></span></div>${rst('notificaciones', 'Restaurar notificaciones')}`;
  if (c == 'perfil') {
    if (!u) return `<h2>Perfil y cuenta</h2><div class="cf-prof"><span class="cf-av" aria-hidden="true">${CFI('<circle cx="12" cy="8" r="3.600"/><path d="M5 20c0-3.600 3.100-6 7-6s7 2.400 7 6"/>')}</span><div><h3 style="margin:0;text-transform:none;letter-spacing:0;font-size:20px;color:var(--n)">Estás navegando como visitante</h3><p class="mu">Puedes consultar un reporte con su código sin cuenta. Para reportar una avería necesitas iniciar sesión.</p><div class="row"><button class="btn cta" onclick="go('acceso')">Iniciar sesión</button></div></div></div>`;
    return `<h2>Perfil y cuenta</h2><div class="cf-prof"><span class="cf-av" aria-hidden="true">${esc((u.name || '?').trim().charAt(0).toUpperCase())}</span><div><h3 style="margin:0;text-transform:none;letter-spacing:0;font-size:20px;color:var(--n)">${esc(u.name)}</h3><p><span class="tag">${esc(u.role)}</span></p>${staff ? `<p class="mu sm">Módulos disponibles para tu rol: ${mods.length ? mods.map(esc).join(', ') : 'ninguno'}.</p>` : '<p class="mu sm">Cuenta ciudadana: puedes reportar averías y ver tu historial.</p>'}<div class="row">${staff ? `<button class="btn cta" onclick="go('panel','perfil');if(window.loadTab)loadTab()">Ver mi perfil</button><button class="btn" onclick="go('panel')">Ir a mi panel</button>` : `<button class="btn cta" onclick="go('cuenta')">Ir a mi cuenta</button>`}<button class="btn r" onclick="out()">Cerrar sesión</button></div></div></div>`;
  }
  /* privacidad */
  const kv = [['Tema', 'tema'], ['Color de acento', 'acento'], ['Densidad visual', 'dens'], ['Tamaño del texto', 'tam'], ['Contraste', 'cont'], ['Foco reforzado', 'foco'], ['Enlaces subrayados', 'enl'], ['Espaciado del texto', 'esp'], ['Lectura cómoda', 'lect'], ['Efectos decorativos reducidos', 'efx'], ['Animaciones', 'mov'], ['Menú compacto', 'menu'], ['Densidad de tablas', 'tabla'], ['Avisos informativos', 'avisos'], ['Contador de alertas', 'contal']];
  const per = kv.filter(([, k]) => ACC.get(k) != ACC.def(k)).length + (ACC.grupos().length ? 1 : 0);
  return `<h2>Privacidad y preferencias</h2><p class="mu">Tus preferencias visuales se guardan <b>solo en este navegador</b> (almacenamiento local). No se envían al servidor ni se asocian a tu cuenta.</p>
<div class="cf-lock"><span class="cf-lk" aria-hidden="true">${CFI('<path d="M12 3l8 3v6c0 4.500-3.200 7.800-8 9-4.800-1.200-8-4.500-8-9V6z"/><path d="M9 12l2 2 4-4"/>')}</span><span><b>No se guarda información sensible</b><small>Nunca se almacenan contraseñas, tokens, reportes ni datos personales en estas preferencias. Restablecer no elimina reportes, usuarios, operaciones, sesiones ni registros.</small></span></div>
<h3>Qué se guarda en este dispositivo</h3><div class="tw cf-tw"><table><tr><th scope="col">Preferencia</th><th scope="col">Valor guardado</th></tr>${kv.map(([n, k]) => `<tr><td>${n}</td><td>${ACC.get(k) != ACC.def(k) ? '<span class="tag">Personalizado</span>' : '<span class="mu">Predeterminado</span>'}</td></tr>`).join('')}<tr><td>Grupos del menú contraídos</td><td>${ACC.grupos().length ? '<span class="tag">Personalizado</span>' : '<span class="mu">Predeterminado</span>'}</td></tr></table></div>
<h3>Restablecer</h3><div class="cf-rs wrap"><button type="button" class="btn s" onclick="cfReset('apariencia')">Restaurar apariencia</button><button type="button" class="btn s" onclick="cfReset('accesibilidad')">Restaurar accesibilidad</button><button type="button" class="btn r" onclick="cfReset('todo')" ${per ? '' : 'disabled'}>Restaurar todas las preferencias visuales</button></div><p class="hint">Preferencias personalizadas ahora: ${per}.</p>`;
}

function vConfig() {
  return `<section class="cf"><header class="cf-h"><span class="tag">Preferencias</span><h1>Configuraciones</h1><p class="lead">Personaliza cómo se ve y se comporta Agua Clara RD. Los cambios se aplican al instante y se guardan en este dispositivo, con o sin sesión.</p><p id="cf-st" class="cf-st" role="status" aria-live="polite"></p></header>
<div class="cf-l"><div class="cf-n" role="tablist" aria-label="Categorías de configuración" aria-orientation="vertical" onkeydown="cfKey(event)">${CFC.map(([k, n, ic]) => `<button type="button" role="tab" id="cft-${k}" aria-selected="${CF.cat == k}" aria-controls="cf-panel" tabindex="${CF.cat == k ? 0 : -1}" class="cf-t${CF.cat == k ? ' on' : ''}" onclick="cfCat('${k}')">${ic}<span>${n}</span></button>`).join('')}</div>
<div class="cf-pw"><div class="cf-p card" id="cf-panel" role="tabpanel" tabindex="-1" aria-labelledby="cft-${CF.cat}">${cfPanel(CF.cat)}</div>${CF.cat == 'apariencia' || CF.cat == 'accesibilidad' ? cfPrev() : ''}</div></div></section>`;
}
function cfCat(k) {
  CF.cat = k; const l = document.querySelector('.cf-l'); if (!l) return;
  document.querySelectorAll('.cf-t').forEach((b) => { const on = b.id == 'cft-' + k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  const pw = l.querySelector('.cf-pw'); pw.innerHTML = `<div class="cf-p card swap" id="cf-panel" role="tabpanel" tabindex="-1" aria-labelledby="cft-${k}">${cfPanel(k)}</div>${k == 'apariencia' || k == 'accesibilidad' ? cfPrev() : ''}`;
  cfMsg('');
}
function cfKey(e) {
  const tabs = [...document.querySelectorAll('.cf-t')], i = tabs.indexOf(document.activeElement); if (i < 0) return;
  const k = e.key; let n = -1;
  if (k == 'ArrowDown' || k == 'ArrowRight') n = (i + 1) % tabs.length; else if (k == 'ArrowUp' || k == 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length; else if (k == 'Home') n = 0; else if (k == 'End') n = tabs.length - 1;
  if (n < 0) return; e.preventDefault(); tabs[n].focus(); cfCat(tabs[n].id.slice(4));
}
function cfDemo() {
  const d = document.getElementById('cf-demo'); if (!d) { if (window.uiToast) uiToast(ACC.mov() == 'o' ? 'Sin animaciones: el cambio es instantáneo' : 'Así responde la interfaz con tu preferencia', 'ok'); return; }
  d.classList.remove('go'); void d.offsetWidth; d.classList.add('go');
}
async function cfReset(g) {
  const nom = { apariencia: 'la apariencia', accesibilidad: 'la accesibilidad', animaciones: 'las animaciones', navegacion: 'la navegación', notificaciones: 'las notificaciones', todo: 'todas las preferencias visuales' }[g];
  const ok = await uiConfirm('¿Restaurar ' + nom + '?', 'Se volverá a los valores predeterminados en este dispositivo. No se elimina ningún reporte, usuario, operación ni sesión.', 'Restaurar');
  if (!ok) return;
  ACC.reset(g == 'todo' ? undefined : g); R();
  setTimeout(() => cfMsg('Listo: se restauró ' + nom + ' a sus valores predeterminados.'), 60);
  if (window.uiToast) uiToast('Preferencias restauradas', 'ok');
}
function cfGrupos() { ACC.setGrupos([]); if (document.querySelector('.cf')) cfCat('interfaz'); cfMsg('Se expandieron todos los grupos del menú.'); }
