// Verificación posterior a un despliegue (Épica 5 · HU-5.6). Uso: node scripts/verificar-despliegue.js https://mi-app.onrender.com
// Hace peticiones HTTP reales y termina con código 1 si falla alguna comprobación obligatoria. No envía ni imprime credenciales.
const base = (process.argv[2] || process.env.URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const COMPROBACIONES = [
  { nombre: 'Disponibilidad (/health)', ruta: '/health', obligatoria: true, valida: (j) => j && j.estado === 'ok' },
  { nombre: 'Base de datos lista (/ready)', ruta: '/ready', obligatoria: true, valida: (j) => j && j.estado === 'listo' && j.base_de_datos === 'ok' },
  { nombre: 'Portal público (/)', ruta: '/', obligatoria: true, texto: /Agua Clara/ },
  { nombre: 'API protegida exige sesión', ruta: '/api/cloud/apps', obligatoria: true, estado: 401 },
  { nombre: 'Documentación de la API', ruta: '/api-docs/', obligatoria: false },
];
(async () => {
  let fallos = 0; console.log(`Verificando ${base}`);
  for (const c of COMPROBACIONES) {
    const t = Date.now(); let ok = false, det = '';
    try {
      const r = await fetch(base + c.ruta, { signal: AbortSignal.timeout(8000) }), cuerpo = await r.text(); let j = null; try { j = JSON.parse(cuerpo); } catch (e) { /* no es JSON */ }
      ok = c.estado ? r.status === c.estado : r.status >= 200 && r.status < 400; if (ok && c.valida) ok = !!c.valida(j); if (ok && c.texto) ok = c.texto.test(cuerpo); det = `HTTP ${r.status}`;
    } catch (e) { det = 'sin respuesta: ' + (e.cause && e.cause.code || e.name); }
    console.log(`${ok ? 'OK   ' : c.obligatoria ? 'FALLA' : 'AVISO'}  ${c.nombre}  (${det}, ${Date.now() - t} ms)`); if (!ok && c.obligatoria) fallos++;
  }
  console.log(fallos ? `\nRESULTADO: FALLIDO (${fallos} comprobación(es) obligatoria(s))` : '\nRESULTADO: CORRECTO'); process.exit(fallos ? 1 : 0);
})();
