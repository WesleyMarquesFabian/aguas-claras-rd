## Ajuste de responsive (rama mejora-diseno-ux-ui)
- Menú del panel en pantallas de 980 px o menos: antes los grupos quedaban en columnas dentro de una fila con scroll horizontal y «Negocios y licencias», «Averías» y «Reportes y accesos» quedaban fuera de pantalla. Ahora es un acordeón vertical con título por grupo; se abre solo el grupo de la sección actual (en escritorio se conserva la preferencia guardada).
- Etiqueta del campo de cédula del invitado más corta (se cortaba en 375 px); las etiquetas flotantes ya no se salen del campo y los select largos muestran puntos suspensivos.
- Objetivos táctiles: enlaces del pie y encabezados ordenables con altura mínima de 44 y 40 px en pantallas táctiles.
- «Acerca de»: se agregan los cuatro integrantes del Grupo 6 (Wesley Marques Fabian, Robinson Novo Lopez, Pamela Peralta Casado, Bryan Sanchez Melo); el rol de cada uno queda como «Integrante del Grupo 6» hasta que se indique.
- Verificado con Playwright en 375, 414, 768, 1024 y 1280 px sobre 230 vistas (públicas y de panel): sin desbordamiento horizontal. Sin cambios en `server/`, base de datos ni permisos. 155 pruebas pasan.

## Épica 5 — Gestión de implementación en cloud
- **HU-5.1 a HU-5.10**: aplicaciones y ambientes, proveedores, variables y secretos cifrados, pipelines/CI, aprobaciones de despliegue, verificación HTTP real, monitoreo y alertas, rollback, costos con fuente e historial exportable.
- Nuevo menú «Implementación cloud» (9 secciones), 3 roles (Administrador Cloud, Responsable de Despliegue, Operador Cloud) y 8 módulos de permisos.
- `/health` y `/ready`, registro básico de errores depurado, métricas propias, cierre ordenado ante SIGTERM.
- Despliegue reproducible: `render.yaml`, `Dockerfile`, `.github/workflows/ci.yml`, `scripts/verificar-despliegue.js`, `.env.example` ampliado. Documentación en `docs/epica-5/`.
- Pruebas: 14 nuevas (`tests/cloud.test.js`); total 169/169.
- Corrección: el depurador de logs ahora oculta también valores de variables con prefijo (p. ej. `DB_PASSWORD=...`), detectado al revisar el video de demostración; prueba CLD añadida.
- Limitaciones: aún sin despliegue real; «Publicar» registra y autoriza (no empuja código); costos manuales; Dockerfile y workflow no ejecutados en sus plataformas.

## Épica 4 (rama mejora-diseno-ux-ui)
- Licenciamiento HU-4.1 a 4.8, gestión de negocios y ODS, entrada como invitado con cédula, panel de asignación de averías, gestión de ingenieros y panel del ingeniero, sincronización por sondeo. Detalle y límites en `docs/epica-4/`.
- Nuevas variables de entorno en `.env.example`: `LICENCIAS_CLAVE`, `IDENTIDAD_API_*`.

# Cambios

## v4.12 · Inicio premium
- Hero rediseñado: título con «avería» resaltada en turquesa, botones principales con icono, consulta rápida con borde iluminado (hover y foco, también en táctiles), ilustración vectorial de una gota con red de distribución y casas, y onda de agua suave en la parte inferior.
- Entrada escalonada (título → descripción → botones → consulta, < 1 s). «Cómo funciona» con tarjetas conectadas e iconos animados; tarjetas de problemas con icono, flecha y animación; la categoría preseleccionada se conserva.
- Consulta rápida: estado de carga real, sin envíos duplicados y errores claros (código vacío, no encontrado, sin conexión). Sin resultados simulados; mismo endpoint y mismo seguimiento.
- Animaciones solo con `transform`/`opacity`; se pausan fuera de pantalla y respetan Configuraciones y `prefers-reduced-motion`.
- El texto del hero ya no dice «No necesitas crear una cuenta»: reportar exige iniciar sesión (v4.10); consultar sigue siendo público.
- Sin cambios en `server/`, base de datos ni permisos.

## v4.11 · Centro de Configuraciones y animaciones de Consejos
- Configuraciones rediseñado: navegación por categorías (lateral en escritorio, pestañas desplazables en móvil, con flechas de teclado) y vista previa con componentes reales.
- Apariencia: tema con miniaturas (claro/oscuro/automático), color de acento (azul, turquesa, verde azulado, con contraste verificado) y densidad visual (cómoda/normal/compacta).
- Accesibilidad: se conservan tamaño, contraste, foco y enlaces; nuevos: espaciado de texto, lectura cómoda y reducir efectos decorativos.
- Animaciones: normales / reducidas / desactivadas con botón «Probar». Por defecto se sigue la preferencia del dispositivo; elegir «Normales» la anula.
- Interfaz y navegación: menú lateral compacto, grupos del menú contraíbles y recordados, densidad de tablas. Las confirmaciones críticas no se pueden desactivar.
- Notificaciones: avisos informativos y contador de alertas (opcionales); errores y avisos de seguridad siempre visibles. No hay correo, SMS ni push.
- Perfil y cuenta (visitante / ciudadano / personal) y Privacidad (qué se guarda, restablecer por categoría y total con confirmación). Solo localStorage (prefijo `ac_`); no toca la base de datos, la API ni las sesiones.
- Corrección en Consejos: si el dispositivo tenía «reducir movimiento», las ilustraciones no se animaban. Ahora se avisa y hay botón «Activar animaciones».

## v4.10 · Reportar exige iniciar sesión
- Al hacer clic en «Reportar» (menú, botón, tarjetas de tipo o inicio) sin sesión, se abre el Acceso Ciudadano con un aviso; tras entrar (o crear cuenta y entrar) vuelve al formulario, conservando el tipo elegido.
- Servidor: `POST /api/reportes` ahora responde 401 sin sesión (antes era público). Consultar un reporte por código sigue siendo público.
- Pruebas: 101 pasan (1 nueva; las que creaban reportes sin cuenta ahora usan sesión).

## v4.9 · Seguimiento de reportes (tipo seguimiento de pedido)
- «Consultar reporte»: barra de etapas conectadas (Recibido · En revisión · Atendido) con ícono, descripción y fecha/hora real de cada etapa; vertical en móvil.
- Tarjeta de estado actual, tiempos (registro, tiempo transcurrido, «tiempo estimado aún no disponible»), «Última actualización» e historial de actualizaciones.
- Actualización automática por *polling* cada 15 s (con retroceso hasta 60 s) solo mientras la página está abierta y visible; se detiene si el reporte está Atendido, es de ejemplo o falla 5 veces. Aviso de conexión perdida con «Reintentar» y botón «Actualizar estado».
- Backend (cambio mínimo y compatible): tabla `reportes_historial` (fecha real de cada cambio), columna `reportes.ejemplo` (DEMO-001 = ejemplo) y la consulta pública añade `creado`, `ejemplo`, `historial`, `actualizado`, `ahora`. No expone contacto ni usuario.
- Los reportes anteriores a esta versión solo tienen la fecha de registro; si ya avanzaron, la etapa se muestra «Fecha no registrada» (no se inventa).
- Pruebas: 100 automáticas pasan (2 nuevas).

## Rediseño UX/UI · rama mejora-diseno-ux-ui
- Nuevo sistema visual (tokens, componentes, temas claro/oscuro/automático).
- Portal ciudadano: inicio con consulta rápida, pasos y tipos de problema; pie de página con enlaces.
- Panel: navegación lateral semántica, tablas con encabezado fijo en estilo, estados con color.
- Confirmación accesible antes de eliminar, cancelar, anular o desactivar; estados de carga y prevención de doble envío.
- Accesibilidad: enlace «Saltar al contenido», foco visible, errores asociados a su campo, reducir movimiento, objetivos táctiles de 46 px en móvil.
- Pruebas: corregida una comparación de fecha en la prueba HU-2.8 (usaba UTC); añadida `tests/ui-smoke.js` (opcional).
- Sin cambios en `server/`, `database/` ni en las reglas de permisos.

## v4.2-observaciones
Swagger en /api-docs, panel de integración API–BD con CRUD, interfaz sin íconos decorativos y alcance definido.

## v4.0-epica3
Gestión logística: HU-3.1 a HU-3.8.

## Acerca de Agua Clara RD (rediseño)
- Nuevo video explicativo (71 s, narración en español, subtítulos WebVTT, sin autoplay) en `public/media/`.
- Reproductor con póster, botón central, controles nativos, pantalla completa, subtítulos y transcripción.
- Tarjetas existentes con íconos y hover (contenido intacto) y sección «Desarrollado por el Grupo 6» con espacio para integrantes (`INTEGRANTES` en `public/js/app.js`).

## v4.5 · Configuraciones, header/logo, botones y Consejos
- Nueva página **Configuraciones** (menú superior, ícono de engranaje): tema claro/oscuro/automático, tamaño de texto (3 niveles), alto contraste, foco reforzado, subrayado de enlaces, animaciones normales/reducidas/desactivadas, perfil y cuenta según rol, restablecer. Se guardan en localStorage y funcionan con o sin sesión (`public/js/accesibilidad.js`, `window.ACC`).
- Selector flotante de tema reducido a un botón circular de 44 px con enlace a «Más opciones».
- Header: subrayado animado en la navegación, estado activo, «Reportar una avería» como acción principal con degradado; logo con elevación, brillo turquesa y gota animada solo al pasar el cursor.
- Botones: elevación, escala, brillo que recorre solo los botones primarios, desplazamiento de íconos, estado de pulsación (también táctil), carga y foco; sin hover en pantallas táctiles; respeta prefers-reduced-motion.
- Consejos: 8 tarjetas con ilustración y zoom al pasar el cursor; espacio para fotos reales en `public/media/consejos/` (lista `FOTOS` en app.js).
- Acerca: título «Conoce Agua Clara RD», texto actualizado del Grupo 6 y crédito en el pie de página.
- Panel: indicador activo turquesa, hover en el menú lateral y filas de tablas, pista visual de desplazamiento.

## v4.6 · Accesos separados y animaciones de acceso
- Menú desplegable «Iniciar sesión» (Acceso Ciudadano / Acceso del Personal) y pantalla de selección con tarjetas animadas.
- Acceso Ciudadano: iniciar sesión, registro, recuperación, perfil, nuevo reporte e historial (`/api/mis-reportes`). Acceso del Personal: formulario propio con cuentas de demostración.
- Servidor: `acceso` validado en el login, ciudadanos bloqueados en todas las rutas internas, `reportes.usuario_id`. 5 pruebas nuevas (98 en total); 3 pruebas existentes que usaban la cuenta Cliente para probar permisos internos ahora usan cuentas del personal.
- Formularios: etiquetas flotantes, ojo de contraseña, estado de carga, mensajes de error, bienvenida animada, transiciones entre pestañas.
- Efectos de agua discretos: gotas ascendentes finitas, ondas al pulsar botones primarios, degradado animado finito, brillo en tarjetas; desactivados con movimiento reducido.
- Corrección: las opciones de «Tipo de problema» en Reportar habían perdido su estilo en v4.5 (clase `.opts`); restauradas.

## v4.7 · Consejos con microanimaciones
- Las 8 tarjetas tienen una escena SVG propia (grifo que se cierra, fuga que se repara, documento que se completa, campana con aviso, casa con gota, tubería con flujo, señal de precaución con técnico autorizado, hoja con gota de rocío).
- Solo se animan al pasar el cursor (`.play`); en táctiles, una vez al verse y al tocar; en reposo quedan estáticas. Sin animación con movimiento reducido/desactivado. Archivos: `public/js/app.js` (SCN), `public/js/ui.js`, `public/css/styles.css`.

## v4.8 · Reportar una avería (rediseño)
- Encabezado con ícono, barra de progreso y tres secciones guiadas (ubicación, información, contacto) en el mismo formulario.
- Tipo de problema en tarjetas seleccionables (mismos valores: Falta de agua, Fuga en vía pública, Tubería dañada) con microanimaciones; ya no se pierden los datos al elegir.
- Validación en vivo con indicadores de campo válido, mensajes específicos, contador de caracteres (límite 1000, el mismo del servidor) y foco automático al primer error.
- Fotografía: selector moderno con vista previa local, quitar y límites (JPG/PNG/WebP, 5 MB). Sigue sin enviarse al servidor y la interfaz lo dice claramente.
- Botón «Enviar reporte» con estado de carga y bloqueo de envíos duplicados; errores del servidor visibles en el formulario.
- Confirmación con ícono animado, código real, copiar código, consultar estado y registrar otro reporte.
- Columna de ayuda rediseñada: consejos con íconos, privacidad y «¿Qué pasa después?» (Recibido, En revisión, Atendido). La fecha ahora inicia en el día actual.
