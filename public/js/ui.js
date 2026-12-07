/* Agua Clara RD · Capa de interacción (no contiene reglas de negocio).
   - Confirmación antes de acciones destructivas
   - Estado de carga y prevención de envíos duplicados en botones
   - Mejoras de accesibilidad aplicadas después de cada render
   - Menú móvil
   Los módulos siguen funcionando igual si este archivo no se carga. */
(function () {
  'use strict';

  /* ---------- Confirmación accesible (<dialog>) ---------- */
  window.uiConfirm = function (titulo, texto, okTxt) {
    return new Promise(function (res) {
      var d = document.createElement('dialog'); d.className = 'cf'; d.setAttribute('aria-labelledby', 'cf-t');
      var f = document.createElement('form'); f.method = 'dialog';
      var h = document.createElement('h3'); h.id = 'cf-t'; h.textContent = titulo;
      var p = document.createElement('p'); p.className = 'mu'; p.textContent = texto;
      var r = document.createElement('div'); r.className = 'row';
      var no = document.createElement('button'); no.type = 'submit'; no.value = 'no'; no.className = 'btn s'; no.textContent = 'Volver';
      var si = document.createElement('button'); si.type = 'submit'; si.value = 'si'; si.className = 'btn r'; si.textContent = okTxt || 'Confirmar';
      r.appendChild(no); r.appendChild(si); f.appendChild(h); f.appendChild(p); f.appendChild(r); d.appendChild(f);
      var prev = document.activeElement;
      d.addEventListener('close', function () { var ok = d.returnValue === 'si'; d.remove(); try { if (prev && prev.focus && document.contains(prev)) prev.focus(); } catch (e) {} res(ok); });
      document.body.appendChild(d); d.showModal(); no.focus();
    });
  };

  /* Textos de los botones que requieren confirmación (acciones irreversibles) */
  var DESTRUCTIVO = /^(Eliminar|Cancelar (solicitud|entrega|operaci|asignaci|orden)|Anular|Desactivar)/i;

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button.btn');
    if (!b || b.disabled || b.closest('dialog.cf')) return;
    var txt = (b.textContent || '').trim();
    /* 1) Confirmación previa */
    if (b.classList.contains('r') && DESTRUCTIVO.test(txt) && !b._ok) {
      e.preventDefault(); e.stopImmediatePropagation();
      var cual = /^Eliminar/i.test(txt) ? 'Se eliminará este registro y la acción quedará registrada en la auditoría. No se puede deshacer.' : 'Esta acción cambiará el estado del registro y quedará registrada en la auditoría.';
      uiConfirm('¿Confirmas esta acción?', cual, txt).then(function (ok) { if (ok) { b._ok = true; b.click(); b._ok = false; } });
      return;
    }
    /* Onda de agua sutil al pulsar botones primarios (solo si el movimiento está permitido) */
    if (!b.classList.contains('s') && !b.classList.contains('r') && !matchMedia('(prefers-reduced-motion:reduce)').matches && document.documentElement.dataset.motion !== 'o' && document.documentElement.dataset.motion !== 'r') {
      var rc = b.getBoundingClientRect(), sz = Math.max(rc.width, rc.height) * 2, rp = document.createElement('span');
      rp.className = 'rip'; rp.style.cssText = 'width:' + sz + 'px;height:' + sz + 'px;left:' + (e.clientX - rc.left - sz / 2) + 'px;top:' + (e.clientY - rc.top - sz / 2) + 'px';
      b.appendChild(rp); setTimeout(function () { rp.remove(); }, 700);
    }
    /* 2) Evita envíos duplicados mientras se procesa */
    if (b._busy) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    b._busy = true; b.classList.add('is-loading'); b.setAttribute('aria-busy', 'true');
    setTimeout(function () { b._busy = false; b.classList.remove('is-loading'); b.removeAttribute('aria-busy'); }, 700);
  }, true);

  /* ---------- Menú móvil ---------- */
  window.toggleMenu = function () {
    var n = document.getElementById('mn'), b = document.getElementById('menu-b'); if (!n || !b) return;
    var o = n.classList.toggle('open'); b.setAttribute('aria-expanded', String(o)); b.textContent = o ? 'Cerrar' : 'Menú';
  };

  /* ---------- Colores de estado (solo por coincidencia exacta del texto) ---------- */
  var OK = /^(Aprobada|Aprobado|Completada|Completado|Entregada|Cerrada|Atendido|Resuelta|Activo|Activa|Disponible|Buena|Exitoso|Permitido|Recibido en almacén)$/i,
    ER = /^(Rechazada|Rechazado|Bloqueado|Cancelada|Cancelado|Dañado|Dañada|Crítica|Vencida|Vencido|Denegado|Desactivado|Inactivo)$/i,
    WA = /^(Pendiente|Recibido|En revisión|En proceso|En aprobación|En ejecución|Planificada|Abierta|En atención|Media|Alta|Requiere mantenimiento|Por vencer)$/i;

  /* ---------- Mejoras de accesibilidad tras cada render ---------- */
  window.uiPost = function () {
    var app = document.getElementById('app'); if (!app) return;
    app.querySelectorAll('th:not([scope])').forEach(function (t) { t.setAttribute('scope', 'col'); });
    app.querySelectorAll('.tw').forEach(function (w) { if (w.scrollWidth > w.clientWidth + 2) { w.tabIndex = 0; w.setAttribute('role', 'region'); if (!w.getAttribute('aria-label')) w.setAttribute('aria-label', 'Tabla desplazable'); } });
    app.querySelectorAll('.tag').forEach(function (t) {
      if (t.classList.contains('er') || t.classList.contains('warn') || t.classList.contains('ok')) return;
      var x = (t.textContent || '').trim();
      if (OK.test(x)) t.classList.add('ok'); else if (ER.test(x)) t.classList.add('er'); else if (WA.test(x)) t.classList.add('warn');
    });
    app.querySelectorAll('.err').forEach(function (w, i) {
      var c = w.querySelector('input,select,textarea'), m = w.querySelector('.em');
      if (c) c.setAttribute('aria-invalid', 'true');
      if (c && m) { if (!m.id) m.id = 'er-' + i; c.setAttribute('aria-describedby', m.id); }
    });
    app.querySelectorAll('.nl.on').forEach(function (n) { n.setAttribute('aria-current', 'page'); });
    if ('IntersectionObserver' in window) {
      document.documentElement.classList.add('js');
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.12 });
      if (app.querySelector('.hero-band')) app.querySelectorAll('main .card,main .step').forEach(function (n) { if (!n.closest('.hero-band')) n.classList.add('rv'); });
      var hb = app.querySelector('.hero-band'); if (hb) new IntersectionObserver(function (es) { hb.classList.toggle('paused', !es[0].isIntersecting); }).observe(hb); /* pausa las animaciones lentas cuando el hero no se ve */
      app.querySelectorAll('.rv').forEach(function (n) { io.observe(n); });
    }
    /* Consejos: la animación de cada tarjeta se activa con el cursor, al tocarla o al verla por primera vez en pantallas táctiles */
    var quiet = function () { var d = document.documentElement.dataset.motion; return d === 'r' || d === 'o'; };
    var cards = app.querySelectorAll('.card.cs');
    if (cards.length) {
      var touch = matchMedia('(hover:none)').matches;
      var burst = function (c, ms) { if (quiet()) return; c.classList.add('play'); clearTimeout(c._t); c._t = setTimeout(function () { c.classList.remove('play'); }, ms); };
      var io2 = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io2.unobserve(e.target); burst(e.target, 2900); } }); }, { threshold: 0.7 }) : null;
      cards.forEach(function (c) {
        c.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch' && !quiet()) { clearTimeout(c._t); c.classList.add('play'); } });
        c.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') c.classList.remove('play'); });
        c.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') burst(c, 2900); });
        if (touch && io2) io2.observe(c);
      });
    }
    app.querySelectorAll('a[target=_blank]:not([rel])').forEach(function (a) { a.rel = 'noopener'; });
  };

  /* Mensaje de estado emergente (success / error) */
  window.uiToast = function (m, tipo, forzar) {
    var t = document.getElementById('t'); if (!t) return;
    /* Los avisos informativos son opcionales; los errores y avisos críticos siempre se muestran. */
    if (tipo !== 'er' && !forzar && window.ACC && ACC.get('avisos') === '0') return;
    t.textContent = m; t.className = 'show ' + (tipo || 'ok');
    clearTimeout(uiToast.h); uiToast.h = setTimeout(function () { t.className = ''; }, tipo === 'er' ? 5200 : 3200);
  };
})();
