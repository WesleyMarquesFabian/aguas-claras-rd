/* Agua Clara RD · Página de Inicio (hero, consulta rápida, cómo funciona, problemas frecuentes).
   Solo presentación: la consulta usa la misma API pública y la navegación existente. */
const HI = (p, c) => `<svg class="${c || ''}" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const HIC = {
  rep: HI('<path d="M12 3s6 6.500 6 11a6 6 0 01-12 0c0-4.500 6-11 6-11z"/><path d="M12 10v5M9.500 12.500h5"/>', 'hi'),
  sea: HI('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', 'hi'),
  trk: HI('<circle cx="6" cy="12" r="2.200"/><circle cx="18" cy="12" r="2.200"/><path d="M8.200 12h7.600"/>', 'hi')
};
const HST = [
  ['1', 'Describe el problema', 'Indica tu municipio, el sector y qué tipo de avería observas.', '<path class="pen" d="M4 20l1-4L16.500 4.500a2.100 2.100 0 013 3L8 19z"/><path d="M14 7l3 3"/>'],
  ['2', 'Guarda tu código', 'Al terminar recibirás un código para consultar tu reporte cuando quieras.', '<rect class="tk" x="3" y="6" width="18" height="12" rx="2"/><path d="M8 10v4M12 10v4M16 10v4"/>'],
  ['3', 'Consulta el estado', 'Revisa en qué etapa está tu reporte y cuál es el siguiente paso.', '<g class="mg"><circle cx="11" cy="11" r="6"/><path d="M16 16l4.500 4.500"/></g>']
];
const HTP = [
  ['Falta de agua', 'Tu sector no recibe agua o llega con muy poca presión.', '<path d="M12 3s6 6.500 6 11a6 6 0 01-12 0c0-4.500 6-11 6-11z"/><path class="sl" d="M4 4l16 16"/>'],
  ['Fuga en vía pública', 'Agua saliendo de una tubería o registro en la calle.', '<rect x="2" y="4" width="20" height="5" rx="1.500"/><path class="dr1" d="M8 13s-1.500 2-1.500 3.200a1.500 1.500 0 003 0C9.500 15 8 13 8 13z"/><path class="dr2" d="M16 13s-1.500 2-1.500 3.200a1.500 1.500 0 003 0C17.500 15 16 13 16 13z"/>'],
  ['Tubería dañada', 'Tubería rota, expuesta o con daños visibles.', '<path class="hl1" d="M2 8h7l2 4-2 4H2"/><path class="hl2" d="M22 8h-7l-2 4 2 4h7"/>']
];
const HILL = `<svg class="hv" viewBox="0 0 480 450" aria-hidden="true" focusable="false">
<defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--turq)" stop-opacity=".22"/><stop offset="1" stop-color="var(--bt)" stop-opacity=".08"/></linearGradient></defs>
<path class="dp" d="M240 14C240 14 84 190 84 276a156 156 0 00312 0C396 190 240 14 240 14z" fill="url(#hg)" stroke="var(--turq)" stroke-width="2.500" stroke-opacity=".55"/>
<g class="net" fill="none" stroke="var(--turq)" stroke-width="2.500" stroke-linecap="round" stroke-opacity=".7">
<path d="M240 300V210M240 300H150V250M240 300H330V250M240 210H190M240 210H290M150 250H120M330 250H360"/>
<path class="fl" d="M240 300V210M240 300H150V250M240 300H330V250M240 210H190M240 210H290" stroke="var(--bt)" stroke-opacity=".9" stroke-dasharray="3 14"/></g>
<g fill="var(--c)" stroke="var(--bt)" stroke-width="2.200" stroke-linejoin="round" stroke-opacity=".8">
<path d="M170 210l20-16 20 16v18h-40z"/><path d="M270 210l20-16 20 16v18h-40z"/><path d="M96 250l20-16 20 16v18H96z"/><path d="M344 250l20-16 20 16v18h-40z"/>
<circle cx="240" cy="300" r="13" fill="var(--turq)" stroke="none"/></g>
<path d="M233 300l5 5 9-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="240" cy="438" rx="120" ry="5" fill="var(--turq)" opacity=".12"/></svg>`;
const HWAVE = `<div class="hw" aria-hidden="true"><svg class="w1" viewBox="0 0 2400 90" preserveAspectRatio="none"><path d="M0 40Q150 8 300 40T600 40T900 40T1200 40T1500 40T1800 40T2100 40T2400 40V90H0Z"/></svg><svg class="w2" viewBox="0 0 2400 90" preserveAspectRatio="none"><path d="M0 52Q200 20 400 52T800 52T1200 52T1600 52T2000 52T2400 52V90H0Z"/></svg></div>`;

function vInicio() {
  return `<section class="hero-band" aria-labelledby="h-ini"><div class="hbg" aria-hidden="true"><span class="hd d1"></span><span class="hd d2"></span><span class="hd d3"></span></div>
<div class="w hero"><div class="hl-col"><span class="tag hr1">Servicio de agua potable · Santo Domingo</span><h1 id="h-ini" class="hr1">Reporta una <span class="hl">avería</span> y sigue su atención</h1>
<p class="lead hr2">Cuéntanos qué ocurre en tu sector y guarda tu código para consultar el estado de tu reporte. Para reportar inicia sesión con tu cuenta ciudadana; consultar un reporte no requiere cuenta.</p>
<div class="row hr3"><button class="btn cta hb" onclick="go('reportar')">${HIC.rep}<span>Reportar una avería</span></button><button class="btn s hb" onclick="go('consultar')">${HIC.sea}<span>Consultar un reporte</span></button></div></div>
<div class="hq hr4">${HILL}<form class="card quick" onsubmit="event.preventDefault();qbuscar()" novalidate aria-labelledby="q-t"><div class="qh"><span class="qi">${HIC.trk}</span><div><h2 id="q-t">Consulta rápida</h2><p class="mu sm">Escribe el código que recibiste al reportar.</p></div></div>
<label for="qc">Código del reporte</label><div class="qf"><span class="qs">${HIC.sea}</span><input id="qc" placeholder="Ejemplo: DEMO-001" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="qe" oninput="qclr()"></div>
<div id="qe" class="em" role="alert" hidden></div>
<button type="submit" id="qb" class="btn cta qb"><span>Consultar</span></button>
<div class="qill" aria-hidden="true"><i></i><i></i><i></i><span>Ilustración del seguimiento: Recibido · En revisión · Atendido</span></div></form></div></div>${HWAVE}</section>
<div class="w"><h2 style="margin-top:0">Cómo funciona</h2><ol class="hsteps">${HST.map((x) => `<li class="card hs-card"><span class="hs-n" aria-hidden="true">${x[0]}</span><span class="hs-i" aria-hidden="true">${HI(x[3])}</span><div><h3>${x[1]}</h3><p class="mu">${x[2]}</p></div></li>`).join('')}</ol>
<h2>¿Qué problema quieres reportar?</h2><div class="g3 pcs" style="margin-top:14px">${HTP.map((x) => `<button class="card pc" onclick="repTipo('${x[0]}')"><span class="pc-i" aria-hidden="true">${HI(x[2])}</span><span class="pc-t"><h3>${x[0]}</h3><p class="mu">${x[1]}</p></span><span class="pc-a" aria-hidden="true">Reportar ${HI('<path d="M5 12h14M13 6l6 6-6 6"/>')}</span></button>`).join('')}</div>
<div class="card cta-card" style="margin-top:32px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div><h3>¿Eres parte del equipo?</h3><p>Administradores, agentes, supervisores y personal logístico entran por el Acceso del Personal. Cada rol ve solo lo que le corresponde.</p></div><button class="btn s" onclick="go('personal')">Acceso del Personal</button></div></div>`;
}
function qclr() { const e = document.getElementById('qe'); if (e && !e.hidden) { e.hidden = true; const i = document.getElementById('qc'); i.removeAttribute('aria-invalid'); i.closest('.qf').classList.remove('err'); } }
function qerr(t) { const e = document.getElementById('qe'), i = document.getElementById('qc'); e.textContent = t; e.hidden = false; i.setAttribute('aria-invalid', 'true'); i.closest('.qf').classList.add('err'); i.focus(); }
async function qbuscar() {
  const i = document.getElementById('qc'), c = i.value.trim().toUpperCase();
  if (!c) return qerr('Escribe el código de tu reporte (por ejemplo, DEMO-001).');
  if (qbuscar.busy) return; qbuscar.busy = true; btnBusy('qb', true);
  const r = await api('GET', '/reportes/publico/' + encodeURIComponent(c));
  qbuscar.busy = false;
  if (r.ok) { v = 'seguimiento'; mem = { rep: r.item }; R(); scrollTo(0, 0); return; }
  btnBusy('qb', false);
  qerr(r.s == 404 ? 'No encontramos ese código. Revisa que esté escrito igual que en tu confirmación.' : (r.error || 'No pudimos consultar el reporte. Intenta de nuevo.'));
}
