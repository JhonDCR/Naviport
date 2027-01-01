# Contrato de API y Estándares de Comunicación — NaviPort (OceanTrack)

Este documento define los endpoints RESTful vigentes, contratos de datos (DTOs), esquemas de respuesta, validaciones de dominio y códigos de error entre el **Frontend (Ionic/Angular móvil y web)** y el **Backend (NestJS + MongoDB + Redis)**.

---

## 1. Convenciones Globales

- **Base URL**: `http://localhost:3000/api/v1`
- **Swagger UI**: `http://localhost:3000/api/docs`
- **Encabezado de Autenticación**: `Authorization: Bearer <jwt-token>`
- **Health Check**: `GET /health` (público, verifica estado operativo de la API).
- **Envoltorio Estándar de Respuesta**:
  ```typescript
  export interface ApiResponse<T> {
    success: boolean;
    statusCode: number;
    message: string;
    data: T;
    timestamp: string;
  }
  ```

### 1.1 Validación y Códigos de Error Estándar

Todos los cuerpos de petición pasan por `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`. Los parámetros de ruta que corresponden exclusivamente a IDs de MongoDB se validan con `ParseObjectIdPipe` (24 caracteres hexadecimales + `isValidObjectId`).

| Código HTTP | Causas principales en la API |
|---|---|
| `400 Bad Request` | DTO inválido o campos no permitidos; `:id` no es un Mongo ObjectId válido (`Identificador inválido`); `:id` de panel no es UUID válido; puertos de origen y destino iguales; `fechaLlegadaEstimada <= fechaSalida`; índice de evento timeline inválido o fuera de rango; rango de fechas (`desde`/`hasta`) inválido o invertido; cursor de stream inválido; rechazo de cotización con `montoUSD`. |
| `401 Unauthorized` | Token JWT ausente/inválido, sesión revocada en Redis (`sesion:{idUsuario}`), credenciales incorrectas o token de Google inválido/vencido. |
| `403 Forbidden` | Rol insuficiente (`RolesGuard`), cuenta suspendida o intento de un `cliente` de consultar cargas/manifiestos de otro cliente. |
| `404 Not Found` | Entidad no encontrada o referencia foránea inexistente (`clienteId`, `viajeId`, `buqueId`, `origenId`, `destinoId`, panel no perteneciente al administrador, comprobante simulado inexistente). |
| `409 Conflict` | Clave única duplicada (`correo`, `codigoContenedor`, `imo` de buque, `codigo` de viaje — incluye captura de error Mongo `11000`); eliminación bloqueada por integridad referencial (buque/puerto con viajes o viaje con cargas); transición concurrente o estado incompatible en cotizaciones y alertas web. |
| `429 Too Many Requests` | Límite de intentos fallidos de inicio de sesión excedido en Redis (`5` intentos cada `60s`). |
| `503 Service Unavailable` | Inicio de sesión con Google solicitado sin `GOOGLE_CLIENT_ID` configurado en el servidor. |

---

## 2. Endpoints Principales por Módulo

### 2.1 Módulo de Autenticación y Usuarios (`/auth`)

#### `POST /auth/login`
- **Público**: Sí
- **Seguridad (Redis)**: Protección Rate Limiting (`ratelimit:login:{correo}`): máximo 5 intentos cada 60 segundos (`429 Too Many Requests` si se excede).
- **Body**:
  ```typescript
  class LoginDto {
    @IsEmail()
    correo: string;

    @IsString()
    @MinLength(6)
    password: string;
  }
  ```
- **Respuestas**: `200 OK` (`accessToken` + `usuario`), `400`, `401`, `403` (cuenta suspendida), `429`.

#### `POST /auth/google/challenge` y `POST /auth/google`
- **Público**: Sí
- **`POST /auth/google/challenge`**: Genera y almacena un `nonce` de un solo uso en Redis cuando `GOOGLE_CLIENT_ID` está configurado; retorna `{ enabled: { clientId, nonce } | null }`.
- **`POST /auth/google`**: Recibe `{ credential }` (ID token firmado por Google), valida firma, `nonce` y correo verificado, crea la cuenta `cliente` si es nueva e inicia sesión con JWT + Redis.
- **Respuestas (`POST /auth/google`)**: `200 OK`, `400`, `401` (token inválido/vencido), `403` (cuenta suspendida), `409` (correo ya registrado con contraseña local), `503` (Google no configurado).

#### `POST /auth/registro`
- **Público**: Sí
- **Descripción**: Registra un nuevo cliente en la plataforma. Por seguridad contra escalación de privilegios, siempre asigna el rol `cliente` y encripta la contraseña con `bcryptjs`.
- **Respuestas**: `201 Created`, `400`, `409` (correo ya registrado).

#### `POST /auth/logout`
- **Seguridad**: Bearer Token
- **Descripción**: Invalida inmediatamente la clave `sesion:{idUsuario}` en Redis y registra auditoría.

#### `GET /auth/perfil` / `PATCH /auth/perfil` / `PATCH /auth/preferencias` / `PATCH /auth/cambiar-password`
- **Seguridad**: Bearer Token
- **Descripción**: Obtiene o actualiza los datos del perfil (`nombre`, `avatarUrl`, `detallesPerfil`: `empresa`, `ruc`, `direccionLegal`, `telefono`, `horarioTurno`, `turnoActivo`), preferencias (`notificacionesPush`, `modoOscuro`, `idioma`) y cambio seguro de contraseña verificando la actual.

#### `PATCH /auth/turno`, `GET /auth/turnos/mi-historial` y `GET /auth/turnos`
- **Roles permitidos**: `operador`, `admin` (controlar / mi-historial); `gerente`, `admin` (listar todos)
- **Descripción**: Inicia o finaliza el turno operativo creando/cerrando un registro persistente en la colección `turnos` y actualizando `turno:activo:{idOperador}` en Redis.

#### `GET /auth/usuarios`, `POST /auth/usuarios`, `PATCH /auth/usuarios/:id`, `PATCH /auth/usuarios/:id/estado` y `GET /auth/auditoria`
- **Roles permitidos**: `admin`
- **Validación `:id`**: `ParseObjectIdPipe` en `PATCH /auth/usuarios/:id` y `PATCH /auth/usuarios/:id/estado` (`400` si no es ObjectId válido, `404` si no existe).
- **Descripción**: Gestión de usuarios (creación con cualquier rol, edición de perfil/rol y activación/suspensión inmediata revocando `sesion:{idUsuario}` en Redis), además de consulta de logs de auditoría (`?limite=50`, máx. `200`) persistidos en MongoDB (`auditoria_logs`) con respaldo en Redis (`auditoria:eventos`).

---

### 2.2 Módulo de Cargas y Seguimiento (`/cargas` y `/viajes`)

#### `GET /cargas/mis-cargas`
- **Roles permitidos**: `cliente`, `gerente`, `admin`
- **Query Params**: `?estado=en_curso | completados` y `?q=<texto>` (búsqueda por contenedor, buque, viaje o puerto).
- **Respuesta (`200 OK`)**: Lista de cargas asociadas al `clienteId` extraído del token JWT, incluyendo `progreso` (`0` a `1`) y `ultimaPosicion` GeoJSON.

#### `GET /cargas/resumen-cliente`
- **Roles permitidos**: `cliente`, `gerente`, `admin`
- **Descripción**: Métricas rápidas (`totalContenedores`, `enCurso`, `completados`, `toneladasTotales`, `proximoArriboDias`) y `cargaDestacada` para **`Inicio` (Home Cliente)**.

#### `GET /cargas/notificaciones`, `PATCH /cargas/notificaciones/:id/leer` y `PATCH /cargas/notificaciones/leer-todas`
- **Roles permitidos**: `cliente`, `operador`, `gerente`, `admin`
- **Descripción**: Combina notificaciones persistidas en MongoDB (`notificaciones`) con alertas dinámicas de seguimiento (`notif-retraso-*`, `notif-arribo-*`, `notif-ev-*`) y sincroniza el estado `leida` en MongoDB y Redis (`notificaciones:leidas:{idUsuario}`).
- **Nota `:id`**: `PATCH /cargas/notificaciones/:id/leer` acepta tanto ObjectId persistidos como IDs sintéticos de seguimiento; responde `404` si la notificación no pertenece al usuario.

#### `GET /cargas`
- **Roles permitidos**: `admin`, `gerente`, `operador`
- **Query Params**: `?viajeId=`, `?clienteId=`, `?q=`
- **Descripción**: Listado maestro de contenedores poblados con cliente, buque y puertos.

#### `GET /cargas/:id`, `GET /cargas/:id/manifiesto` y `GET /cargas/:id/timeline`
- **Roles permitidos**: `cliente`, `operador`, `gerente`, `admin`
- **Nota `:id`**: Aceptan tanto Mongo ObjectId como código de contenedor (ej. `#CN-9823` o `CN-9823`). Aplican aislamiento estricto por `clienteId` (`403` si pertenece a otro cliente, `404` si no existe).

#### `POST /cargas`, `PATCH /cargas/:id` y `DELETE /cargas/:id`
- **Roles permitidos**: `admin`, `gerente` (`POST`/`PATCH`); `admin` (`DELETE`).
- **Validaciones**:
  - `PATCH /cargas/:id` y `DELETE /cargas/:id` validan `:id` con `ParseObjectIdPipe` (`400`).
  - `POST /cargas` valida existencia de `clienteId` en `usuarios` (`404`), existencia de `viajeId` en `viajes` (`404`) y unicidad de `codigoContenedor` (`409`, incluyendo captura de clave duplicada Mongo `11000`).
  - `PATCH /cargas/:id` valida existencia de nuevo `clienteId`/`viajeId` (`404`), unicidad de código (`409`) y transfiere/recalcula `resumenCarga` (acotado `>= 0`).
  - `DELETE /cargas/:id` descuenta del `resumenCarga` del viaje e invalida `kpi:resumen`.

#### `POST /cargas/:id/eventos` y `PATCH /cargas/:id/eventos/:idx`
- **Roles permitidos**: `operador`, `gerente`, `admin`
- **Descripción**:
  - `POST /cargas/:id/eventos` (acepta ObjectId o código de contenedor) agrega un hito al `historialEventos` y genera notificación al cliente.
  - `PATCH /cargas/:id/eventos/:idx` valida `:id` con `ParseObjectIdPipe` (`400`) y valida `:idx` como entero dentro del rango del arreglo (`400` si es inválido o fuera de rango, `404` si la carga no existe).

#### `GET /viajes`, `GET /viajes/:id`, `POST /viajes`, `PATCH /viajes/:id`, `PATCH /viajes/:id/estado` y `DELETE /viajes/:id`
- **Roles permitidos**:
  - `GET /viajes`, `GET /viajes/:id`: todos los roles autenticados (`GET /viajes/:id` acepta ObjectId o código ej. `V-2026-014`).
  - `POST /viajes`, `PATCH /viajes/:id`: `admin`, `gerente`.
  - `PATCH /viajes/:id/estado`: `operador`, `gerente`, `admin` (acepta ObjectId o código).
  - `DELETE /viajes/:id`: `admin`.
- **Validaciones de dominio e integridad**:
  - `PATCH /viajes/:id` y `DELETE /viajes/:id` validan `:id` con `ParseObjectIdPipe` (`400`).
  - `POST /viajes` y `PATCH /viajes/:id` validan: `origenId !== destinoId` (`400`), `fechaLlegadaEstimada > fechaSalida` (`400`), existencia de `buqueId`, `origenId` y `destinoId` (`404`), y unicidad de `codigo` (`409`).
  - `DELETE /viajes/:id` devuelve `409 Conflict` si el viaje tiene cargas asignadas.
  - Los cambios de estado sincronizan `alertas:activas` en Redis (`viaje_retrasado:{codigo}`) e invalidan `kpi:resumen`.

---

### 2.3 Módulo de Escáner e Inspecciones (`/escaner`)

#### `POST /escaner/inspeccion-optica`
- **Roles permitidos**: `operador`, `admin`
- **Content-Type**: `multipart/form-data` o `application/json` (imagen opcional máx. `5 MB`, formatos `JPEG/PNG/WEBP`).
- **Descripción**: Registra una inspección con código leído por OCR en dispositivo o ingresado manualmente (`viajeId`, `codigoContenedor`, `estadoSello`, `observaciones`, `dañosDetectados`) y guarda la evidencia en `imagenes`.

#### `GET /escaner/historial` y `GET /escaner/resumen-operador`
- **Roles permitidos**: `operador`, `gerente`, `admin`
- **Query Params (`historial`)**: `?estado=ok|sello_roto|averia`, `?soloMios=true|false`, `?page=1&limit=25`.

---

### 2.4 Módulo de Incidentes Operativos (`/incidentes`)

- **`POST /incidentes/reportar`** (`operador`, `admin`): Registra incidente (`multipart/form-data` con foto opcional máx. `5 MB` o `application/json`), invalida `kpi:resumen` y añade alerta a Redis (`alertas:activas`).
- **`GET /incidentes`** (`operador`, `gerente`, `admin`): Lista incidentes con filtro opcional `?estado=abierto|en_revision|resuelto`.
- **`GET /incidentes/:id`** (`operador`, `gerente`, `admin`, `ParseObjectIdPipe`): Detalle poblado con viaje, buque y operador (`400`, `404`).
- **`PATCH /incidentes/:id/estado`** (`gerente`, `admin`, `ParseObjectIdPipe`): Actualiza estado y limpia alertas en Redis si se resuelve (`400`, `404`).
- **`DELETE /incidentes/:id`** (`admin`, `ParseObjectIdPipe`): Elimina el incidente, limpia la alerta Redis si no quedan abiertos en el viaje y registra auditoría (`400`, `404`).

---

### 2.5 Módulo de KPIs y Analítica (`/kpis`)

- **`GET /kpis/resumen`** (`gerente`, `admin`): Caché Redis `kpi:resumen` (TTL `300s`). Entrega puntualidad, toneladas del mes, flota activa, viajes en ruta, incidentes pendientes, serie de 6 meses `toneladasPorMes`, `distribucionEstadoViajes` y `enviosYAlertasRecientes`.
- **`GET /kpis/reportes`** y **`GET /kpis/reportes/exportar-csv`** (`gerente`, `admin`): Query `?periodo=mes|trimestre|anio`. Caché Redis `kpi:reportes:{periodo}` (TTL `300s`).
- **`GET /kpis/reportes/rango`** y **`GET /kpis/reportes/rango/exportar-csv`** (`gerente`, `admin`): Query `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` (días completos en Ecuador continental UTC-5, consulta directa a MongoDB sin caché de periodos predefinidos). Devuelve `400 Bad Request` si falta una fecha, el formato es inválido o el rango está invertido.
- **`GET /kpis/alertas-activas`** y **`DELETE /kpis/alertas-activas/:id`** (`gerente`, `admin`): Consulta y resuelve alertas del Set de Redis `alertas:activas` (`:id` corresponde a la clave Redis ej. `viaje_retrasado:V-2026-014`, no a un ObjectId).

---

### 2.6 Módulo de Flota, Puertos y Mantenimientos (`/buques`, `/puertos`, `/mantenimientos`)

- **Buques**:
  - `GET /buques` (`?q=`, `?estado=todos|en_ruta|en_puerto|retraso|mantenimiento|activo|inactivo`, `?page=`, `?limit=`), `GET /buques/resumen-flota`, `GET /buques/exportar-csv`.
  - `POST /buques` (`admin`): `409 Conflict` si el `imo` ya existe (captura clave duplicada Mongo `11000`).
  - `PATCH /buques/:id` (`gerente`, `admin`, `ParseObjectIdPipe`): `400`, `404`, `409 Conflict` si el nuevo `imo` está duplicado.
  - `PATCH /buques/:id/estado` (`gerente`, `admin`, `ParseObjectIdPipe`): `400`, `404`.
  - `DELETE /buques/:id` (`admin`, `ParseObjectIdPipe`): `400`, `404`, `409 Conflict` si tiene viajes asociados.
- **Puertos**:
  - `GET /puertos`, `POST /puertos` (`admin`).
  - `PATCH /puertos/:id` (`admin`, `ParseObjectIdPipe`): `400`, `404`.
  - `DELETE /puertos/:id` (`admin`, `ParseObjectIdPipe`): `400`, `404`, `409 Conflict` si está vinculado a viajes registrados.
- **Mantenimientos**:
  - `GET /mantenimientos` (`gerente`, `admin`).
  - `POST /mantenimientos` (`admin`): Valida que `buqueId` exista en `buques` (`404 Not Found`); si `fechaProgramada` ya venció, registra `mantenimiento_vencido:{imo}` en Redis.
  - `PATCH /mantenimientos/:id` (`gerente`, `admin`, `ParseObjectIdPipe`): Edita mantenimiento y sincroniza alerta Redis (`400`, `404`).
  - `PATCH /mantenimientos/:id/estado` (`gerente`, `admin`, `ParseObjectIdPipe`): Actualiza estado y limpia alerta vencida al completar (`400`, `404`).
  - `DELETE /mantenimientos/:id` (`admin`, `ParseObjectIdPipe`): Elimina registro y limpia alerta Redis (`400`, `404`).

---

### Confirmación de contraseña (Administración)

- **`POST /auth/confirmar-password`** (`admin`): `{ password }`. Vale 15 minutos para esa sesión. Incorrecta: `400`; más de cinco intentos por minuto: `429`.
- **`PATCH /auth/confirmacion-cambios`** (`admin`): `{ activa, password }`. Enciende o apaga la opción (`preferencias.confirmarCambios`, apagada de entrada). Sin la contraseña correcta: `400`. `PATCH /auth/preferencias` no la admite.
- Con la opción activa, pasados 15 minutos desde que entró o confirmó, todo cambio de Administración en viajes, buques, puertos, mantenimientos, cargas, usuarios, incidentes, puntos del mapa, decisiones de cotizaciones y publicación de tableros responde **`428`** hasta confirmar. Gerencia, Cliente y Operador no cambian.

### 2.7 Módulo de Soporte Técnico y Asistencia (`/soporte`)

- **`POST /soporte`** (`cliente`, `operador`, `gerente`, `admin`): Crea un ticket en `tickets_soporte` (`agente_aduanas`, `supervisor`, `fallo_app`, `consulta_general`).
- **`GET /soporte/mis-tickets`** (todos los roles): Devuelve los tickets enviados por el usuario autenticado.
- **`GET /soporte`** (`gerente`, `admin`): Lista tickets con filtros `?estado=` y `?tipo=`.
- **`GET /soporte/:id`** (todos los roles): Conversación de un ticket. Cliente y operador solo ven los suyos (`404`).
- **`POST /soporte/:id/mensajes`** (todos los roles): `{ texto }` (1 a 1000 caracteres). Agrega un mensaje al chat y avisa a la otra parte. Si escribe el equipo, un ticket abierto pasa a `en_proceso`; si el solicitante escribe en uno resuelto, vuelve a `abierto`. Cerrado: `409`.
- **`PATCH /soporte/:id/estado`** (`gerente`, `admin`): `{ estado }` (`en_proceso`, `resuelto`, `cerrado`) sin enviar mensaje.
- **`PATCH /soporte/:id/responder`** (`gerente`, `admin`, `ParseObjectIdPipe`): Responde y actualiza estado del ticket notificando al solicitante (`400`, `404`).

---

### 2.8 Módulo de Cotizaciones Web (`/cotizaciones`)

- **`POST /cotizaciones`** (`cliente`): Crea solicitud pendiente (`origen`, `destino`, `tipo`: `seco|refrigerado|especial`, `cantidad`: `1..500`, `detalle?`). Devuelve `400` si origen y destino son iguales.
- **`GET /cotizaciones/mias`** (`cliente`): Lista hasta 100 solicitudes propias ordenadas por creación.
- **`PATCH /cotizaciones/:id/aceptar`** (`cliente`, `ParseObjectIdPipe`): Acepta una cotización aprobada (`400`, `404`, `409` si no está aprobada).
- **`POST /cotizaciones/:id/pago-simulado`** (`cliente`, `ParseObjectIdPipe`): Registra `{ resultado: "aprobado" | "rechazado" }` exclusivamente simulado (sin datos de tarjeta; idempotente cuando ya fue aprobado). Respuestas: `201`, `400`, `404`, `409`.
- **`GET /cotizaciones/:id/comprobante-simulado`** (`cliente`, `ParseObjectIdPipe`): Devuelve el comprobante académico si el pago simulado fue aprobado (`400`, `404`).
- **`GET /cotizaciones`** (`admin`): Bandeja de hasta 100 solicitudes pendientes y 100 decididas.
- **`PATCH /cotizaciones/:id/decision`** (`admin`, `ParseObjectIdPipe`): Aprueba (requiere `montoUSD`) o rechaza (prohíbe `montoUSD` -> `400`). Transición atómica desde `pendiente` (`404`, `409` si ya existe otra decisión).

---

### 2.9 Módulo de Paneles Analíticos Web (`/paneles`)

- **`GET /paneles/borradores`** (`admin`): Obtiene `{ boards, active, publications }` del administrador autenticado; `publications` es `[{ board, recipient }]` con la última instantánea publicada de cada tablero (ID del gerente o `*`).
- **`PUT /paneles/borradores`** (`admin`): Guarda hasta 30 paneles y 40 widgets por panel con IDs UUID y validación de compatibilidad widget-métrica (`400`).
- **`PUT /paneles/:id/publicacion`** (`admin`, `ParseUUIDPipe`): Publica un panel (por UUID) a un correo de gerente activo o `*` (`400` UUID o destinatario inválido, `404` si el panel no existe en la cuenta).
- **`GET /paneles/asignados`** (`gerente`): Obtiene los paneles publicados para el gerente autenticado o para todos (`*`).

---

### 2.10 Módulo de Alertas Operativas Web (`/alertas-web`)

- **`GET /alertas-web`** (`gerente`): Proyecta el stream de Redis y lista hasta 200 alertas persistidas en `alertas_web` con su historial de transiciones.
- **`GET /alertas-web/eventos`** (`gerente`): Query opcional `?desde=<cursor>` (`<ms>-<seq>`). Devuelve `{ events, cursor }` (`400` si el cursor tiene formato inválido).
- **`PATCH /alertas-web/:id/estado`** (`gerente`, `ParseObjectIdPipe`): Transiciona `nueva -> en_atencion -> resuelta` con control optimista (`400` ID o estado inválido, `409` si la alerta cambió de estado o ya no existe).

### 2.11 Módulo Geoespacial: flota e historial (`/geo`)

Lo demás de `/geo` (puntos, geocercas y eventos) se describe en [GEODATABASE.md](GEODATABASE.md).

- **`GET /geo/panorama`** (`gerente`, `admin`): Todo el mapa en una consulta (caché de 15 s): `{ generado, resumen, viajes, puertos }`. Cada viaje trae ruta, posición (`origen`: `reportada`, `calculada`, `horario` o `puerto`), llegada calculada, diferencia con lo previsto, carga e incidentes abiertos.
- **`GET /geo/clima`** (`gerente`, `admin`): Olas y viento en la ruta de cada buque (caché de 30 min). Si el servicio externo falla responde 200 con `disponible: false`.
- Retirados: `GET /geo/calor`, `POST /geo/eventos` y `DELETE /geo/flota`. Los eventos de buques ahora los registra el servidor.
- **`GET /geo/flota`** (`gerente`, `admin`): Devuelve la última posición en vivo de cada viaje. Sin parámetros responde igual que antes. Tiene dos filtros opcionales:
  - `?bbox=w,s,e,n` deja solo los buques dentro del encuadre. Con oeste mayor que este, el encuadre cruza el antimeridiano. Si está fuera de rango, responde `400`.
  - `?desde=<ISO>` deja solo las posiciones actualizadas después de esa fecha, para consultas incrementales.
- **`PUT /geo/flota/:viajeId/posicion`** (`gerente`, `admin`, `operador`): Guarda la posición en Redis.
  - Además, guarda como mucho un punto por minuto y viaje en la serie temporal `posiciones`.
  - Si la posición viene de telemetría real (sin `simulado: true`) y el viaje existe, también actualiza `viajes.ultimaPosicion` con `fuente: 'telemetria'`.
- **`GET /geo/flota/:viajeId/historial`** (`gerente`, `admin`): Acepta `?desde=&hasta=&limite=`, con un `limite` de 1 a 2000 (500 por defecto). Devuelve `{ viajeId, puntos: [{ lng, lat, rumbo, velocidadNudos, fuente, registradaEn }], linea }`.
  - `puntos` va en orden cronológico; con `limite`, son los más recientes.
  - `linea` es un GeoJSON `LineString`, o `null` si hay menos de dos puntos.
  - Responde `400` si el identificador no es válido o si `desde` es posterior a `hasta`.

### 2.12 Módulo de Notificaciones Push (`/notificaciones-push`)

Lo puede usar cualquier rol autenticado. El proveedor por defecto está desactivado. Ver [MOVIL-PERMISOS.md](MOVIL-PERMISOS.md).

- **`GET /notificaciones-push/estado`**: Devuelve `{ proveedor, activo, preferenciaActiva, dispositivos: [{ plataforma, registradoEn }] }`. Nunca expone los tokens.
- **`POST /notificaciones-push/dispositivos`**: Recibe `{ token, plataforma: 'android' | 'ios' | 'web' }` y responde `201` con el estado.
  - Si el token estaba registrado en otra cuenta, se quita de allí.
  - Se conservan los 5 tokens más recientes por cuenta.
  - Responde `400` si el token o la plataforma no son válidos.
- **`DELETE /notificaciones-push/dispositivos`**: Recibe `{ token }` y lo da de baja. La app debe llamarlo antes de cerrar sesión.
- Cada documento nuevo en `notificaciones` se envía como push:
  - a su `usuarioId` o, si no tiene, a todas las cuentas de su `rolDestino`;
  - solo a cuentas activas con `preferencias.notificacionesPush`;
  - con `datos.tipo`, `datos.notificacionId` y, si los hay, `datos.codigoContenedor` y `datos.referenciaId`.
