# API y datos de la web

## Paneles web en MongoDB (28-11-2026)

La colección `paneles_web` guarda un espacio por administrador, identificado por el ID de su sesión. Guarda la disposición y configuración de widgets, y una instantánea por panel publicado. El ejemplo «Resumen de operación» se crea una sola vez y usa datos de `GET /viajes`. Los endpoints existentes conservan su contrato.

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

## Endpoints que usa actualmente `app/web`

| Método y ruta | Uso web | Datos devueltos |
|---|---|---|
| `POST /auth/login` | Acceso | `data.accessToken` y `data.usuario` (`id`, `nombre`, `correo`, `rol`, perfil). |
| `POST /auth/registro` | Registro de cliente | Cuenta cliente; forma exacta de respuesta **(por confirmar)**. |
| `POST /auth/google/challenge`, `POST /auth/google` | Acceso Google | El frontend envía `credential`; contrato de respuesta **(por confirmar)**. |
| `POST /auth/logout` | Cierre de sesión | Invalida sesión; forma exacta de respuesta **(por confirmar)**. |
| `GET /auth/perfil` | Guardias de Cliente, Administrador y Gerencia | Perfil y rol; los guards comprueban `data.rol`. |
| `GET /cargas/resumen-cliente` | Resumen del Cliente | `totalContenedores`, `enCurso`, `completados`, `cargaDestacada`. |
| `GET /cargas/mis-cargas` | Mis envíos | Cargas del cliente: código, tipo, peso y datos de viaje/arribo. |
| `GET /cargas/:id` | Detalle del envío | Datos técnicos del contenedor; estructura completa **(por confirmar)**. |
| `GET /cargas/notificaciones` | Notificaciones del Cliente | Avisos persistidos; forma exacta de cada aviso **(por confirmar)**. |
| `PATCH /cargas/notificaciones/:id/leer` | Marcar aviso leído | Actualiza lectura; cuerpo/respuesta **(por confirmar)**. |
| `GET /kpis/resumen` | Resumen actual de Gerencia | Incluye `toneladasPorMes`, `distribucionEstadoViajes`, KPIs y avisos recientes. |
| `GET /kpis/reportes?periodo=mes|trimestre|anio` | Reportes de Admin y Gerencia | KPIs financieros, puntualidad, viajes completados, `evolucionIngresos` y `cargaPorRuta`. |
| `GET /kpis/reportes/exportar-csv?periodo=mes|trimestre|anio` | Descarga de reportes | `filename`, `mimeType`, `totalRegistros` y `csvContent`. |
| `GET /viajes` | Viajes de Admin, Resumen de Gerencia y widgets del constructor | Lista con estado, fechas, carga, buque, origen/destino y posición. |
| `GET /buques` | Directorio de Admin y Flota de Gerencia | Lista con IMO, capacidad, estado operativo y capitán. Ambos roles verificados. |
| `GET /puertos` | Terminales de Admin | Lista con nombre, ciudad y país. |
| `GET /auth/usuarios` | Usuarios de Admin | Lista con nombre, correo, rol y estado activo. La API devuelve 403 para Gerencia. |
| `GET /kpis/alertas-activas` | Alertas de Gerencia | Lista de alertas con ID, tipo y referencia. |

`GET /cargas/:id/timeline` y `PATCH /cargas/notificaciones/leer-todas` existen en el contrato/backend, pero no se encontró llamada desde `app/web`.

La notificación flotante de Gerencia consulta `GET /kpis/resumen` cada 30 segundos y detecta nuevas entradas `alerta_incidente` en `enviosYAlertasRecientes`; el primer resultado solo presenta el incidente reciente y no emite sonido. No se verificó un contrato push ni un cursor de lectura, así que una alerta que salga de la ventana de eventos entre consultas podría no detectarse. La vista Alertas consulta alertas operativas activas. El aviso flotante consulta incidentes recientes del resumen.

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
| `GET /auth/auditoria` | Auditoría para Admin; forma del registro, filtros y paginación **(por confirmar)**. |
| `GET /buques/resumen-flota`, `GET /mantenimientos` | Totales y mantenimientos disponibles para ampliar las vistas operativas. |
| `GET /cargas` | Listado maestro para Gerente/Admin, con filtros documentados. |

La pantalla de reportes para Admin y Gerencia consume `GET /kpis/reportes` para indicadores, evolución mensual y carga por ruta; el CSV se solicita a `GET /kpis/reportes/exportar-csv`. La serie mensual del backend presenta seis meses, independiente del filtro `periodo`. La puntualidad mensual no se representa porque falta el tamaño de muestra por mes; la tarjeta de puntualidad solo se muestra cuando el periodo contiene viajes. PDF y Excel se generan localmente a partir del reporte autenticado.

## Endpoints que faltan o requieren contrato

- **Notificaciones de Gerencia:** no se encontró un contrato verificado de entrega push, cursor o lectura/dismiss. La web sondea el resumen existente; para entrega garantizada, backend debe definir un endpoint de notificaciones o eventos con cursor.
- **Reportes:** Datos y CSV ya están conectados en Admin y Gerencia. No se encontraron rutas PDF/Excel; confirmar si esas exportaciones serán cliente o servidor. Soporte de rango arbitrario `desde/hasta` en vez de `periodo` **(por confirmar)**.
- **Auditoría:** `GET /auth/auditoria` existe; la web no lo consume. Registro de asignaciones de panel y filtros por acción/usuario **(por confirmar)**.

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
| KPI / tabla | Flota | `GET /buques/resumen-flota` / `GET /buques`. | Listado conectado en los dos roles. KPIs de resumen de flota pendientes. |
