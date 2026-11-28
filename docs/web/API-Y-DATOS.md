# API y datos de la web

## Constructor y visor: publicación temporal (28-11-2026)

No hay colecciones/endpoints de paneles, widgets ni asignaciones en el contrato ni en el plan MongoDB. El cambio mínimo propuesto al equipo backend es un módulo `backend_navi/src/paneles/` (controlador, servicio y DTOs), un esquema `database/schemas/panel.schema.ts` y su registro en el módulo de aplicación. Debe persistir propietario, widgets/configuración/disposición, versión publicada y destinatarios; autorizar escritura Admin y consulta Gerente por asignación. No se modificó backend.

Alternativa temporal aprobada: borradores por cuenta y publicaciones como instantáneas en `naviport.published-boards.v1`. Admin asigna a un correo de Gerencia o `*` (todos). Gerente lee solo publicaciones coincidentes, nunca los borradores. El constructor inicializa una sola vez «Resumen de operación» para todos con configuración de ejemplo y viajes reales de `GET /viajes`; no inventa mediciones. Las posiciones del mapa proceden de `ultimaPosicion.coordinates` (longitud, latitud); no hay seguimiento en vivo. Leaflet se carga bajo demanda y usa teselas de OpenStreetMap, que requieren conexión externa.

Limitaciones: la asignación local sirve para evaluación en el mismo navegador/origen, no constituye autorización de servidor y puede editarse desde herramientas del navegador. No sincroniza equipos. La API sigue autorizando los datos por sesión/rol. No guardar secretos ni tokens en publicaciones. Sustituir esta alternativa por persistencia y autorización de servidor antes de producción. Un cambio de borrador no modifica la instantánea hasta publicar otra vez.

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

## Endpoints existentes aún no conectados por la web

| Método y ruta | Contrato disponible |
|---|---|
| `GET /auth/auditoria` | Auditoría para Admin; forma del registro, filtros y paginación **(por confirmar)**. |
| `GET /buques/resumen-flota`, `GET /mantenimientos` | Totales y mantenimientos disponibles para ampliar las vistas operativas. |
| `GET /cargas` | Listado maestro para Gerente/Admin, con filtros documentados. |

La pantalla de reportes para Admin y Gerencia consume `GET /kpis/reportes` para indicadores, evolución mensual y carga por ruta; el CSV se solicita a `GET /kpis/reportes/exportar-csv`. La serie mensual del backend presenta seis meses, independiente del filtro `periodo`. La puntualidad mensual no se representa porque falta el tamaño de muestra por mes; la tarjeta de puntualidad solo se muestra cuando el periodo contiene viajes. PDF y Excel se generan localmente a partir del reporte autenticado.

## Endpoints que faltan o requieren contrato

- **Paneles y widgets:** no se encontró API para guardar/leer paneles, configuración, disposición ni varios tableros por cuenta.
- **Asignación:** no se encontró API para que Admin asigne paneles a Gerentes ni para que Gerente liste/consulte solo sus asignaciones.
- **Notificaciones de Gerencia:** no se encontró un contrato verificado de entrega push, cursor o lectura/dismiss. La web sondea el resumen existente; para entrega garantizada, backend debe definir un endpoint de notificaciones o eventos con cursor.
- **Reportes:** Datos y CSV ya están conectados en Admin y Gerencia. No se encontraron rutas PDF/Excel; confirmar si esas exportaciones serán cliente o servidor. Soporte de rango arbitrario `desde/hasta` en vez de `periodo` **(por confirmar)**.
- **Auditoría:** `GET /auth/auditoria` existe; la web no lo consume. Registro de asignaciones de panel y filtros por acción/usuario **(por confirmar)**.

No se inventan rutas futuras: backend debe definir métodos, autorización, DTOs y respuestas antes de integrarlas.

El constructor conserva borradores por ID de cuenta en este navegador y migra claves anteriores basadas en correo. El visor carga las instantáneas publicadas y asignadas mediante la alternativa local descrita al inicio; la integración de servidor sigue pendiente.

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
