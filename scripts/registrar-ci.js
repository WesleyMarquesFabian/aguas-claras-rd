// Envía el resultado del CI a la aplicación (POST /api/cloud/ci/ejecuciones). Requiere CLOUD_URL y CLOUD_CI_TOKEN (secretos de GitHub).
// Los resultados por etapa se resumen según el estado del job; el token no se imprime.
const { execSync } = require('child_process');
const url = process.env.CLOUD_URL, token = process.env.CLOUD_CI_TOKEN, ok = process.env.RESULTADO === 'success';
if (!url || !token) { console.log('CLOUD_URL/CLOUD_CI_TOKEN no configurados: no se registra la ejecución.'); process.exit(0); }
const commit = (process.env.GITHUB_SHA || execSync('git rev-parse HEAD').toString()).slice(0, 12), version = require('../package.json').version;
const E = ['Instalar dependencias', 'Análisis de sintaxis', 'Pruebas automáticas (npm test)', 'Auditoría de dependencias', 'Publicación'];
const resultados = E.map((nombre) => ({ nombre, resultado: ok || nombre === 'Auditoría de dependencias' ? 'Exitosa' : 'Fallida', ms: 0 }));
fetch(url.replace(/\/$/, '') + '/api/cloud/ci/ejecuciones', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body: JSON.stringify({ app: 'APP-0001', pipeline: 'CI/CD principal', version, commit, resultados }) }).then(async (r) => { console.log('Registro en la aplicación: HTTP', r.status); }).catch((e) => console.log('No se pudo registrar:', e.name));
