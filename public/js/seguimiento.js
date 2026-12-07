/* Agua Clara RD · Seguimiento de reportes (barra de etapas, estado actual, historial y actualización automática).
   Todo el contenido sale de GET /api/reportes/publico/:codigo (estado, fechas reales e historial). No hay datos simulados. */
const SG = {
  nombres: ['Recibido', 'En revisión', 'Atendido'],
  desc: ['Tu reporte llegó a la plataforma.', 'El personal revisa la información del problema.', 'Se registró la atención del reporte.'],
  ev: ['Reporte recibido', 'Reporte en revisión', 'Reporte atendido'],
  hoy: ['Tu reporte fue recibido y está en espera de revisión.', 'La información de tu reporte está siendo revisada.', 'Tu reporte fue atendido. El proceso de seguimiento terminó.'],
  ic: [
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/></svg>',
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.700 6.300a4 4 0 00-5 5L3.500 17.500a2 2 0 003 3l6.200-6.200a4 4 0 005-5l-2.500 2.500-2-.5-.5-2z"/></svg>'],
  ck: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ckp" d="M5 12.500l4.500 4.500L19 7.500"/></svg>',
  off: 0, t: null, tick: null, fails: 0, delay: 15000, busy: false
};
const sgFecha = (t) => t ? new Date(t).toLocaleString('es-DO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
function sgDur(ms) {
  const m = Math.max(0, Math.floor(ms / 60000)); if (m < 1) return 'menos de 1 minuto';
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60, u = (n, a, b) => n + ' ' + (n == 1 ? a : b);
  if (d) return u(d, 'día', 'días') + (h ? ' y ' + u(h, 'hora', 'horas') : ''); if (h) return u(h, 'hora', 'horas') + (mi ? ' y ' + u(mi, 'minuto', 'minutos') : ''); return u(mi, 'minuto', 'minutos');
}
/* Fecha real de cada etapa: último registro de ese estado, solo si el estado actual ya la alcanzó. */
function sgFechas(r) { const f = [null, null, null]; (r.historial || []).forEach((h) => { f[h.est] = h.fecha; }); return f.map((x, i) => (i <= r.est ? x : null)); }
const sgNow = () => Date.now() + (SG.off || 0);

function sgBody(r) {
  const F = sgFechas(r), last = r.actualizado || r.creado, sig = r.est < 2 ? SG.nombres[r.est + 1] : null;
  const steps = SG.nombres.map((n, i) => {
    const st = i < r.est || (i == r.est && r.est == 2) ? 'done' : i == r.est ? 'cur' : 'pend';
    return `<li class="sg-st ${st}" ${i == r.est ? 'aria-current="step"' : ''}><span class="sg-dot"><span class="sg-i">${SG.ic[i]}</span><span class="sg-c">${SG.ck}</span></span><div class="sg-tx"><b>${n}</b><small>${SG.desc[i]}</small><time class="sg-d">${F[i] ? sgFecha(F[i]) : st == 'pend' ? 'Pendiente' : 'Fecha no registrada'}</time><span class="vh">${st == 'done' ? 'Completado' : st == 'cur' ? 'Etapa actual' : 'Pendiente'}</span></div></li>`;
  }).join('');
  const hist = (r.historial || []).map((h) => `<li class="sg-ev"><span class="sg-pt"></span><div><b>${SG.ev[h.est]}</b><time>${sgFecha(h.fecha)}</time></div></li>`).join('');
  const fin = r.est == 2 ? (F[2] ? 'Atendido en ' + sgDur(F[2] - r.creado) : 'Tiempo desde el registro: ' + sgDur(sgNow() - r.creado)) : 'Tiempo transcurrido: ' + sgDur(sgNow() - r.creado);
  return { steps, hist, F, last, sig, fin };
}

function vSeg() {
  const r = mem.rep; if (!r) return `<section class="card" style="max-width:520px;margin:20px auto;text-align:center"><h1 style="font-size:24px">Consulta un reporte</h1><p class="mu">Escribe el código de tu reporte para ver su seguimiento.</p><div class="row" style="justify-content:center"><button class="btn cta" onclick="go('consultar')">Consultar un reporte</button></div></section>`;
  const b = sgBody(r), ej = !!r.ejemplo;
  return `<section class="sg" id="sg" data-est="${r.est}" data-ej="${ej ? 1 : 0}"><header class="sg-h"><div><span class="tag">Seguimiento de reporte</span><h1>${esc(r.code)}</h1><p class="mu" id="sg-sub">${ej ? 'Reporte de ejemplo · No corresponde a un caso real.' : 'Información registrada por la plataforma.'}</p></div><span class="tag sg-badge ${r.est == 2 ? 'ok' : ''}" id="sg-bd">${SG.nombres[r.est]}</span></header>
${ej ? '<div class="banner" role="note"><b>Reporte de demostración.</b> Sirve para mostrar cómo luce el seguimiento. Nadie está trabajando en él.</div>' : ''}
<div class="card sg-main"><ol class="sg-bar" id="sg-bar" style="--p:${r.est / 2}" aria-label="Etapas del reporte"><span class="sg-line" aria-hidden="true"><span class="sg-fill" id="sg-fill"></span></span>${b.steps}</ol>
<p class="hint sg-note">Las etapas se marcan solo cuando la plataforma registra el cambio de estado. No es un porcentaje de reparación.</p></div>
<div class="sg-g"><article class="card sg-now" id="sg-now"><div class="sg-nh"><span class="sg-ni">${SG.ic[r.est]}</span><div><small>Estado actual</small><h2>${SG.nombres[r.est]}</h2></div></div><p>${SG.hoy[r.est]}</p><dl><div><dt>Última actualización</dt><dd id="sg-last">${sgFecha(b.last)}</dd></div><div><dt>Siguiente etapa del flujo</dt><dd id="sg-sig">${b.sig || 'Proceso completado'}</dd></div></dl></article>
<article class="card sg-time"><h2>Tiempos</h2><dl><div><dt>Registrado el</dt><dd>${sgFecha(r.creado)}</dd></div><div><dt id="sg-elt">${r.est == 2 && b.F[2] ? 'Tiempo de atención' : 'Tiempo transcurrido'}</dt><dd id="sg-el">${b.fin.replace(/^[^:]*: /, '').replace(/^Atendido en /, '')}</dd></div><div><dt>Tiempo estimado de atención</dt><dd class="mu">Aún no está disponible</dd></div></dl></article></div>
<article class="card sg-hist"><h2>Historial de actualizaciones</h2><ol class="sg-evs" id="sg-ev">${b.hist}</ol></article>
<div id="sg-net" class="msg er" role="alert" hidden><b>Sin conexión con el servidor.</b> No pudimos actualizar el estado. <button type="button" class="btn s sm" onclick="segRefresh(true)">Reintentar</button></div>
<div class="card info"><h3>Información del problema</h3><dl class="sg-inf"><div><dt>Tipo</dt><dd>${esc(r.tipo)}</dd></div><div><dt>Municipio</dt><dd>${esc(r.mun)}</dd></div><div><dt>Sector</dt><dd>${esc(r.sec)}</dd></div><div><dt>Desde cuándo</dt><dd>${esc(r.desde || '—')}</dd></div><div class="w2"><dt>Descripción</dt><dd>${esc(r.desc)}</dd></div></dl></div>
<div class="row sg-act"><button class="btn cta" id="sg-btn" onclick="segRefresh(true)">Actualizar estado</button><button class="btn" onclick="go('consultar')">Consultar otro reporte</button><button class="btn s" onclick="go('inicio')">Volver al inicio</button><button class="btn s" onclick="go('consejos')">Ver consejos</button></div>
<p class="hint" id="sg-live">${ej || r.est == 2 ? 'La actualización automática no está activa para este reporte.' : 'Se actualiza solo mientras esta página está abierta.'} · Proyecto académico independiente, no es un portal oficial del Gobierno.</p></section>`;
}

/* Aplica un nuevo estado sin volver a dibujar la página: así las transiciones CSS se ven. */
function segApply(r) {
  const root = document.getElementById('sg'); if (!root) return;
  const b = sgBody(r), prev = +root.dataset.est, cambio = prev !== r.est;
  root.dataset.est = r.est;
  const bar = document.getElementById('sg-bar'); bar.style.setProperty('--p', r.est / 2);
  const tmp = document.createElement('div'); tmp.innerHTML = b.steps;
  bar.querySelectorAll('.sg-st').forEach((li, i) => { const n = tmp.children[i]; li.className = n.className; li.querySelector('.sg-d').textContent = n.querySelector('.sg-d').textContent; li.querySelector('.vh').textContent = n.querySelector('.vh').textContent; if (n.hasAttribute('aria-current')) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  const bd = document.getElementById('sg-bd'); bd.textContent = SG.nombres[r.est]; bd.classList.toggle('ok', r.est == 2);
  const now = document.getElementById('sg-now');
  if (cambio) { const t = document.createElement('div'); t.innerHTML = `<div class="sg-nh"><span class="sg-ni">${SG.ic[r.est]}</span><div><small>Estado actual</small><h2>${SG.nombres[r.est]}</h2></div></div><p>${SG.hoy[r.est]}</p>`; const nh = t.children[0], np = t.children[1]; now.querySelector('.sg-nh').replaceWith(nh); now.querySelector(':scope > p').replaceWith(np); now.classList.remove('flash'); void now.offsetWidth; now.classList.add('flash'); }
  document.getElementById('sg-last').textContent = sgFecha(b.last); document.getElementById('sg-sig').textContent = b.sig || 'Proceso completado';
  const ev = document.getElementById('sg-ev'), n0 = ev.children.length; ev.innerHTML = b.hist; [...ev.children].slice(n0).forEach((x) => x.classList.add('new'));
  document.getElementById('sg-elt').textContent = r.est == 2 && b.F[2] ? 'Tiempo de atención' : 'Tiempo transcurrido'; document.getElementById('sg-el').textContent = b.fin.replace(/^[^:]*: /, '').replace(/^Atendido en /, '');
  if (r.est == 2) document.getElementById('sg-live').textContent = 'La actualización automática ya no está activa porque el reporte fue atendido. · Proyecto académico independiente, no es un portal oficial del Gobierno.';
  if (cambio && window.uiToast) uiToast('El estado de tu reporte cambió a «' + SG.nombres[r.est] + '»', 'ok');
}
function segTime() { const r = mem.rep, e = document.getElementById('sg-el'); if (!r || !e || (r.est == 2 && sgFechas(r)[2])) return; e.textContent = sgDur(sgNow() - r.creado); }

async function segRefresh(manual) {
  const r0 = mem.rep; if (!r0 || SG.busy) return; SG.busy = true;
  const btn = document.getElementById('sg-btn'); if (manual && btn) { btn.classList.add('is-loading'); btn.disabled = true; }
  const res = await api('GET', '/reportes/publico/' + encodeURIComponent(r0.code));
  SG.busy = false; if (btn) { btn.classList.remove('is-loading'); btn.disabled = false; }
  const net = document.getElementById('sg-net'); if (v != 'seguimiento') return;
  if (!res.ok) { SG.fails++; if (net) net.hidden = false; SG.delay = Math.min(SG.delay * 2, 60000); segSchedule(); return; }
  SG.fails = 0; SG.delay = 15000; if (net) net.hidden = true;
  SG.off = res.item.ahora - Date.now(); mem.rep = res.item; segApply(res.item); segSchedule();
  if (manual && window.uiToast) uiToast('Estado actualizado', 'ok');
}
function segSchedule() {
  clearTimeout(SG.t); const r = mem.rep;
  if (v != 'seguimiento' || !r || r.ejemplo || r.est == 2 || SG.fails >= 5) return; /* se detiene: reporte finalizado, de ejemplo, otra página o sin conexión repetida */
  SG.t = setTimeout(() => { if (document.hidden) { segSchedule(); return; } segRefresh(false); }, SG.delay);
}
function segStart() {
  clearTimeout(SG.t); clearInterval(SG.tick); if (v != 'seguimiento' || !mem.rep) return;
  SG.off = mem.rep.ahora ? mem.rep.ahora - Date.now() : 0; SG.fails = 0; SG.delay = 15000; segSchedule(); SG.tick = setInterval(() => { if (v != 'seguimiento') clearInterval(SG.tick); else segTime(); }, 30000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && v == 'seguimiento' && mem.rep && !mem.rep.ejemplo && mem.rep.est < 2) segRefresh(false); });
