// Cifrado de claves de activación (AES-256-GCM). La clave de cifrado viene de LICENCIAS_CLAVE o de un archivo local junto a la base de datos.
const crypto = require('crypto'), fs = require('fs');

function llave(db) {
  if (process.env.LICENCIAS_CLAVE) return crypto.createHash('sha256').update(process.env.LICENCIAS_CLAVE).digest();
  const ruta = (db.name || 'aguas-claras.db') + '.key';
  try { return Buffer.from(fs.readFileSync(ruta, 'utf8').trim(), 'hex'); } catch (e) { /* se crea abajo */ }
  const k = crypto.randomBytes(32);
  try { fs.writeFileSync(ruta, k.toString('hex'), { mode: 0o600 }); } catch (e) { /* sin disco: llave solo en memoria */ }
  return k;
}

module.exports = function cripto(db) {
  const k = llave(db);
  return {
    huella(texto) { return crypto.createHmac('sha256', k).update(String(texto)).digest('hex'); }, // identificador no reversible (búsqueda sin guardar el dato en claro)
    cifrar(texto) {
      const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
      const enc = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
      return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
    },
    descifrar(paquete) {
      try {
        const [iv, tag, enc] = String(paquete).split('.').map((s) => Buffer.from(s, 'base64'));
        const d = crypto.createDecipheriv('aes-256-gcm', k, iv); d.setAuthTag(tag);
        return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
      } catch (e) { return null; }
    },
  };
};
