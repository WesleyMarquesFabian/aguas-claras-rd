# 5. Guía de la demostración en vivo

**Preparación (2 min antes):** `npm start` con base nueva (borrar `data/`), abrir <http://localhost:3000>, tener dos ventanas: una normal (administrador) y una privada (invitado). Contraseña de todas las cuentas de demostración: `Demo123*` (no la muestres en pantalla compartida; escríbela sin que se vea o usa el gestor de contraseñas).

## Parte A — Las cinco operaciones obligatorias (≈ 6 min)
Entra con `admin@aguaclara.do` → Acceso del Personal → **Negocios y licencias**.

| # | Operación del profesor | Dónde | Qué mostrar |
|---|---|---|---|
| 1 | Registrar software y licencias | *Catálogo de licencias* → **Nueva licencia**; *Inventario de software* → **Registrar software**; *Licencias adquiridas* → **Nueva** | Validaciones (dejar un campo vacío), clave de activación enmascarada, aviso de duplicado |
| 2 | Asociar licencias a usuarios, equipos o áreas | *Asignación de licencias* → **Asignar** | Cambia «disponibles»; intentar pasarse de la cantidad → rechazo; liberar con motivo |
| 3 | Controlar vigencias y disponibilidad | *Licencias adquiridas* y *Asignación* (conciliación) | Adquiridas = asignadas + disponibles; vencida no se asigna |
| 4 | Consultar licencias próximas a vencer | *Alertas de licencias* / filtro «Por vencer» | Ventanas configurables, alerta sin duplicar |
| 5 | Generar reportes de uso y vencimiento | *Reportes* | Filtros, fecha de corte, **exportar PDF / Excel / CSV** y abrir uno |

Cierra la parte A con *Gestión de negocios*: panel con datos reales y la aclaración «asociar un ODS no es cumplirlo».

## Parte B — Invitado y averías (≈ 6 min)
1. **Ventana privada** → *Iniciar sesión → Entrar como invitado*. Escribe `001-1234567-0` (dígito mal): mostrar el error. Corrige a `001-1234567-3`.
2. Decir con claridad: *«Aquí no hay verificación oficial: sin un proveedor autorizado, los nombres se escriben a mano y queda "sin verificar".»* Completar y entrar.
3. **Reportar una avería** con foto y urgencia Alta → anotar **código y clave de consulta**.
4. Ventana normal → `averias@aguaclara.do` → *Averías → Panel de asignación*: ver las 8 estadísticas, buscar el código, **Asignar** a Iván (mostrar carga y cupo).
5. Otra ventana → `ingeniero@aguaclara.do` → *Mis trabajos*: aceptar → iniciar → evidencia → avance 60 % → resolver.
6. Responsable → **Cerrar**. El invitado ve la línea de tiempo completa (se actualiza sola en unos segundos).
7. Mostrar un **rechazo con justificación** (con otra avería) y que vuelve a *Pendiente*.

## Preguntas probables y respuestas honestas
| Pregunta | Respuesta |
|---|---|
| ¿Verifican de verdad la cédula? | No contra una fuente oficial. Validamos formato y dígito verificador. La integración con un proveedor autorizado está preparada (`IDENTIDAD_API_URL/KEY`) pero no tenemos credenciales. Sin ella queda «sin verificar». |
| ¿Por qué no usan la web de la JCE? | No hay API pública autorizada para eso y automatizar consultas sin permiso no es correcto ni legal. |
| ¿Dónde guardan la cédula? | Cifrada (AES-256-GCM); se guarda también una huella HMAC y el último dígito. El personal solo la ve enmascarada. |
| ¿Es en tiempo real? | Sondeo cada 6 s; no WebSockets. |
| ¿Un invitado puede ver reportes ajenos o el panel interno? | No: sus llamadas a funciones internas se rechazan (prueba INV-08) y consulta por clave no revela si el código existe (INV-09). |
| ¿Qué pasa si dos responsables asignan a la vez? | Un índice único parcial y una transacción evitan doble asignación; se probó concurrencia (ASG-03 de averías, ASG-05 de licencias). |
| ¿Los indicadores ODS son reales? | Los de origen «sistema» salen de reportes y operaciones reales; los manuales exigen fuente. El avance se calcula solo con mediciones con fuente. |
| ¿Cuántas pruebas hay y pasan? | 155 automatizadas, 155 pasan (ver informe). |
| ¿Qué falta? | Proveedor de identidad real, prueba de carga, notificaciones por correo/SMS reales, WebSockets. |
