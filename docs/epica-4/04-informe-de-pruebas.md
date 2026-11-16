# 4. Informe de pruebas ejecutadas

Ejecución real del **14 nov 2026** con `node --test` (Node v22.23.4) sobre la rama `mejora-diseno-ux-ui`. Cada archivo se corrió por separado; el resultado de cada prueba es el que imprimió el ejecutor, sin ediciones.

## Resumen

| Archivo | Alcance | Pruebas | Pasan | Fallan |
|---|---|---|---|---|
| tests/api.test.js | Épicas 1 y API base | 32 | 32 | 0 |
| tests/operaciones.test.js | Épica 2 – Operaciones | 39 | 39 | 0 |
| tests/logistica.test.js | Épica 3 – Logística | 30 | 30 | 0 |
| tests/licencias.test.js | Épica 4 – Licenciamiento | 27 | 27 | 0 |
| tests/negocios.test.js | Épica 4 – Negocios y ODS | 7 | 7 | 0 |
| tests/averias.test.js | Épica 4 – Invitado, averías, ingenieros | 20 | 20 | 0 |
| **Total** | | **155** | **155** | **0** |

Comando para reproducir: `npm test`.

## Qué cubren y qué no
- Cubren API, reglas de negocio, permisos, integridad de la base, auditoría y migración con bases temporales.
- La verificación de identidad «verificada» se prueba con un **proveedor simulado dentro del test**; no hay prueba contra un servicio real de cédulas porque no se tuvo acceso.
- No hay pruebas automáticas de la interfaz en este archivo: la interfaz se verificó con un recorrido real en navegador (Playwright, Chromium) del flujo invitado → asignación → ingeniero → cierre → seguimiento del invitado, sin errores de consola, y con las cinco operaciones obligatorias de la demostración. Las capturas están en `evidencias/`.
- Revisión responsive: a 375 px no hubo desborde horizontal en acceso, invitado ni panel de asignación (medido con `scrollWidth`).
- No se hicieron pruebas de carga ni de accesibilidad automatizadas (p. ej. axe).

## Detalle de la Épica 4

### Épica 4 – Licenciamiento (`tests/licencias.test.js`)

| Resultado | Caso | Tiempo |
|---|---|---|
| ✅ Pasa | LIC-01 registrar licencia Open Source con condiciones y fuente (HU-4.1) | 114 ms |
| ✅ Pasa | LIC-02 registrar licencia propietaria y validar campos obligatorios | 16 ms |
| ✅ Pasa | LIC-03 la categoría debe corresponder al tipo y la fuente URL debe ser válida; no se duplican licencias | 19 ms |
| ✅ Pasa | SW-01 registrar software asociando proyecto y licencia (operación 1) | 18 ms |
| ✅ Pasa | SW-02 exige licencia o marca de revisión pendiente, y valida repositorio | 16 ms |
| ✅ Pasa | SW-03 detecta posibles duplicados por nombre y versión sin borrar nada | 10 ms |
| ✅ Pasa | ADQ-01 registrar licencia comercial; la clave se guarda cifrada y se muestra enmascarada (operación 1) | 22 ms |
| ✅ Pasa | ADQ-02 valida cantidad, fechas, proveedor y condiciones | 15 ms |
| ✅ Pasa | ADQ-03 contratos y claves quedan restringidos para roles sin permiso de modificación | 7 ms |
| ✅ Pasa | ASG-01 asignar a usuario, equipo, aplicación y área actualiza cantidades (operación 2) | 13 ms |
| ✅ Pasa | ASG-02 impide asignar más licencias que las disponibles y evita asignaciones duplicadas | 15 ms |
| ✅ Pasa | ASG-03 una licencia vencida no admite asignaciones; la cantidad no puede bajar de lo asignado | 12 ms |
| ✅ Pasa | ASG-04 liberar exige motivo, conserva historial y devuelve disponibilidad; reasignar mantiene trazabilidad | 64 ms |
| ✅ Pasa | ASG-05 la conciliación cuadra (adquiridas = asignadas + disponibles) y respeta la concurrencia | 146 ms |
| ✅ Pasa | VIG-01 consulta activas, vencidas y próximas a vencer con disponibilidad correcta (operaciones 3 y 4) | 14 ms |
| ✅ Pasa | ALE-01 genera alertas de vencimiento sin duplicarlas dentro de la ventana configurada | 13 ms |
| ✅ Pasa | ALE-02 períodos de aviso configurables y validados; atender exige seguimiento | 33 ms |
| ✅ Pasa | OSS-01 revisión: sin licencia confirmada no se aprueba; incompatibilidad exige revisión humana; historial acumulado | 23 ms |
| ✅ Pasa | OSS-02 registrar y actualizar obligaciones por componente | 9 ms |
| ✅ Pasa | EVD-01 adjuntar evidencias (enlace y archivo) con autor, fecha, versión y relaciones; archivos validados | 16 ms |
| ✅ Pasa | EVD-02 los documentos confidenciales se restringen por rol y los contratos no pueden ser públicos | 17 ms |
| ✅ Pasa | EVD-03 buscar evidencias por proyecto o componente | 4 ms |
| ✅ Pasa | REP-01 el reporte muestra título, fecha de corte, filtros y datos que coinciden con la base | 17 ms |
| ✅ Pasa | REP-02 exporta CSV, Excel y PDF con los mismos datos; solo usuarios autorizados exportan | 71 ms |
| ✅ Pasa | PER-01 permisos por rol y sesión obligatoria en los endpoints de licenciamiento | 17 ms |
| ✅ Pasa | AUD-01 las acciones relevantes y los rechazos quedan en la bitácora inmutable | 4 ms |
| ✅ Pasa | DAT-01 integridad: restricciones de la base de datos impiden estados inconsistentes | 0 ms |

### Épica 4 – Negocios y ODS (`tests/negocios.test.js`)

| Resultado | Caso | Tiempo |
|---|---|---|
| ✅ Pasa | NEG-01 crear proyecto con ODS, responsable y fechas; valida campos obligatorios y duplicados | 182 ms |
| ✅ Pasa | NEG-02 el ciclo de vida respeta transiciones válidas y los proyectos cerrados no se modifican | 36 ms |
| ✅ Pasa | NEG-03 productos y servicios: registro, validaciones, asociación a proyecto e historial de cambios | 19 ms |
| ✅ Pasa | NEG-04 indicadores: validaciones, ODS asociado al proyecto y avance calculado solo con mediciones con fuente | 53 ms |
| ✅ Pasa | NEG-05 los indicadores de origen «sistema» muestran datos reales y no admiten valores manuales | 6 ms |
| ✅ Pasa | NEG-06 asociar un ODS no implica cumplimiento; no se quitan ODS con indicadores | 11 ms |
| ✅ Pasa | NEG-07 el dashboard coincide con la base de datos y respeta permisos | 23 ms |

### Épica 4 – Invitado, averías, ingenieros (`tests/averias.test.js`)

| Resultado | Caso | Tiempo |
|---|---|---|
| ✅ Pasa | CED-01 formato XXX-XXXXXXX-X y dígito verificador | 156 ms |
| ✅ Pasa | INV-01 sin proveedor de identidad: nombres manuales y la identidad queda SIN verificar (no se simula) | 43 ms |
| ✅ Pasa | INV-02 validaciones del formulario: cédula, nombres, teléfono, correo y consentimiento | 70 ms |
| ✅ Pasa | INV-03 extranjero residente con cédula dominicana: categoría admitida (no se rechaza por nacionalidad) | 12 ms |
| ✅ Pasa | INV-04 con proveedor autorizado (simulado): autocompleta, verifica y el servidor ignora nombres falsificados | 23 ms |
| ✅ Pasa | INV-05 proveedor sin datos o caído: se continúa con nombres manuales, nunca como verificado | 33 ms |
| ✅ Pasa | INV-06 la cédula no se guarda en claro ni se expone; sin contraseña utilizable; límite de consultas masivas | 41 ms |
| ✅ Pasa | INV-07 reportar avería: código único, fecha automática, fotos validadas, clave de consulta | 57 ms |
| ✅ Pasa | INV-08 el invitado solo ve lo suyo y no entra a funciones internas | 71 ms |
| ✅ Pasa | INV-09 consulta segura por código + clave: no revela si el código existe y limita intentos | 47 ms |
| ✅ Pasa | ASG-01 estadísticas reales y tabla con búsqueda, filtros, orden y paginación | 29 ms |
| ✅ Pasa | ASG-02 asignar: valida datos, notifica al ingeniero, guarda responsable y fecha, y actualiza la línea de tiempo | 29 ms |
| ✅ Pasa | ASG-03 reglas: no doble asignación, no sobrecarga, ingeniero no disponible, cerrada no se asigna; concurrencia segura | 89 ms |
| ✅ Pasa | ING-01 flujo completo: aceptar → iniciar → observación/avance/evidencia → resolver → cerrar, con notificaciones e historial | 85 ms |
| ✅ Pasa | ING-02 rechazo justificado: vuelve a la cola, avisa al responsable y se puede reasignar | 45 ms |
| ✅ Pasa | ING-03 aislamiento: un ingeniero no ve ni modifica trabajos de otro | 24 ms |
| ✅ Pasa | ASG-04 reasignar: motivo obligatorio, el trabajo anterior queda en el historial y ambos ingenieros reciben aviso | 82 ms |
| ✅ Pasa | GIN-01 registrar, actualizar, consultar carga e historial, y bloquear ingenieros según permisos | 169 ms |
| ✅ Pasa | SYN-01 el sondeo detecta cambios reales para invitado y personal | 99 ms |
| ✅ Pasa | DAT-02 migración idempotente: reabrir la base no duplica eventos, perfiles ni datos de ejemplo | 17 ms |
