// Épica 5 – Gestión de implementación en cloud: esquema, permisos por rol y datos de ejemplo (marcados ejemplo=1).
// Importante: el sistema CONTROLA y REGISTRA el ciclo de publicación (inventario, aprobaciones, verificaciones, historial,
// secretos cifrados, alertas). No ejecuta la publicación en el proveedor: esa la hace el CI/CD o el proveedor (ver docs/epica-5).
const ROLES_E5 = ['Administrador Cloud', 'Responsable de Despliegue', 'Operador Cloud'];
const MODULOS_E5 = ['cloud_apps', 'cloud_prov', 'cloud_cfg', 'cloud_pipe', 'cloud_desp', 'cloud_aprob', 'cloud_mon', 'cloud_costos'];
const MODN_E5 = { cloud_apps: 'Aplicaciones y ambientes', cloud_prov: 'Proveedores cloud', cloud_cfg: 'Variables y secretos', cloud_pipe: 'Pipelines CI/CD',
  cloud_desp: 'Despliegues y rollback', cloud_aprob: 'Aprobación de despliegues', cloud_mon: 'Monitoreo y alertas', cloud_costos: 'Costos cloud' };
const AMBIENTES = ['Desarrollo', 'Pruebas', 'Producción'];

const A = [1, 1, 1, 1], R_ = [0, 1, 0, 0], CRU = [1, 1, 1, 0];
const PERMISOS_E5 = {
  'Super Administrador': Object.fromEntries(MODULOS_E5.map((m) => [m, A])),
  'Administrador': Object.fromEntries(MODULOS_E5.map((m) => [m, CRU])),
  'Administrador Cloud': { cloud_apps: A, cloud_prov: A, cloud_cfg: A, cloud_pipe: CRU, cloud_desp: CRU, cloud_aprob: CRU, cloud_mon: CRU, cloud_costos: CRU },
  'Responsable de Despliegue': { cloud_apps: CRU, cloud_prov: R_, cloud_cfg: CRU, cloud_pipe: CRU, cloud_desp: CRU, cloud_aprob: CRU, cloud_mon: CRU, cloud_costos: R_ },
  'Operador Cloud': { cloud_apps: R_, cloud_prov: R_, cloud_cfg: R_, cloud_pipe: [1, 1, 0, 0], cloud_desp: [1, 1, 0, 0], cloud_mon: CRU, cloud_costos: R_ },
  'Gerente': { cloud_apps: R_, cloud_prov: R_, cloud_desp: R_, cloud_mon: R_, cloud_costos: [1, 1, 1, 0], cloud_pipe: R_ },
  'Auditor': Object.fromEntries(MODULOS_E5.map((m) => [m, R_])),
  'Ingeniero': { cloud_apps: R_, cloud_pipe: [1, 1, 0, 0], cloud_desp: [1, 1, 0, 0], cloud_mon: R_ },
  'Supervisor': { cloud_apps: R_, cloud_mon: R_ },
};

const SCHEMA_E5 = `
CREATE TABLE IF NOT EXISTS cl_proveedores(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, proveedor TEXT NOT NULL, servicio TEXT NOT NULL, region TEXT NOT NULL,
  ambiente TEXT NOT NULL CHECK(ambiente IN ('Desarrollo','Pruebas','Producción')), responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  credencial_ref TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'Borrador' CHECK(estado IN ('Borrador','Habilitado','Deshabilitado')),
  notas TEXT NOT NULL DEFAULT '', ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL,
  UNIQUE(proveedor, servicio, region, ambiente));
CREATE TABLE IF NOT EXISTS cl_apps(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL COLLATE NOCASE UNIQUE, repositorio TEXT NOT NULL, tecnologia TEXT NOT NULL,
  responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, estado TEXT NOT NULL DEFAULT 'Activa' CHECK(estado IN ('Activa','En mantenimiento','Retirada')),
  descripcion TEXT NOT NULL DEFAULT '', ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cl_ambientes(
  id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL REFERENCES cl_apps(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK(tipo IN ('Desarrollo','Pruebas','Producción')), proveedor_id INTEGER REFERENCES cl_proveedores(id) ON DELETE SET NULL,
  url TEXT NOT NULL DEFAULT '', ruta_salud TEXT NOT NULL DEFAULT '/health', estado TEXT NOT NULL DEFAULT 'Sin publicar'
    CHECK(estado IN ('Sin publicar','Operativo','Degradado','Caído','Retirado')),
  version_actual TEXT NOT NULL DEFAULT '', ultima_publicacion INTEGER, requiere_aprobacion INTEGER NOT NULL DEFAULT 0, aprobaciones_min INTEGER NOT NULL DEFAULT 1,
  aprobadores TEXT NOT NULL DEFAULT '', ejecutores TEXT NOT NULL DEFAULT '', requiere_pipeline INTEGER NOT NULL DEFAULT 0,
  umbral_latencia_ms INTEGER NOT NULL DEFAULT 2000, umbral_fallos INTEGER NOT NULL DEFAULT 1, presupuesto_mensual REAL, moneda TEXT NOT NULL DEFAULT 'USD',
  ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL, UNIQUE(app_id, tipo));
CREATE TABLE IF NOT EXISTS cl_config(
  id INTEGER PRIMARY KEY, ambiente_id INTEGER NOT NULL REFERENCES cl_ambientes(id) ON DELETE CASCADE, clave TEXT NOT NULL,
  secreto INTEGER NOT NULL DEFAULT 0, valor TEXT, valor_cifrado TEXT, huella TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1,
  rotado INTEGER, ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL, UNIQUE(ambiente_id, clave),
  CHECK((secreto=1 AND valor IS NULL AND valor_cifrado IS NOT NULL) OR (secreto=0 AND valor IS NOT NULL)));
CREATE TABLE IF NOT EXISTS cl_pipelines(
  id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL REFERENCES cl_apps(id) ON DELETE CASCADE, nombre TEXT NOT NULL,
  etapas TEXT NOT NULL, ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL, UNIQUE(app_id, nombre));
CREATE TABLE IF NOT EXISTS cl_ejecuciones(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, pipeline_id INTEGER NOT NULL REFERENCES cl_pipelines(id) ON DELETE CASCADE,
  app_id INTEGER NOT NULL REFERENCES cl_apps(id) ON DELETE CASCADE, version TEXT NOT NULL, commit_id TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL CHECK(estado IN ('Exitosa','Fallida')), etapas TEXT NOT NULL, duracion_ms INTEGER NOT NULL DEFAULT 0, log TEXT NOT NULL DEFAULT '',
  origen TEXT NOT NULL DEFAULT 'Manual', ejecutor TEXT NOT NULL DEFAULT '', ejemplo INTEGER NOT NULL DEFAULT 0, fecha INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cl_despliegues(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, app_id INTEGER NOT NULL REFERENCES cl_apps(id) ON DELETE CASCADE,
  ambiente_id INTEGER NOT NULL REFERENCES cl_ambientes(id) ON DELETE CASCADE, tipo TEXT NOT NULL DEFAULT 'Despliegue' CHECK(tipo IN ('Despliegue','Rollback')),
  version TEXT NOT NULL, commit_id TEXT NOT NULL DEFAULT '', ejecucion_id INTEGER REFERENCES cl_ejecuciones(id) ON DELETE SET NULL,
  estado TEXT NOT NULL DEFAULT 'Solicitado' CHECK(estado IN ('Solicitado','Aprobado','Rechazado','Cancelado','Publicado','Verificado','Fallido','Revertido')),
  solicitante_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, ejecutor_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  origen_id INTEGER REFERENCES cl_despliegues(id) ON DELETE SET NULL, motivo TEXT NOT NULL DEFAULT '', resultado TEXT NOT NULL DEFAULT '',
  solicitado INTEGER NOT NULL, publicado INTEGER, ejemplo INTEGER NOT NULL DEFAULT 0, actualizado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cl_aprobaciones(
  id INTEGER PRIMARY KEY, despliegue_id INTEGER NOT NULL REFERENCES cl_despliegues(id) ON DELETE CASCADE,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, usuario TEXT NOT NULL, decision TEXT NOT NULL CHECK(decision IN ('Aprobado','Rechazado')),
  comentario TEXT NOT NULL DEFAULT '', fecha INTEGER NOT NULL, UNIQUE(despliegue_id, usuario_id));
CREATE TABLE IF NOT EXISTS cl_verificaciones(
  id INTEGER PRIMARY KEY, despliegue_id INTEGER REFERENCES cl_despliegues(id) ON DELETE CASCADE, ambiente_id INTEGER NOT NULL REFERENCES cl_ambientes(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL, url TEXT NOT NULL, obligatoria INTEGER NOT NULL DEFAULT 1, resultado TEXT NOT NULL CHECK(resultado IN ('Correcta','Fallida')),
  http INTEGER, ms INTEGER, detalle TEXT NOT NULL DEFAULT '', fecha INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cl_alertas(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, ambiente_id INTEGER NOT NULL REFERENCES cl_ambientes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, severidad TEXT NOT NULL DEFAULT 'Media' CHECK(severidad IN ('Baja','Media','Alta','Crítica')), mensaje TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'Abierta' CHECK(estado IN ('Abierta','Reconocida','Resuelta')), responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ejemplo INTEGER NOT NULL DEFAULT 0, fecha INTEGER NOT NULL, actualizado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cl_costos(
  id INTEGER PRIMARY KEY, ambiente_id INTEGER NOT NULL REFERENCES cl_ambientes(id) ON DELETE CASCADE, servicio TEXT NOT NULL, periodo TEXT NOT NULL,
  monto REAL NOT NULL CHECK(monto>=0), moneda TEXT NOT NULL DEFAULT 'USD', consumo TEXT NOT NULL DEFAULT '', fuente TEXT NOT NULL,
  ejemplo INTEGER NOT NULL DEFAULT 0, registrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, fecha INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cl_errores(
  id INTEGER PRIMARY KEY, fecha INTEGER NOT NULL, metodo TEXT NOT NULL, ruta TEXT NOT NULL, codigo INTEGER NOT NULL, mensaje TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_cl_desp_amb ON cl_despliegues(ambiente_id, solicitado);
CREATE INDEX IF NOT EXISTS ix_cl_ver_amb ON cl_verificaciones(ambiente_id, fecha);
CREATE INDEX IF NOT EXISTS ix_cl_cfg_amb ON cl_config(ambiente_id);
`;

const ETAPAS_BASE = [
  { nombre: 'Instalar dependencias', obligatoria: 1, tipo: 'compilacion' },
  { nombre: 'Análisis de sintaxis', obligatoria: 1, tipo: 'analisis' },
  { nombre: 'Pruebas automáticas (npm test)', obligatoria: 1, tipo: 'pruebas' },
  { nombre: 'Auditoría de dependencias', obligatoria: 0, tipo: 'analisis' },
  { nombre: 'Publicación', obligatoria: 1, tipo: 'despliegue' },
];

function sembrarE5Demo(db, cifrar, huella) {
  const t = Date.now(), dia = 86400e3, admin = db.prepare("SELECT id FROM usuarios ORDER BY id LIMIT 1").get();
  const resp = admin ? admin.id : null;
  const prov = db.prepare('INSERT INTO cl_proveedores(codigo,proveedor,servicio,region,ambiente,responsable_id,credencial_ref,estado,notas,ejemplo,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,1,?,?)');
  prov.run('PRV-0001', 'Render', 'Web Service (Node)', 'Oregón (us-west)', 'Producción', resp, 'RENDER_API_KEY (variable del proveedor; no se guarda aquí)', 'Habilitado', 'Ejemplo: proveedor candidato. Confirmar con el equipo antes de usarlo.', t, t);
  prov.run('PRV-0002', 'Render', 'Web Service (Node)', 'Oregón (us-west)', 'Pruebas', resp, 'RENDER_API_KEY (variable del proveedor; no se guarda aquí)', 'Borrador', 'Ejemplo: aún sin habilitar.', t, t);
  db.prepare("INSERT INTO cl_apps(codigo,nombre,repositorio,tecnologia,responsable_id,descripcion,ejemplo,creado,actualizado) VALUES('APP-0001','Agua Clara RD','https://github.com/ejemplo/agua-clara-rd','Node.js 22 · Express · SQLite',?,'Aplicación de reportes de averías (ejemplo de inventario).',1,?,?)").run(resp, t, t);
  const amb = db.prepare('INSERT INTO cl_ambientes(app_id,tipo,proveedor_id,url,ruta_salud,estado,version_actual,ultima_publicacion,requiere_aprobacion,aprobaciones_min,requiere_pipeline,umbral_latencia_ms,presupuesto_mensual,ejemplo,creado,actualizado) VALUES(1,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)');
  amb.run('Desarrollo', null, 'http://localhost:3000', '/health', 'Sin publicar', '', null, 0, 1, 0, 2000, null, t, t);
  amb.run('Pruebas', 2, '', '/health', 'Sin publicar', '', null, 0, 1, 1, 2000, 10, t, t);
  amb.run('Producción', 1, '', '/health', 'Sin publicar', '', null, 1, 1, 1, 1500, 25, t, t);
  const cfg = db.prepare('INSERT INTO cl_config(ambiente_id,clave,secreto,valor,valor_cifrado,huella,ejemplo,creado,actualizado) VALUES(?,?,?,?,?,?,1,?,?)');
  [1, 2, 3].forEach((a) => { cfg.run(a, 'NODE_ENV', 0, a === 3 ? 'production' : 'development', null, '', t, t); cfg.run(a, 'PORT', 0, '3000', null, '', t, t); });
  const sec = 'valor-de-ejemplo-no-real'; cfg.run(3, 'LICENCIAS_CLAVE', 1, null, cifrar(sec), huella(sec), t, t);
  db.prepare('INSERT INTO cl_pipelines(app_id,nombre,etapas,ejemplo,creado,actualizado) VALUES(1,?,?,1,?,?)').run('CI/CD principal', JSON.stringify(ETAPAS_BASE), t, t);
  void dia;
}

module.exports = { ROLES_E5, MODULOS_E5, MODN_E5, PERMISOS_E5, SCHEMA_E5, AMBIENTES, ETAPAS_BASE, sembrarE5Demo };
