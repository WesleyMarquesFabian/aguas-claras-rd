// Épica 4 – Gestión de Negocios y licenciamientos de software: esquema, permisos y datos de demostración.
const ROLES_E4 = ['Responsable de Licenciamiento'];
const MODULOS_E4 = ['lic_catalogo', 'lic_software', 'lic_adquiridas', 'lic_asignaciones', 'lic_cumplimiento', 'lic_alertas', 'lic_evidencias', 'lic_reportes', 'negocios'];
const MODN_E4 = { lic_catalogo: 'Catálogo de licencias', lic_software: 'Inventario de software', lic_adquiridas: 'Licencias adquiridas', lic_asignaciones: 'Asignación de licencias',
  lic_cumplimiento: 'Cumplimiento Open Source', lic_alertas: 'Alertas de cumplimiento', lic_evidencias: 'Evidencias de licencias', lic_reportes: 'Reportes de licenciamiento', negocios: 'Gestión de negocios' };

const A = [1, 1, 1, 1], R_ = [0, 1, 0, 0], CRU = [1, 1, 1, 0];
const PERMISOS_E4 = {
  'Super Administrador': Object.fromEntries(MODULOS_E4.map((m) => [m, A])),
  'Administrador': { lic_catalogo: CRU, lic_software: CRU, lic_adquiridas: CRU, lic_asignaciones: CRU, lic_cumplimiento: CRU, lic_alertas: CRU, lic_evidencias: CRU, lic_reportes: [1, 1, 0, 0], negocios: CRU },
  'Responsable de Licenciamiento': { lic_catalogo: CRU, lic_software: CRU, lic_adquiridas: CRU, lic_asignaciones: CRU, lic_cumplimiento: CRU, lic_alertas: CRU, lic_evidencias: CRU, lic_reportes: [1, 1, 0, 0], negocios: R_ },
  'Gerente': { lic_catalogo: R_, lic_software: R_, lic_adquiridas: R_, lic_asignaciones: R_, lic_cumplimiento: R_, lic_alertas: R_, lic_evidencias: R_, lic_reportes: [1, 1, 0, 0], negocios: [1, 1, 1, 0] },
  'Auditor': { lic_catalogo: R_, lic_software: R_, lic_adquiridas: R_, lic_asignaciones: R_, lic_cumplimiento: R_, lic_alertas: R_, lic_evidencias: R_, lic_reportes: R_, negocios: R_ },
  'Supervisor': { lic_catalogo: R_, lic_software: R_, lic_alertas: R_, negocios: R_ },
  'Ingeniero': { lic_catalogo: R_, lic_software: R_ },
};

const SCHEMA_E4 = `
CREATE TABLE IF NOT EXISTS lic_catalogo(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL COLLATE NOCASE, version TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL CHECK(tipo IN ('Open Source','Propietaria')),
  categoria TEXT NOT NULL CHECK(categoria IN ('Permisiva','Copyleft débil','Copyleft fuerte','Dominio público','Comercial','Gratuita con restricciones')),
  fuente TEXT NOT NULL, resumen_obligaciones TEXT NOT NULL, atribucion TEXT NOT NULL DEFAULT '', redistribucion TEXT NOT NULL DEFAULT '',
  modificacion TEXT NOT NULL DEFAULT '', restricciones TEXT NOT NULL DEFAULT '', fecha_verificacion TEXT NOT NULL,
  estado_revision TEXT NOT NULL DEFAULT 'Pendiente' CHECK(estado_revision IN ('Pendiente','En revisión','Revisada','Requiere atención')),
  activo INTEGER NOT NULL DEFAULT 1, ejemplo INTEGER NOT NULL DEFAULT 0, creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado INTEGER NOT NULL, actualizado INTEGER NOT NULL, UNIQUE(nombre, version));

CREATE TABLE IF NOT EXISTS proyectos(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL COLLATE NOCASE UNIQUE,
  tipo TEXT NOT NULL DEFAULT 'Proyecto' CHECK(tipo IN ('Negocio','Iniciativa','Proyecto')), descripcion TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT '', responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_inicio TEXT NOT NULL, fecha_fin_prevista TEXT NOT NULL, objetivos TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'Planificado' CHECK(estado IN ('Planificado','Activo','Pausado','Finalizado','Cancelado')),
  ejemplo INTEGER NOT NULL DEFAULT 0, creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS lic_software(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL COLLATE NOCASE, version TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL CHECK(tipo IN ('Aplicación','Librería','Componente','Framework','Herramienta')), repositorio TEXT NOT NULL DEFAULT '',
  proyecto_id INTEGER REFERENCES proyectos(id) ON DELETE SET NULL, licencia_id INTEGER REFERENCES lic_catalogo(id) ON DELETE RESTRICT,
  licencia_pendiente INTEGER NOT NULL DEFAULT 0, fecha_incorporacion TEXT NOT NULL, responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  notas TEXT NOT NULL DEFAULT '', activo INTEGER NOT NULL DEFAULT 1, ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL,
  CHECK(licencia_id IS NOT NULL OR licencia_pendiente=1));
CREATE INDEX IF NOT EXISTS idx_sw_nombre ON lic_software(nombre COLLATE NOCASE, version);

CREATE TABLE IF NOT EXISTS lic_adquiridas(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, proveedor_id INTEGER NOT NULL REFERENCES proveedores(id) ON DELETE RESTRICT,
  producto TEXT NOT NULL, edicion TEXT NOT NULL DEFAULT '',
  modalidad TEXT NOT NULL CHECK(modalidad IN ('Por usuario','Por equipo','Por dispositivo','Suscripción','Corporativa','Perpetua')),
  limitada INTEGER NOT NULL DEFAULT 1, cantidad INTEGER NOT NULL DEFAULT 1 CHECK(cantidad>=0),
  fecha_adquisicion TEXT NOT NULL, fecha_vencimiento TEXT, condiciones TEXT NOT NULL DEFAULT '',
  contrato_ref TEXT NOT NULL DEFAULT '', clave_cifrada TEXT, clave_ultimos TEXT NOT NULL DEFAULT '',
  licencia_id INTEGER REFERENCES lic_catalogo(id) ON DELETE SET NULL, software_id INTEGER REFERENCES lic_software(id) ON DELETE SET NULL,
  proyecto_id INTEGER REFERENCES proyectos(id) ON DELETE SET NULL, activo INTEGER NOT NULL DEFAULT 1, ejemplo INTEGER NOT NULL DEFAULT 0,
  creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS lic_asignaciones(
  id INTEGER PRIMARY KEY, adquirida_id INTEGER NOT NULL REFERENCES lic_adquiridas(id) ON DELETE CASCADE,
  destino_tipo TEXT NOT NULL CHECK(destino_tipo IN ('Usuario','Equipo','Aplicación','Área')), destino_ref TEXT NOT NULL, destino_nombre TEXT NOT NULL,
  cantidad INTEGER NOT NULL DEFAULT 1 CHECK(cantidad>=1), fecha_asignacion TEXT NOT NULL,
  responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, estado TEXT NOT NULL DEFAULT 'Activa' CHECK(estado IN ('Activa','Liberada')),
  fecha_liberacion TEXT, motivo_liberacion TEXT, reasignada_de INTEGER REFERENCES lic_asignaciones(id) ON DELETE SET NULL,
  nota TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS uq_lic_asg_activa ON lic_asignaciones(adquirida_id, destino_tipo, destino_ref) WHERE estado='Activa';

CREATE TABLE IF NOT EXISTS lic_obligaciones(
  id INTEGER PRIMARY KEY, software_id INTEGER NOT NULL REFERENCES lic_software(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK(tipo IN ('Atribución','Redistribución','Modificación','Aviso de licencia','Otra')), descripcion TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'Pendiente' CHECK(estado IN ('Pendiente','Cumplida','No aplica')), creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, creado INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS lic_revisiones(
  id INTEGER PRIMARY KEY, software_id INTEGER NOT NULL REFERENCES lic_software(id) ON DELETE CASCADE,
  estado TEXT NOT NULL CHECK(estado IN ('Pendiente','En revisión','Revisado','Requiere atención')),
  evaluacion TEXT NOT NULL, decision TEXT NOT NULL DEFAULT '', revisor_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  evidencia_id INTEGER, incompatibilidad INTEGER NOT NULL DEFAULT 0, nota_incompatibilidad TEXT NOT NULL DEFAULT '', fecha INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_lic_rev ON lic_revisiones(software_id, id);

CREATE TABLE IF NOT EXISTS lic_evidencias(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, titulo TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK(tipo IN ('Contrato','Aviso','Atribución','Informe','Documentación','Otro')),
  enlace TEXT, archivo_nombre TEXT, archivo_mime TEXT, archivo_datos TEXT, version TEXT NOT NULL DEFAULT '1.0',
  autor_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, fecha INTEGER NOT NULL,
  software_id INTEGER REFERENCES lic_software(id) ON DELETE SET NULL, adquirida_id INTEGER REFERENCES lic_adquiridas(id) ON DELETE SET NULL,
  proyecto_id INTEGER REFERENCES proyectos(id) ON DELETE SET NULL, clasificacion TEXT NOT NULL DEFAULT 'Interna' CHECK(clasificacion IN ('Pública','Interna','Confidencial')),
  ejemplo INTEGER NOT NULL DEFAULT 0, CHECK(enlace IS NOT NULL OR archivo_datos IS NOT NULL));

CREATE TABLE IF NOT EXISTS lic_alertas(
  id INTEGER PRIMARY KEY, tipo TEXT NOT NULL CHECK(tipo IN ('Vencimiento','Revisión pendiente','Licencia sin confirmar','Cupo agotado')),
  criticidad TEXT NOT NULL CHECK(criticidad IN ('Baja','Media','Alta','Crítica')), ref_tipo TEXT NOT NULL, ref_id INTEGER NOT NULL,
  ventana TEXT NOT NULL, mensaje TEXT NOT NULL, fecha_objetivo TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'Pendiente' CHECK(estado IN ('Pendiente','Atendida')),
  responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, seguimiento TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL, atendido INTEGER,
  clave TEXT UNIQUE NOT NULL);
CREATE INDEX IF NOT EXISTS idx_lic_alertas ON lic_alertas(estado, fecha_objetivo);

CREATE TABLE IF NOT EXISTS productos_servicios(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL COLLATE NOCASE, tipo TEXT NOT NULL CHECK(tipo IN ('Producto','Servicio')),
  clasificacion TEXT NOT NULL DEFAULT '', descripcion TEXT NOT NULL DEFAULT '', proyecto_id INTEGER REFERENCES proyectos(id) ON DELETE SET NULL,
  responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, estado TEXT NOT NULL DEFAULT 'Activo' CHECK(estado IN ('En desarrollo','Activo','Suspendido','Retirado')),
  ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS ods_catalogo(id INTEGER PRIMARY KEY CHECK(id BETWEEN 1 AND 17), nombre TEXT NOT NULL, descripcion TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS proyecto_ods(
  proyecto_id INTEGER NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE, ods_id INTEGER NOT NULL REFERENCES ods_catalogo(id), PRIMARY KEY(proyecto_id, ods_id));

CREATE TABLE IF NOT EXISTS indicadores_ods(
  id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL, descripcion TEXT NOT NULL DEFAULT '',
  ods_id INTEGER NOT NULL REFERENCES ods_catalogo(id), proyecto_id INTEGER NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  dimension TEXT NOT NULL CHECK(dimension IN ('Económico','Social','Ambiental')), unidad TEXT NOT NULL, valor_inicial REAL NOT NULL DEFAULT 0, meta REAL NOT NULL,
  fuente TEXT NOT NULL DEFAULT '', origen TEXT NOT NULL DEFAULT 'manual' CHECK(origen IN ('manual','sistema')), formula TEXT,
  responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, ejemplo INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS indicador_mediciones(
  id INTEGER PRIMARY KEY, indicador_id INTEGER NOT NULL REFERENCES indicadores_ods(id) ON DELETE CASCADE, valor REAL NOT NULL, fecha TEXT NOT NULL,
  fuente TEXT NOT NULL, usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, creado INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_ind_med ON indicador_mediciones(indicador_id, fecha, id);
`;

const ODS = [
  [1, 'Fin de la pobreza', 'Poner fin a la pobreza en todas sus formas en todo el mundo.'],
  [2, 'Hambre cero', 'Poner fin al hambre, lograr la seguridad alimentaria y promover la agricultura sostenible.'],
  [3, 'Salud y bienestar', 'Garantizar una vida sana y promover el bienestar de todos a todas las edades.'],
  [4, 'Educación de calidad', 'Garantizar una educación inclusiva, equitativa y de calidad.'],
  [5, 'Igualdad de género', 'Lograr la igualdad de género y empoderar a todas las mujeres y las niñas.'],
  [6, 'Agua limpia y saneamiento', 'Garantizar la disponibilidad de agua y su gestión sostenible y el saneamiento para todos.'],
  [7, 'Energía asequible y no contaminante', 'Garantizar el acceso a una energía asequible, segura, sostenible y moderna.'],
  [8, 'Trabajo decente y crecimiento económico', 'Promover el crecimiento económico sostenido, el empleo pleno y productivo y el trabajo decente.'],
  [9, 'Industria, innovación e infraestructura', 'Construir infraestructuras resilientes, promover la industrialización sostenible y fomentar la innovación.'],
  [10, 'Reducción de las desigualdades', 'Reducir la desigualdad en los países y entre ellos.'],
  [11, 'Ciudades y comunidades sostenibles', 'Lograr que las ciudades y los asentamientos humanos sean inclusivos, seguros, resilientes y sostenibles.'],
  [12, 'Producción y consumo responsables', 'Garantizar modalidades de consumo y producción sostenibles.'],
  [13, 'Acción por el clima', 'Adoptar medidas urgentes para combatir el cambio climático y sus efectos.'],
  [14, 'Vida submarina', 'Conservar y utilizar sosteniblemente los océanos, los mares y los recursos marinos.'],
  [15, 'Vida de ecosistemas terrestres', 'Gestionar sosteniblemente los bosques, luchar contra la desertificación y detener la pérdida de biodiversidad.'],
  [16, 'Paz, justicia e instituciones sólidas', 'Promover sociedades pacíficas e inclusivas, acceso a la justicia e instituciones eficaces y responsables.'],
  [17, 'Alianzas para lograr los objetivos', 'Fortalecer los medios de implementación y revitalizar la Alianza Mundial para el Desarrollo Sostenible.'],
];

const D = 864e5, p2 = (n) => String(n).padStart(2, '0');
// Fechas relativas a hoy en hora local (igual que el servidor), para que «vence en 25 días» sea exacto.
const iso = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };

// Datos de demostración (todos marcados ejemplo=1 salvo el inventario real de dependencias del proyecto, que se verificó en node_modules).
function sembrarE4Demo(db, cifrar) {
  const t = Date.now(), uid = (c) => (db.prepare('SELECT id FROM usuarios WHERE correo=?').get(c + '@aguaclara.do') || {}).id || null;
  const bit = (entidad, ref, accion, detalle) => db.prepare('INSERT INTO bitacora(fecha,actor_id,actor,entidad,entidad_id,operacion,accion,resultado,antes,despues,detalle) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(t, null, 'sistema (datos de demostración)', entidad, ref, ref, accion, 'Exitoso', null, null, detalle || '');
  // Proyectos
  const insP = db.prepare('INSERT INTO proyectos(codigo,nombre,tipo,descripcion,area,responsable_id,fecha_inicio,fecha_fin_prevista,objetivos,estado,ejemplo,creado_por,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  insP.run('PRY-0001', 'Plataforma Agua Clara RD', 'Proyecto', 'Plataforma web para reportar averías de agua potable y gestionar su atención, la logística y el licenciamiento del software usado.', 'Tecnología', uid('admin'), '2026-08-24', '2026-12-18', 'Atender averías de forma trazable y mantener el control del software y sus licencias.', 'Activo', 0, uid('super'), t, t);
  insP.run('PRY-0002', 'Programa de reducción de fugas (ejemplo)', 'Iniciativa', 'Iniciativa de ejemplo para mostrar la relación entre proyectos, productos, ODS e indicadores.', 'Operaciones', uid('coordinador'), '2026-09-01', '2027-03-31', 'Reducir el tiempo de atención de fugas en sectores priorizados.', 'Activo', 1, uid('super'), t, t);
  insP.run('PRY-0003', 'Modernización de equipos de oficina (ejemplo)', 'Proyecto', 'Proyecto de ejemplo para demostrar la asignación de licencias comerciales a áreas y equipos.', 'Administración', uid('admin'), '2026-10-01', '2027-01-31', 'Contar con licencias de productividad vigentes y conciliadas.', 'Planificado', 1, uid('super'), t, t);
  const pid = (c) => db.prepare('SELECT id FROM proyectos WHERE codigo=?').get(c).id;
  const insPO = db.prepare('INSERT OR IGNORE INTO proyecto_ods(proyecto_id,ods_id) VALUES(?,?)');
  [['PRY-0001', 6], ['PRY-0001', 9], ['PRY-0001', 11], ['PRY-0002', 6], ['PRY-0002', 11], ['PRY-0003', 9], ['PRY-0003', 12]].forEach(([p, o]) => insPO.run(pid(p), o));
  const insPS = db.prepare('INSERT INTO productos_servicios(codigo,nombre,tipo,clasificacion,descripcion,proyecto_id,responsable_id,estado,ejemplo,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  insPS.run('PS-0001', 'Portal ciudadano de reportes', 'Servicio', 'Servicio digital', 'Permite reportar averías y consultar su atención por código.', pid('PRY-0001'), uid('admin'), 'Activo', 0, t, t);
  insPS.run('PS-0002', 'Gestión logística de recursos', 'Servicio', 'Servicio interno', 'Catálogo, solicitudes, planificación, inventario y entregas de recursos.', pid('PRY-0001'), uid('coordinador'), 'Activo', 0, t, t);
  insPS.run('PS-0003', 'Kit de reparación de fugas (ejemplo)', 'Producto', 'Material de campo', 'Producto de ejemplo asociado a la iniciativa de reducción de fugas.', pid('PRY-0002'), uid('coordinador'), 'En desarrollo', 1, t, t);
  // Indicadores (los de origen «sistema» se calculan con datos reales; el manual es un ejemplo sin cifras de impacto reales)
  const insI = db.prepare('INSERT INTO indicadores_ods(codigo,nombre,descripcion,ods_id,proyecto_id,dimension,unidad,valor_inicial,meta,fuente,origen,formula,responsable_id,ejemplo,creado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  insI.run('IND-0001', 'Reportes de avería registrados', 'Cantidad acumulada de reportes ciudadanos de avería almacenados en la plataforma.', 6, pid('PRY-0001'), 'Social', 'reportes', 0, 50, 'Tabla reportes de la base de datos', 'sistema', 'reportes_total', uid('admin'), 0, t);
  insI.run('IND-0002', 'Operaciones de reparación completadas', 'Operaciones de campo con estado Completada.', 6, pid('PRY-0001'), 'Social', 'operaciones', 0, 20, 'Tabla operaciones de la base de datos', 'sistema', 'ops_completadas', uid('admin'), 0, t);
  insI.run('IND-0003', 'Solicitudes logísticas entregadas', 'Solicitudes de recursos con estado Entregada o Cerrada.', 9, pid('PRY-0001'), 'Económico', 'solicitudes', 0, 10, 'Tabla solicitudes de la base de datos', 'sistema', 'sol_entregadas', uid('coordinador'), 0, t);
  insI.run('IND-0004', 'Componentes con licencia confirmada', 'Porcentaje de componentes de software con licencia registrada y no pendiente de revisión.', 9, pid('PRY-0001'), 'Económico', '%', 0, 100, 'Tabla lic_software de la base de datos', 'sistema', 'sw_confirmados_pct', uid('admin'), 0, t);
  insI.run('IND-0005', 'Fugas atendidas por trimestre (ejemplo)', 'Indicador manual de ejemplo: el valor lo registra un responsable con su fuente.', 6, pid('PRY-0002'), 'Ambiental', 'fugas', 0, 12, 'Registro manual de ejemplo', 'manual', null, uid('coordinador'), 1, t);
  // Catálogo de licencias (datos públicos de licencias estándar; fuente = texto oficial en SPDX)
  const insL = db.prepare('INSERT INTO lic_catalogo(codigo,nombre,version,tipo,categoria,fuente,resumen_obligaciones,atribucion,redistribucion,modificacion,restricciones,fecha_verificacion,estado_revision,ejemplo,creado_por,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const f = iso(-3), resp = uid('admin');
  [['LIC-0001', 'MIT', '', 'Open Source', 'Permisiva', 'https://spdx.org/licenses/MIT.html', 'Conservar el aviso de copyright y el texto de la licencia en las copias o partes sustanciales.', 'Obligatoria: aviso de copyright y texto de la licencia.', 'Permitida, con el aviso incluido.', 'Permitida sin obligación de publicar los cambios.', 'Sin garantía; sin responsabilidad de los autores.', 'Revisada'],
   ['LIC-0002', 'Apache', '2.0', 'Open Source', 'Permisiva', 'https://spdx.org/licenses/Apache-2.0.html', 'Incluir la licencia y los avisos NOTICE; indicar los archivos modificados; incluye concesión de patentes.', 'Obligatoria: conservar avisos de copyright, patentes y NOTICE.', 'Permitida con licencia y avisos.', 'Permitida; los archivos modificados deben indicar los cambios.', 'No concede uso de marcas; la concesión de patentes termina si se demanda por patentes.', 'Revisada'],
   ['LIC-0003', 'BSD-3-Clause', '', 'Open Source', 'Permisiva', 'https://spdx.org/licenses/BSD-3-Clause.html', 'Conservar el aviso de copyright, la lista de condiciones y el descargo; no usar el nombre de los autores para promocionar derivados sin permiso.', 'Obligatoria en código y documentación.', 'Permitida con los avisos.', 'Permitida.', 'No usar nombres de autores para respaldar derivados.', 'Revisada'],
   ['LIC-0004', 'GPL', '3.0', 'Open Source', 'Copyleft fuerte', 'https://spdx.org/licenses/GPL-3.0-only.html', 'Al distribuir, ofrecer el código fuente completo bajo la misma licencia, incluidos los trabajos derivados.', 'Obligatoria.', 'Permitida bajo GPL-3.0 con el código fuente disponible.', 'Permitida; los derivados distribuidos deben ser GPL-3.0.', 'Posible incompatibilidad con código propietario o con otras licencias: requiere revisión humana.', 'Requiere atención'],
   ['LIC-0005', 'LGPL', '3.0', 'Open Source', 'Copyleft débil', 'https://spdx.org/licenses/LGPL-3.0-only.html', 'Las modificaciones a la biblioteca deben compartirse; el uso como biblioteca enlazada tiene condiciones propias.', 'Obligatoria.', 'Permitida con condiciones de enlace.', 'Cambios a la biblioteca bajo LGPL.', 'Condiciones sobre enlazado y reemplazo de la biblioteca: revisar caso por caso.', 'En revisión'],
   ['LIC-0006', 'MPL', '2.0', 'Open Source', 'Copyleft débil', 'https://spdx.org/licenses/MPL-2.0.html', 'Los archivos modificados cubiertos por MPL deben seguir bajo MPL; se pueden combinar con código bajo otras licencias.', 'Obligatoria.', 'Permitida; el código MPL se mantiene disponible.', 'Cambios en archivos MPL bajo MPL.', 'Condiciones por archivo.', 'Pendiente'],
   ['LIC-0007', 'ISC', '', 'Open Source', 'Permisiva', 'https://spdx.org/licenses/ISC.html', 'Conservar el aviso de copyright y el permiso en todas las copias.', 'Obligatoria.', 'Permitida.', 'Permitida.', 'Sin garantía.', 'Pendiente'],
   ['LIC-0008', 'Licencia comercial estándar (ejemplo)', '1.0', 'Propietaria', 'Comercial', 'Contrato de ejemplo del proveedor (documento interno)', 'Uso limitado a la cantidad y vigencia adquiridas; prohibida la sublicencia sin autorización escrita.', 'No aplica.', 'Prohibida.', 'Prohibida salvo autorización escrita.', 'Uso por usuario/equipo licenciado; auditoría por parte del proveedor.', 'Revisada'],
  ].forEach(([c, n, v, tp, cat, fu, ob, at, re, mo, rs, er]) => insL.run(c, n, v, tp, cat, fu, ob, at, re, mo, rs, f, er, c === 'LIC-0008' ? 1 : 0, resp, t, t));
  bit('licencia', 'LIC-0001', 'Catálogo de licencias sembrado', '8 licencias de demostración.');
  const lid = (c) => db.prepare('SELECT id FROM lic_catalogo WHERE codigo=?').get(c).id;
  // Inventario real de dependencias de este proyecto (versiones y licencias leídas de node_modules)
  const insS = db.prepare('INSERT INTO lic_software(codigo,nombre,version,tipo,repositorio,proyecto_id,licencia_id,licencia_pendiente,fecha_incorporacion,responsable_id,notas,ejemplo,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const sw = [['SW-0001', 'express', '4.22.3', 'Framework', 'https://github.com/expressjs/express', 'LIC-0001', 0], ['SW-0002', 'better-sqlite3', '12.11.1', 'Librería', 'https://github.com/WiseLibs/better-sqlite3', 'LIC-0001', 0],
    ['SW-0003', 'bcryptjs', '3.0.3', 'Librería', 'https://github.com/dcodeIO/bcrypt.js', 'LIC-0003', 0], ['SW-0004', 'swagger-ui-express', '5.0.1', 'Librería', 'https://github.com/scottie1984/swagger-ui-express', 'LIC-0001', 0],
    ['SW-0005', 'geoip-lite', '1.4.10', 'Librería', 'https://github.com/geoip-lite/node-geoip', 'LIC-0002', 0]];
  sw.forEach(([c, n, v, tp, rp, l, pend]) => insS.run(c, n, v, tp, rp, pid('PRY-0001'), lid(l), pend, iso(-20), resp, 'Dependencia real del proyecto; versión y licencia verificadas en node_modules.', 0, t, t));
  insS.run('SW-0006', 'Biblioteca de gráficos (ejemplo)', '2.1.0', 'Librería', 'https://ejemplo.invalid/graficos', pid('PRY-0002'), null, 1, iso(-5), resp, 'Componente de ejemplo con licencia sin confirmar.', 1, t, t);
  insS.run('SW-0007', 'Módulo de exportación (ejemplo)', '0.9.0', 'Componente', 'https://ejemplo.invalid/exportar', pid('PRY-0002'), lid('LIC-0004'), 0, iso(-9), resp, 'Componente de ejemplo con licencia GPL-3.0: posible incompatibilidad con código propietario.', 1, t, t);
  const sid = (c) => db.prepare('SELECT id FROM lic_software WHERE codigo=?').get(c).id;
  const insO = db.prepare('INSERT INTO lic_obligaciones(software_id,tipo,descripcion,estado,creado_por,creado) VALUES(?,?,?,?,?,?)');
  insO.run(sid('SW-0003'), 'Atribución', 'Incluir el aviso de copyright y las condiciones BSD-3-Clause en la documentación de terceros.', 'Pendiente', resp, t);
  insO.run(sid('SW-0005'), 'Aviso de licencia', 'Conservar el archivo NOTICE y la licencia Apache-2.0 en la documentación de terceros.', 'Pendiente', resp, t);
  insO.run(sid('SW-0007'), 'Redistribución', 'Si se distribuye el módulo, ofrecer su código fuente bajo GPL-3.0.', 'Pendiente', resp, t);
  const insR = db.prepare('INSERT INTO lic_revisiones(software_id,estado,evaluacion,decision,revisor_id,incompatibilidad,nota_incompatibilidad,fecha) VALUES(?,?,?,?,?,?,?,?)');
  insR.run(sid('SW-0001'), 'Revisado', 'Licencia MIT confirmada en el repositorio del proyecto.', 'Aprobado para uso.', resp, 0, '', t - 2 * D);
  insR.run(sid('SW-0007'), 'Requiere atención', 'El componente usa GPL-3.0 y el proyecto tiene partes propietarias.', '', resp, 1, 'Posible incompatibilidad entre GPL-3.0 y código propietario. Requiere revisión humana; no es un dictamen legal.', t - D);
  // Proveedores y licencias adquiridas de ejemplo
  const insPv = db.prepare('INSERT OR IGNORE INTO proveedores(codigo,nombre,contacto,telefono,correo,estado,notas,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?)');
  insPv.run('PRV-0101', 'Soluciones TI Ejemplo S.R.L. (ejemplo)', 'Contacto de ejemplo', '809-555-0900', 'ventas@ejemplo.invalid', 'Activo', 'Proveedor de ejemplo para la demostración.', t, t);
  insPv.run('PRV-0102', 'Licencias del Caribe (ejemplo)', 'Contacto de ejemplo', '809-555-0901', 'licencias@ejemplo.invalid', 'Activo', 'Proveedor de ejemplo para la demostración.', t, t);
  const pv = (c) => db.prepare('SELECT id FROM proveedores WHERE codigo=?').get(c).id;
  const insA = db.prepare('INSERT INTO lic_adquiridas(codigo,proveedor_id,producto,edicion,modalidad,limitada,cantidad,fecha_adquisicion,fecha_vencimiento,condiciones,contrato_ref,clave_cifrada,clave_ultimos,licencia_id,proyecto_id,ejemplo,creado_por,creado,actualizado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const k = (s) => [cifrar(s), s.slice(-4)];
  insA.run('ADQ-0001', pv('PRV-0101'), 'Suite ofimática (ejemplo)', 'Empresarial', 'Por usuario', 1, 10, iso(-300), iso(25), 'Uso por usuario nombrado; renovación anual.', 'CONT-EJ-2026-001', ...k('EJEMPLO-AAAA-BBBB-0001'), lid('LIC-0008'), pid('PRY-0003'), 1, resp, t, t);
  insA.run('ADQ-0002', pv('PRV-0102'), 'Antivirus corporativo (ejemplo)', 'Estándar', 'Por equipo', 1, 5, iso(-350), iso(-4), 'Cobertura por equipo; vencida para demostrar el control de vigencias.', 'CONT-EJ-2026-002', ...k('EJEMPLO-CCCC-DDDD-0002'), lid('LIC-0008'), pid('PRY-0003'), 1, resp, t, t);
  insA.run('ADQ-0003', pv('PRV-0101'), 'Herramienta de diseño (ejemplo)', 'Profesional', 'Suscripción', 1, 3, iso(-60), iso(200), 'Suscripción anual por asiento.', 'CONT-EJ-2026-003', ...k('EJEMPLO-EEEE-FFFF-0003'), lid('LIC-0008'), pid('PRY-0003'), 1, resp, t, t);
  insA.run('ADQ-0004', pv('PRV-0102'), 'Sistema de respaldo (ejemplo)', 'Corporativa', 'Corporativa', 0, 0, iso(-100), iso(11), 'Licencia corporativa sin límite de asignaciones; vence pronto.', 'CONT-EJ-2026-004', ...k('EJEMPLO-GGGG-HHHH-0004'), lid('LIC-0008'), pid('PRY-0003'), 1, resp, t, t);
  const aid = (c) => db.prepare('SELECT id FROM lic_adquiridas WHERE codigo=?').get(c).id;
  const insG = db.prepare('INSERT INTO lic_asignaciones(adquirida_id,destino_tipo,destino_ref,destino_nombre,cantidad,fecha_asignacion,responsable_id,nota,creado) VALUES(?,?,?,?,?,?,?,?,?)');
  insG.run(aid('ADQ-0001'), 'Usuario', String(uid('admin')), 'Ana Administradora', 1, iso(-30), resp, '', t);
  insG.run(aid('ADQ-0001'), 'Área', 'Administración', 'Administración', 4, iso(-20), resp, 'Cuatro puestos del área.', t);
  insG.run(aid('ADQ-0002'), 'Equipo', 'PC-ADM-01', 'PC-ADM-01', 1, iso(-90), resp, '', t);
  insG.run(aid('ADQ-0003'), 'Usuario', String(uid('arquitecto')), 'Aurora Arquitecta', 1, iso(-10), resp, '', t);
  // Evidencias de ejemplo
  const insE = db.prepare('INSERT INTO lic_evidencias(codigo,titulo,tipo,enlace,version,autor_id,fecha,software_id,adquirida_id,proyecto_id,clasificacion,ejemplo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  insE.run('EVD-0001', 'Texto de la licencia MIT (SPDX)', 'Aviso', 'https://spdx.org/licenses/MIT.html', '1.0', resp, t - 3 * D, sid('SW-0001'), null, pid('PRY-0001'), 'Pública', 0);
  insE.run('EVD-0002', 'Contrato de la suite ofimática (ejemplo)', 'Contrato', 'https://ejemplo.invalid/contratos/CONT-EJ-2026-001', '1.0', resp, t - 2 * D, null, aid('ADQ-0001'), pid('PRY-0003'), 'Confidencial', 1);
  insE.run('EVD-0003', 'Informe de revisión de GPL-3.0 (ejemplo)', 'Informe', 'https://ejemplo.invalid/informes/gpl-modulo-exportacion', '1.0', resp, t - D, sid('SW-0007'), null, pid('PRY-0002'), 'Interna', 1);
  bit('licenciamiento', 'E4', 'Datos de demostración de la Épica 4', 'Proyectos, software, licencias, asignaciones y evidencias de ejemplo.');
}

module.exports = { ROLES_E4, MODULOS_E4, MODN_E4, PERMISOS_E4, SCHEMA_E4, ODS, sembrarE4Demo };
