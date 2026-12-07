// Verificación de identidad por cédula. NO hay datos inventados ni verificación simulada:
// solo se consulta un proveedor autorizado configurado por el administrador (variables de entorno).
//   IDENTIDAD_API_URL   URL del servicio autorizado. Debe incluir {cedula} (GET) o recibir POST {"cedula": "..."}.
//   IDENTIDAD_API_KEY   Credencial entregada por el proveedor (se envía como Authorization: Bearer ...). Nunca se muestra ni se registra.
//   IDENTIDAD_API_METODO  GET (por defecto) o POST.
// El proveedor debe responder JSON { "nombres": "...", "apellidos": "..." } (se admiten también "nombre"/"apellido").
// Sin configuración, el sistema pide los nombres manualmente y marca la identidad como NO verificada.
module.exports = function identidad(opt = {}) {
  const url = opt.url || process.env.IDENTIDAD_API_URL || '', key = opt.key || process.env.IDENTIDAD_API_KEY || '', metodo = (opt.metodo || process.env.IDENTIDAD_API_METODO || 'GET').toUpperCase();
  const ok = (r) => ({ ok: true, nombres: String(r.nombres || r.nombre || '').trim().slice(0, 80), apellidos: String(r.apellidos || r.apellido || '').trim().slice(0, 80) });
  return {
    configurado: !!url || typeof opt.consultar === 'function',
    async consultar(cedula) {
      if (typeof opt.consultar === 'function') { try { const r = await opt.consultar(cedula); return r && (r.nombres || r.nombre) ? ok(r) : { ok: false, motivo: 'no_encontrada' }; } catch (e) { return { ok: false, motivo: 'no_disponible' }; } }
      if (!url) return { ok: false, motivo: 'sin_proveedor' };
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
        const h = { Accept: 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) };
        const r = metodo === 'POST'
          ? await fetch(url.replace('{cedula}', ''), { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ cedula }), signal: ctl.signal })
          : await fetch(url.replace('{cedula}', encodeURIComponent(cedula)), { headers: h, signal: ctl.signal });
        clearTimeout(t);
        if (r.status === 404) return { ok: false, motivo: 'no_encontrada' };
        if (!r.ok) return { ok: false, motivo: 'no_disponible' };
        const d = await r.json(); return d && (d.nombres || d.nombre) ? ok(d) : { ok: false, motivo: 'no_encontrada' };
      } catch (e) { return { ok: false, motivo: 'no_disponible' }; }
    },
  };
};
