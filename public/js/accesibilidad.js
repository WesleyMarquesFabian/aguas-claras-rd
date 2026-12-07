/* Preferencias de apariencia y accesibilidad (visitantes y usuarios autenticados).
   Se guardan en este navegador (localStorage) y se aplican antes de pintar la página.
   Atributos en <html>: data-theme, data-size, data-contrast, data-motion, data-focus, data-links */
(function () {
  /* Todas las preferencias son visuales, no sensibles, y viven solo en este navegador (localStorage, prefijo ac_).
     Nunca se guardan contraseñas, tokens ni datos de reportes/usuarios. */
  var D = { tema: 'auto', acento: 'az', dens: 'n', tam: 'n', cont: 'n', foco: '0', enl: '0', esp: 'n', lect: '0', efx: '0', mov: 'a',
            menu: '0', tabla: 'c', avisos: '1', contal: '1' };
  var K = { tema: 'ac_tema', acento: 'ac_acento', dens: 'ac_dens', tam: 'ac_tam', cont: 'ac_cont', foco: 'ac_foco', enl: 'ac_enl', esp: 'ac_esp', lect: 'ac_lect', efx: 'ac_efx',
            mov: 'ac_mov', menu: 'ac_menu', tabla: 'ac_tabla', avisos: 'ac_avisos', contal: 'ac_contal' };
  var OK = { tema: ['light', 'dark', 'auto'], acento: ['az', 'tq', 'vt'], dens: ['c', 'n', 'k'], tam: ['n', 'm', 'g'], cont: ['n', 'a'], foco: ['0', '1'], enl: ['0', '1'], esp: ['n', 'a'], lect: ['0', '1'],
             efx: ['0', '1'], mov: ['a', 'n', 'r', 'o'], menu: ['0', '1'], tabla: ['c', 'k'], avisos: ['0', '1'], contal: ['0', '1'] };
  /* Categorías para «Restablecer»: cada una toca únicamente sus propias claves. */
  var GR = { apariencia: ['tema', 'acento', 'dens'], accesibilidad: ['tam', 'cont', 'foco', 'enl', 'esp', 'lect', 'efx'], animaciones: ['mov'], navegacion: ['menu', 'tabla'], notificaciones: ['avisos', 'contal'] };
  var KG = 'ac_grupos';
  function get(k) { var v; try { v = localStorage.getItem(K[k]); } catch (e) {} return OK[k].indexOf(v) > -1 ? v : D[k]; }
  function os() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }
  /* Movimiento efectivo: «a» (por defecto) sigue al dispositivo; n/r/o son elecciones explícitas del usuario. */
  function mov() { var m = get('mov'); return m === 'a' ? (os() ? 'r' : 'n') : m; }
  /* Una elección explícita desactiva las reglas @media(prefers-reduced-motion) para que mande lo que el usuario eligió. */
  var MR = null;
  function medias() { MR = []; try { Array.prototype.forEach.call(document.styleSheets, function (ss) { var rs; try { rs = ss.cssRules; } catch (e) { return; } Array.prototype.forEach.call(rs, function (r) { if (r.type === 4 && /prefers-reduced-motion/.test(r.media.mediaText)) MR.push([r, r.media.mediaText]); }); }); } catch (e) {} }
  function reglasOS() { if (!MR) medias(); var auto = get('mov') === 'a'; MR.forEach(function (x) { try { x[0].media.mediaText = auto ? x[1] : 'not all'; } catch (e) {} }); }
  function aplicar() {
    var h = document.documentElement, t = get('tema');
    if (t === 'light' || t === 'dark') h.setAttribute('data-theme', t); else h.removeAttribute('data-theme');
    h.setAttribute('data-size', get('tam')); h.setAttribute('data-contrast', get('cont')); h.setAttribute('data-motion', mov());
    h.setAttribute('data-focus', get('foco')); h.setAttribute('data-links', get('enl'));
    h.setAttribute('data-accent', get('acento')); h.setAttribute('data-dens', get('dens')); h.setAttribute('data-spacing', get('esp'));
    h.setAttribute('data-reading', get('lect')); h.setAttribute('data-fx', get('efx')); h.setAttribute('data-menu', get('menu')); h.setAttribute('data-tabla', get('tabla'));
    reglasOS();
  }
  function set(k, v) { if (!K[k] || OK[k].indexOf(v) < 0) return; try { localStorage.setItem(K[k], v); } catch (e) {} aplicar(); sync(); }
  function limpiar(ks) { ks.forEach(function (k) { try { localStorage.removeItem(K[k]); } catch (e) {} }); }
  function grupos() { try { var a = JSON.parse(localStorage.getItem(KG)); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; } }
  function setGrupos(a) { try { localStorage.setItem(KG, JSON.stringify(a)); } catch (e) {} }
  /* g = nombre de categoría; sin g restablece todas las preferencias visuales (nada de datos del sistema). */
  function reset(g) {
    if (g && GR[g]) { limpiar(GR[g]); if (g === 'navegacion') { try { localStorage.removeItem(KG); } catch (e) {} } }
    else { limpiar(Object.keys(K)); try { localStorage.removeItem(KG); } catch (e) {} }
    aplicar(); sync();
  }
  window.ACC = { get: get, set: set, reset: reset, mov: mov, os: os, grupos: grupos, setGrupos: setGrupos, def: function (k) { return D[k]; }, claves: function () { return Object.keys(K).map(function (k) { return K[k]; }).concat([KG]); } };
  aplicar();
  window.addEventListener('load', reglasOS);
  if (window.matchMedia) { try { matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change', function () { aplicar(); if (typeof R == 'function' && typeof v != 'undefined' && v == 'config') R(); }); } catch (e) {} }

  var w, b, p;
  function sync() {
    if (!w) return;
    var t = get('tema'); w.querySelectorAll('input[name=acc-t]').forEach(function (i) { i.checked = i.value === t; });
    var ic = t === 'dark' ? 'moon' : t === 'light' ? 'sun' : 'auto'; b.setAttribute('data-i', ic);
    b.setAttribute('aria-label', 'Apariencia y accesibilidad. Tema actual: ' + (t === 'dark' ? 'oscuro' : t === 'light' ? 'claro' : 'automático'));
  }
  var SVG = '<svg class="i-sun" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' +
    '<svg class="i-moon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/></svg>' +
    '<svg class="i-auto" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 010 18z" fill="currentColor"/></svg>';
  window.addEventListener('DOMContentLoaded', function () {
    w = document.createElement('div'); w.id = 'acc';
    w.innerHTML = '<button type="button" id="acc-b" aria-haspopup="true" aria-expanded="false" aria-controls="acc-p">' + SVG + '</button>' +
      '<div id="acc-p" role="group" aria-label="Tema de la página" hidden><b>Tema</b>' +
      '<label><input type="radio" name="acc-t" value="light"> Claro</label><label><input type="radio" name="acc-t" value="dark"> Oscuro</label><label><input type="radio" name="acc-t" value="auto"> Automático</label>' +
      '<button type="button" class="btn s sm" id="acc-m">Más opciones…</button></div>';
    document.body.appendChild(w); b = w.querySelector('#acc-b'); p = w.querySelector('#acc-p');
    function cerrar(f) { p.hidden = true; b.setAttribute('aria-expanded', 'false'); if (f) b.focus(); }
    b.onclick = function () { var o = p.hidden; p.hidden = !o; b.setAttribute('aria-expanded', String(o)); sync(); };
    w.addEventListener('change', function (e) { if (e.target.name === 'acc-t') { set('tema', e.target.value); if (window.uiToast) uiToast('Tema guardado', 'ok'); } });
    w.querySelector('#acc-m').onclick = function () { cerrar(false); if (window.go) go('config'); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !p.hidden) cerrar(true); });
    document.addEventListener('click', function (e) { if (!p.hidden && !w.contains(e.target)) cerrar(false); });
    window.addEventListener('storage', function () { aplicar(); sync(); });
    sync();
  });
})();
