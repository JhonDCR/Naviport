# API y datos de la web

## Paneles web en MongoDB (28-11-2026)

La colección `paneles_web` guarda un espacio por administrador, identificado por el ID de su sesión. Guarda la disposición y configuración de widgets, y una instantánea por panel publicado. El ejemplo «Resumen de operación» se crea una sola vez y usa datos de `GET /viajes`. Las rutas y respuestas existentes se conservan; el guardado acepta además `kpiVariant`, `target` y hasta tres `groupMetrics` para los KPI, y anchos de widget desde 2 columnas. `color` se acepta opcionalmente solo para leer y volver a guardar diseños antiguos; el tema compartido determina los colores visibles.

| Ruta | Rol | Entrada y respuesta `data` |
|---|---|---|
| `GET /paneles/borradores` | Admin | Devuelve `{ boards, active }` de la cuenta autenticada, vacío en su primer uso. |
| `PUT /paneles/borradores` | Admin | Guarda y devuelve `{ boards, active }`. Admite 30 paneles y 40 widgets por panel, IDs UUID, configuración validada y panel activo existente. Si se guarda la eliminación de un panel también se retira su publicación. |
| `PUT /paneles/:id/publicacion` | Admin | Recibe `{ recipient }`, correo de un gerente activo o `*` para todos. Devuelve `{ id }`. Admite `snapshot` del mismo ID para preservar la versión publicada al migrar. Solo publica paneles del propietario autenticado. |
| `GET /paneles/asignados` | Gerente | Devuelve un arreglo de paneles publicados para su ID o para todos, sin metadatos de otras cuentas. |

Todos requieren la sesión JWT activa. Un correo individual se resuelve a ID en el servidor. Errores: 400 para datos inválidos y destinatario inexistente o inactivo, 401 para sesión inválida, 403 para rol sin permiso y 404 para publicación de panel inexistente o ajeno.

La primera carga de un espacio vacío importa borradores e instantáneas válidas del navegador de esa cuenta. Conserva el respaldo local y deja un aviso si hay destinatarios que necesitan reasignación. La edición se guarda con **Guardar**, y **Publicar** guarda primero y luego actualiza la instantánea. Entre pestañas simultáneas de la misma cuenta, prevalece el último guardado. El visor obtiene sus publicaciones de MongoDB.

## Convenciones verificadas

El contrato documenta `http://localhost:3000/api/v1`, respuestas `{ success, statusCode, message, data, timestamp }` y autenticación `Authorization: Bearer <token>`. Los métodos/rutas se contrastaron con el contrato y los decoradores de ruta; no se inspeccionó la implementación del backend.

## Cotizaciones web

| Ruta | Rol | Entrada y respuesta `data` |
|---|---|---|
| `POST /cotizaciones` | Cliente | Recibe origen y destino distintos, tipo de contenedor, cantidad entera de 1 a 500 y detalle opcional. Devuelve la solicitud pendiente. El servidor obtiene el propietario de la sesión. |
| `GET /cotizaciones/mias` | Cliente | Devuelve hasta 100 solicitudes de la cuenta autenticada con estado, mensaje y monto cuando corresponda. |
| `GET /cotizaciones` | Admin | Devuelve hasta 100 pendientes y 100 decididas, con el cliente y los datos de la solicitud. |
| `PATCH /cotizaciones/:id/decision` | Admin | Recibe `estado` (`aprobada` o `rechazada`) y `mensaje`. La aprobación requiere `montoUSD` con hasta dos decimales. Devuelve la decisión y registra la acción en auditoría. |

`cotizaciones_web` conserva el estado y el seguimiento de entrega. Las transiciones son atómicas desde pendiente. Repetir la misma decisión permite volver a emitir el aviso sin duplicarlo. Una decisión diferente devuelve 409. Los datos inválidos devuelven 400 y los roles no admitidos reciben 403.

El aviso usa `notificaciones` con un destinatario individual y se consulta mediante `GET /cargas/notificaciones`. Si la escritura falla, el servidor guarda la decisión y reintenta el aviso cada 20 segundos. Las solicitudes de cotización no crean cargas ni reservan espacio en buques.

El enlace del aviso abre la solicitud en `/portal-cliente/cotizaciones?solicitud=<id>`. El portal la selecciona de la respuesta de `GET /cotizaciones/mias`, que aplica propiedad en el servidor. El CSV de Admin se genera a partir de las filas ya cargadas y filtradas en la pantalla.

## Endpoints que usa actualmente `app/web`

| Método y ruta | Uso web | Datos devueltos |
|---|---|---|
| `POST /auth/login` | Acceso | `data.accessToken` y `data.usuario` (`id`, `nombre`, `correo`, `rol`, perfil). |
| `POST /auth/registro` | Registro de cliente | Cuenta cliente; forma exacta de respuesta **(por confirmar)**. |
| `POST /auth/google/challenge`, `POST /auth/google` | Acceso Google | El frontend envía `credential`; contrato de respuesta **(por confirmar)**. |
| `POST /auth/logout` | Cierre de sesión | Invalida sesión; forma exacta de respuesta **(por confirmar)**. |
| `GET /auth/perfil` | Guardias de Cliente, Administrador y Gerencia | Perfil y rol; los guards comprueban `data.rol`. |
| `PATCH /auth/perfil` | Perfil propio de los tres roles web | Actualiza `nombre` y los campos admitidos de `detallesPerfil`; el servidor obtiene la cuenta desde el JWT. |
| `GET /cargas/resumen-cliente` | Resumen del Cliente | `totalContenedores`, `enCurso`, `completados`, `cargaDestacada`. |
| `GET /cargas/mis-cargas` | Mis envíos | Cargas del cliente: código, tipo, peso y datos de viaje/arribo. |
| `GET /cargas/:id` | Detalle del envío | Datos técnicos del contenedor; estructura completa **(por confirmar)**. |
| `GET /cargas/notificaciones` | Notificaciones del Cliente | Avisos persistidos; forma exacta de cada aviso **(por confirmar)**. |
| `PATCH /cargas/notificaciones/:id/leer` | Marcar aviso leído | Actualiza lectura; cuerpo/respuesta **(por confirmar)**. |
| `GET /kpis/resumen` | Resumen actual de Gerencia | Incluye `toneladasPorMes`, `distribucionEstadoViajes`, KPIs y avisos recientes. |
| `GET /kpis/reportes?periodo=mes` | Reportes de Admin y Gerencia. También admite `trimestre` y `anio`. | KPIs financieros, puntualidad, viajes completados, `evolucionIngresos` y `cargaPorRuta`. |
| `GET /kpis/reportes/exportar-csv?periodo=mes` | Descarga de reportes. También admite `trimestre` y `anio`. | `filename`, `mimeType`, `totalRegistros` y `csvContent`. |
| `GET /kpis/reportes/rango?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` | Reportes de Admin y Gerencia para un rango personalizado | Misma estructura de indicadores y rutas. Devuelve `periodo: "rango"`, `desde`, `hasta` y la serie de los meses con viajes en el intervalo. |
| `GET /kpis/reportes/rango/exportar-csv?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` | CSV del rango aplicado | Misma estructura de exportación, con nombre que incluye ambas fechas. |
| `GET /viajes` | Viajes de Admin, Resumen de Gerencia y widgets del constructor | Lista con estado, fechas, carga, buque, origen/destino y posición. |
| `GET /buques` | Directorio de Admin y Flota de Gerencia | Lista con IMO, capacidad, estado operativo y capitán. Ambos roles verificados. |
| `GET /puertos` | Terminales de Admin | Lista con nombre, ciudad y país. |
| `GET /mantenimientos` | Fuente del constructor para mantenimiento de flota | Registros con buque, fechas, costo, tipo y estado; Admin/Gerente. |
| `GET /scanner/historial?page=1&limit=100` | Fuente del constructor para inspecciones IA | Historial paginado de lecturas, daños y confianza; Gerente/Admin. |
| `GET /auth/turnos` | Fuente del constructor para turnos y operadores | Historial de turnos operativos; Gerente/Admin. |
| `GET /auth/usuarios` | Usuarios de Admin | Lista con nombre, correo, rol y estado activo. La API devuelve 403 para Gerencia. |
| `GET /kpis/alertas-activas` | Alertas de Gerencia | Lista de alertas con ID, tipo y referencia. |

`GET /cargas/:id/timeline` y `PATCH /cargas/notificaciones/leer-todas` existen en el contrato/backend, pero no se encontró llamada desde `app/web`.

## Auditoría y alertas web

| Ruta | Rol | Contrato |
|---|---|---|
| `GET /auth/auditoria?limite=200` | Admin | Ruta existente. La web filtra sus 200 resultados recientes por identificador de usuario, acción y fechas de Ecuador continental. |
| `GET /alertas-web` | Gerente | Hasta 200 alertas operativas con `_id`, `reference`, `state`, `updated` e historial con estado, fecha y actor. |
| `GET /alertas-web/eventos?desde=<cursor>` | Gerente | Devuelve `{ events, cursor }`. Sin cursor devuelve la referencia más reciente. Con cursor devuelve hasta 100 eventos posteriores en orden y valida su formato. |
| `PATCH /alertas-web/:id/estado` | Gerente | Recibe el campo `estado` con `en_atencion` o `resuelta`. Solo permite nueva → en atención → resuelta. Devuelve la alerta actualizada o 409 si cambió en otra sesión. |

Las escrituras exitosas de Admin en viajes, buques, puertos y paneles registran el actor y la referencia disponible en `auditoria_logs`. Usuarios conserva el registro existente. Se omiten cuerpos de solicitudes y credenciales. Si falla MongoDB al emitir la auditoría, el servidor registra el error y conserva la respuesta de la operación ya ejecutada.

El stream de Redis registra las altas y bajas del conjunto de alertas existente y parte de las alertas activas al habilitarse. La notificación solicita páginas posteriores al cursor cada 30 segundos. Conserva el cursor en la sesión del navegador y destaca la última apertura recibida. MongoDB guarda en `alertas_web` el historial del equipo de Gerencia. Resolver en la web cierra el seguimiento de Gerencia. Las reglas operativas existentes siguen manteniendo su conjunto de alertas de origen.

## Escrituras operativas utilizadas por Administración

| Ruta existente | Operación en la web | Roles admitidos por la API |
|---|---|---|
| `POST /viajes`, `PATCH /viajes/:id` | Alta y edición de buque, puertos, fechas y estado. Fechas del formulario en UTC. | Admin, Gerente |
| `DELETE /viajes/:id` | Eliminar un viaje programado tras confirmación. El servidor bloquea la eliminación si tiene cargas vinculadas. | Admin |
| `POST /buques`, `DELETE /buques/:id` | Alta y eliminación. El servidor bloquea la eliminación con viajes asociados. | Admin |
| `PATCH /buques/:id` | Edición de datos de registro y estado operativo. | Admin, Gerente |
| `POST /puertos`, `PATCH /puertos/:id`, `DELETE /puertos/:id` | Alta, edición de ubicación `[longitud, latitud]` y eliminación sin viajes vinculados. | Admin |
| `POST /auth/usuarios`, `PATCH /auth/usuarios/:id`, `PATCH /auth/usuarios/:id/estado` | Alta, cambio de nombre o rol y activación o suspensión. | Admin |

Los formularios se muestran en la web de Administración. Los permisos del servidor y las rutas existentes se conservan.

## Endpoints existentes aún no conectados por la web

| Método y ruta | Contrato disponible |
|---|---|
| `GET /buques/resumen-flota`, `GET /mantenimientos` | Totales y mantenimientos disponibles para ampliar las vistas operativas. |
| `GET /cargas` | Listado maestro para Gerente/Admin, con filtros documentados. |

Los nuevos endpoints de rango requieren sesión activa con rol Admin o Gerente. Se filtra por fecha de salida e incluye ambos días completos de Ecuador continental (UTC−5). Devuelven 400 si falta una fecha, es inválida o el intervalo está invertido. El rango se consulta directamente en MongoDB y no usa el caché de los periodos predefinidos.

Los periodos predefinidos conservan su serie histórica de seis meses. La tendencia del rango usa solo los viajes incluidos. La puntualidad mensual no se representa porque falta el tamaño de muestra por mes. PDF y Excel se generan localmente a partir del reporte autenticado. La selección de secciones se aplica al PDF y a su vista previa.

## Endpoints que faltan o requieren contrato


No se inventan rutas futuras: backend debe definir métodos, autorización, DTOs y respuestas antes de integrarlas.


## Widget -> fuente de datos

| Widget | Dato | Fuente existente | Estado |
|---|---|---|---|
| KPI | Viajes, contenedores, toneladas, ocupación, puntualidad | `GET /viajes`; el prototipo agrega filas localmente. `/kpis/resumen` ofrece KPIs agregados. | Campos completos de respuesta de viajes **(por confirmar)**. |
| Línea / Área | Toneladas por mes | `GET /kpis/resumen` (`toneladasPorMes`) o agrupación local de `GET /viajes`. | El prototipo filtra/agrupa viajes por fecha de salida; definir fuente única. |
| Línea / Área | Ingresos, costos y puntualidad mensuales | `GET /kpis/reportes` (`evolucionIngresos`). | Conectado en Reportes de Admin y Gerencia; la serie mensual abarca seis meses disponibles. |
| Tabla | Carga y viajes por ruta | `GET /kpis/reportes` (`cargaPorRuta`). | Conectado en Reportes de Admin y Gerencia y filtrado por `periodo`. |
| Anillo | Estado de viajes | `GET /kpis/resumen` (`distribucionEstadoViajes`) o `GET /viajes`. | Resumen existente; asignación a paneles pendiente. |
| Tabla | Viajes / cargas | `GET /viajes`, `GET /cargas` o `GET /cargas/mis-cargas` según rol. | Respetar alcance de datos por rol; campos de tabla **(por confirmar)**. |
| KPI / tabla | Flota | `GET /buques/resumen-flota` / `GET /buques` / `GET /mantenimientos`. | Buques y mantenimientos disponibles desde el constructor. |
| KPI / tabla | Aduanas | `GET /cargas`. | Cuenta manifiestos pendientes y conserva los registros para desgloses posteriores. |
| KPI / tabla | Escáner IA | `GET /scanner/historial?page=1&limit=100`. | Historial disponible para análisis de lecturas, daños y confianza. |
| KPI / tabla | Operadores y turnos | `GET /auth/turnos` / `GET /scanner/historial?page=1&limit=100`. | Turnos y actividad de escaneo disponibles para análisis; el constructor cuenta operadores por ID. |
| KPI / tabla | Clientes | `GET /cargas`. | Clientes identificados por `clienteId`; nombres no expuestos en este origen. |

`board-data.ts` normaliza respuestas directas y paginadas con `items`. Las fuentes de mantenimientos, aduanas, escáner, turnos y clientes reutilizan endpoints existentes con acceso de Gerente/Admin.

## Definiciones de métricas para paneles ejecutivos

- **Puntualidad**: viajes completados con llegada real menor o igual a la estimada, divididos para todos los viajes completados. La meta es **90 %**; si falta una fecha de llegada en un viaje completado, se omite el indicador en vez de estimarlo.
- **Finanzas**: ingresos, costos y margen se presentan siempre como **estimados**. El margen estimado es ingresos estimados menos costos operativos estimados.
- **Toneladas por mes**: se agrupan por la fecha de salida del viaje, en el mes de Ecuador continental.
