# Geodatabase de NaviPort: auditoría y plan

Estado: 21 de diciembre de 2026. Alcance: `frontend_navi` (web y móvil) y `backend_navi`. La **sección 4.0** resume lo que ya está en código (P1 y la base de P2/P3); el resto de la sección 4 es el plan pendiente.

## 1. Contrato geográfico (vale para web, móvil y API)

| Aspecto | Regla |
|---|---|
| CRS | WGS84 (EPSG:4326). Orden GeoJSON `[lng, lat]`, nunca `[lat, lng]`. |
| Rangos | lng ∈ [-180, 180], lat ∈ [-90, 90]. Fuera de rango se **descarta**, no se corrige. |
| Antimeridiano | En memoria, las rutas transpacíficas usan longitudes «desenvueltas» (> 180) para no cortar la línea. A la API siempre se envía la longitud envuelta (`envolver`). |
| Precisión al enviar | 6 decimales (~11 cm). |
| Distancias | Esfera de radio 6371,0088 km (la de Turf). Para rutas marítimas globales es suficiente; no sustituye a una geodésica WGS84 para medición legal. |
| Rutas | Inmutables. Los índices se guardan por identidad del arreglo; cambiar una ruta = crear otro arreglo. |

Implementación: `src/app/shared/geo/coordenadas.ts` (lectura validada, rangos, redondeo) y `src/app/shared/geo/rutas-maritimas.ts` (rutas, índice, posición, tramos). Ambos los usan la web y la app móvil; la regla de lint impide que `movil/` importe de `web/`.

## 2. Qué hay hoy (inventario)

| Pieza | Dónde | Notas |
|---|---|---|
| Geovisor web (MapLibre + Turf) | `web/shared/geo/geo-mapa.page.ts`, que coordina una pieza por responsabilidad (ver [ARQUITECTURA-WEB.md](web/ARQUITECTURA-WEB.md#mapa-geoespacial)) | Flota, puntos, geocercas circulares y poligonales, corredor ±50 km, historial de posiciones, dibujo, medición, mapa de calor, simulación hasta 1.500 buques virtuales. |
| Cliente de la API geo | `web/shared/geo/geo.service.ts` | Respaldo local sin conexión (`localStorage`: `naviport.geo.local-points`) y flota demo. |
| Matemática geo | `web/shared/geo/geo-math.ts`, `geo-dibujo.ts`, `geo-calor.ts`, `geo-carga.ts` | Funciones puras. |
| Mapa del detalle (móvil) | `movil/cliente/detalle-pedido/ruta-mapa.component.ts` | Solo se dibuja si el par de puertos tiene ruta de referencia. Flechas de sentido en el tramo pendiente, base gris oscura en modo oscuro y etiqueta «Última posición reportada» / «Posición estimada por el avance». |
| Rutas de referencia | `shared/geo/rutas-maritimas.ts` | **Dos rutas fijas en el código** (Shanghái↔Guayaquil, Miami↔Guayaquil), reconocidas por el nombre del puerto. |
| API | `geo/puntos`, `geo/puntos/cercanos`, `geo/flota` (con `bbox` y `desde`), `geo/flota/:viajeId/historial`, `geo/eventos`, `geo/calor`, `puertos`, `viajes`, `cargas` | `$nearSphere` ya existe en `puntos/cercanos`. |
| Esquemas | `puertos.ubicacion` (2dsphere), `geo_puntos.ubicacion` (2dsphere), `viajes.ultimaPosicion`, `geo_eventos.ubicacion` | Ver hallazgos. |
| Posiciones en vivo | Redis, hash `geo:flota:posiciones` | Solo la última posición, vigente 15 min (ver 4.0). |
| Historial de posiciones | MongoDB, serie temporal `posiciones` | Un punto por minuto y viaje, retención de 1 año (ver 4.0). |

## 3. Hallazgos y qué se hizo en el cliente

### 3.1 Resuelto en el repo

1. **Recalculo de rutas en cada paso (rendimiento).** `posicionEn` y `tramos` reconstruían la línea y medían toda su longitud en cada llamada, por buque y por paso de simulación; además `posicionEn` hacía tres `along` (cada uno O(n)). Ahora la ruta se indexa una vez (kilómetros acumulados por vértice), el tramo se halla por búsqueda binaria y solo se hace una operación geodésica. Los vértices originales se reutilizan en las estelas. Resultado idéntico a Turf (< 1 m, probado) y **3,1× más rápido** en el banco (50 buques × 200 pasos, ruta de 11 vértices; con rutas más densas la ventaja crece).
2. **Geocercas evaluadas con la fórmula completa para todos los buques.** `dentroDeGeocerca` descarta antes por diferencia de latitud (exacto: la distancia sobre la esfera nunca es menor). `dentroDeZona` reutiliza el polígono construido y descarta por rango de latitud. Probado contra la distancia completa con 1.600 casos.
3. **Parseo de coordenadas duplicado y sin validar.** La web y el móvil tenían lectores distintos que aceptaban cualquier número (incluida una latitud de 200° o un par invertido). Ahora ambos usan `leerCoordenada`. También se validan `lat/lng` de `geo_puntos` y los vértices de las zonas poligonales.
4. **Ruido en las posiciones enviadas.** `reportarPosicion` redondea a 6 decimales.
5. **Geovisor: la barra de simulación tapaba el botón «Capas» y la atribución de OpenStreetMap** (la licencia exige mantenerla visible). La barra sube a 64 px y se centra con márgenes; si el escenario es estrecho pasa a dos filas.
6. **Dependencia no declarada:** `@turf/destination` se importaba de forma transitiva; ahora está en `package.json`.

### 3.2 No se cambió en el cliente (y por qué)

- **Caché local de posiciones en el móvil: no se añadió.** Una posición guardada sería un dato de la cuenta en `localStorage`; la política de sesión de la app exige que cerrar sesión (o pasar de web a móvil) no deje rastro de usuario. Si se quiere uso sin conexión, debe guardarse **cifrada por sesión y borrarse en `clearSession()`** (ver 4.6).
- **Mosaicos del mapa sin conexión:** el mapa móvil usa mosaicos raster de OpenStreetMap por red. Sin conexión se ve la ruta sobre fondo liso. El uso masivo de `tile.openstreetmap.org` por una app publicada incumple su política de uso; para producción hace falta un proveedor propio o con contrato (ver 4.7).
- **Rutas para pares de puertos desconocidos:** el móvil recibe el nombre del puerto pero no sus coordenadas, así que no puede trazar una ortodrómica. El mapa se oculta y se muestra la ilustración. Se resuelve en backend (4.3 y 4.5), no con más datos fijos en el cliente.
- **Obsolescencia:** desde P1 `ultimaPosicion` trae `timestamp` y `fuente` (4.0). El geovisor web ya muestra la fuente y la hora de la posición y marca las no reales (simulada, estimada por horario, demostración); el móvil distingue posición reportada de estimada. Falta marcar como desactualizada una posición de más de N horas.

## 4. Plan técnico para backend / base de datos

Prioridad: P1 corrige datos incorrectos o consultas lentas; P2 mejora el modelo; P3 es mejora operativa.

### 4.0 Estado de P1 (resuelto en código, 21-12-2026)

| Punto | Estado | Dónde |
|---|---|---|
| 4.2 Validación de `GeoPoint` y anillos | ✅ Hecho. DTO (`@IsLngLat()` en `coordenadas` de viajes y puertos; `AnilloPoligono` en zonas) **y** esquema Mongoose (validador en `GeoPoint.coordinates`, `PosicionViaje.coordinates` y `ZonaGeo.coordinates`). Anillo: 4–201 pares, cerrado, ≥ 3 vértices distintos. | `backend_navi/src/common/geo/wgs84.ts` |
| 4.1 Posición con metadatos e índice | ✅ Hecho. `viajes.ultimaPosicion` es `PosicionViaje`: `type`, `coordinates` y, opcionales, `timestamp`, `rumbo` (0–360), `velocidad` (nudos, 0–60) y `fuente` (`inicial` \| `manual` \| `telemetria` \| `simulador`). Índice nuevo `{ ultimaPosicion: '2dsphere' }`. | `database/schemas/viaje.schema.ts`, `posicionDeViaje()` en `tracking.service.ts` |
| 4.4 (parte) Redis sin buques fantasma | ✅ Hecho. Vigencia de 15 min por posición (`POSICION_FLOTA_VIGENCIA_S = 900`) y TTL de 1 h de la clave (`POSICION_FLOTA_CLAVE_TTL_S = 3600`). | `redis/redis.service.ts` |
| 4.4 Historial de posiciones | ✅ Hecho. Colección de series temporales `posiciones` (`timeField: registradaEn`, `metaField: viajeId`, granularidad minutos, TTL 1 año). `PUT /geo/flota/:viajeId/posicion` guarda como mucho un punto por minuto y viaje; con telemetría real (`simulado` ausente) y un viaje existente persiste además `viajes.ultimaPosicion` con `fuente: 'telemetria'`. `GET /geo/flota/:viajeId/historial?desde=&hasta=&limite=` (Gerencia/Admin) devuelve los puntos y la estela GeoJSON `LineString`. | `modules/geo/historial-posiciones.service.ts`, `posicion-historica.schema.ts` |
| 4.8 (parte) Flota por encuadre | ✅ Hecho. `GET /geo/flota?bbox=w,s,e,n&desde=<ISO>`: sin parámetros responde igual que antes; `bbox` admite encuadres que cruzan el antimeridiano (oeste > este); `desde` devuelve solo lo actualizado después (consulta incremental). Falta `ETag`. | `modules/geo/flota-filtro.ts` |
| Push (FCM) — contrato | ✅ Base lista. `POST/DELETE /notificaciones-push/dispositivos` y `GET /notificaciones-push/estado`; tokens en `usuarios.dispositivosPush` (ocultos en el perfil, máx. 5, un token por equipo). Toda notificación nueva de `notificaciones` sale como push a su usuario o rol si la cuenta está activa y tiene `preferencias.notificacionesPush`. El proveedor por defecto está **desactivado**: falta implementar `ProveedorPush` con FCM y registrar el token desde la app. | `modules/push/`, `docs/MOVIL-PERMISOS.md` |
| 4.3 Una fuente de verdad para puertos | ✅ Hecho (sin romper contratos). `puertos` gana `codigo` UN/LOCODE (opcional, único si existe) y es la verdad de identidad y coordenadas; `geo_puntos` tipo `puerto` es la capa del mapa y se enlaza por `codigo`. | `modules/geo/puertos-geo.service.ts` |

**Decisiones que conviene conocer**

- **Nombres de campos.** El plan original proponía `registradaEn`/`recibidaEn`; se implementó `timestamp` (hora de la toma) porque es el nombre acordado con el equipo. La hora de recepción queda en `updatedAt` del viaje. `velocidad` convive con el campo histórico `viajes.velocidadNudos`, que no se tocó para no romper al frontend.
- **Compatibilidad.** Los metadatos son opcionales: los viajes existentes siguen siendo válidos y el frontend, que solo lee `type` y `coordinates`, no cambia. Una velocidad imposible (> 60 nudos) se omite en vez de rechazar el cambio de posición.
- **Por qué 15 min y no un TTL por campo.** Un Hash de Redis no tiene TTL por campo (salvo `HEXPIRE` de Redis 7.4, que no se puede dar por hecho). Cada lectura descarta **y borra** (`HDEL`) las posiciones con más de 15 min o sin `actualizado`; si nadie escribe en 1 h, Redis borra la clave entera. 15 min cubre de sobra el ritmo del simulador y de un reporte AIS de buque en navegación (segundos a pocos minutos) sin dejar un buque detenido «en vivo».
- **Sincronización de puertos.** Al arrancar, `GeoService` llama a `PuertosGeoService.sincronizarTodos()`: asigna el UN/LOCODE a los puertos conocidos que no lo tenían (Shanghái `CNSHA`, Miami `USMIA`, Guayaquil `ECGYE`, solo si el código está libre), crea el punto del mapa de cada puerto con código y alinea sus coordenadas. Editar un puerto en Flota mueve su punto; mover un punto de tipo `puerto` en el geovisor actualiza el puerto. La geocerca, las notas, la imagen y la zona siguen en `geo_puntos`. Todo es *best-effort*: un fallo se registra y no rompe la operación principal.
- **Duplicados.** Un UN/LOCODE repetido en `puertos` devuelve 409 («Ya existe un puerto con el código …»), no un 500.

**Migraciones e índices nuevos** (los crea Mongoose al arrancar con `autoIndex`; en producción conviene crearlos antes del despliegue):

```js
db.viajes.createIndex({ ultimaPosicion: '2dsphere' })
db.puertos.createIndex({ codigo: 1 }, { unique: true, partialFilterExpression: { codigo: { $type: 'string' } } })
db.geo_puntos.createIndex({ codigo: 1 }, { partialFilterExpression: { codigo: { $type: 'string' } } })
// P2: la serie temporal se crea sola al arrancar si no existe (no se puede convertir una colección normal).
db.createCollection('posiciones', { timeseries: { timeField: 'registradaEn', metaField: 'viajeId', granularity: 'minutes' }, expireAfterSeconds: 31536000 })
db.posiciones.createIndex({ viajeId: 1, registradaEn: -1 })
db.usuarios.createIndex({ 'dispositivosPush.token': 1 }, { sparse: true })
```

Antes de crear el índice `2dsphere` de `viajes`, comprobar que no haya coordenadas inválidas (el índice falla si alguna lo es):

```js
db.viajes.find({ $or: [
  { 'ultimaPosicion.coordinates.0': { $not: { $gte: -180, $lte: 180 } } },
  { 'ultimaPosicion.coordinates.1': { $not: { $gte: -90, $lte: 90 } } },
] }, { codigo: 1, ultimaPosicion: 1 })
```

**Queda pendiente de P1** (pequeño): autointersección y orientación RFC 7946 de los anillos; cotizaciones con `origenPuertoId`/`destinoPuertoId` en lugar de texto libre; índice `{ estado: 1, 'ultimaPosicion.timestamp': -1 }` cuando haya consultas por antigüedad.

**Pendiente P2/P3**: `GET /viajes/:id/ruta` para cualquier par de puertos (4.5), índices y paginación de `geo_eventos` (4.6), geocercas evaluadas en servidor (4.7), `ETag` en `GET /geo/flota` (4.8), y el envío real de push: proveedor FCM en el backend y `@capacitor/push-notifications` con `google-services.json` en la app (requiere proyecto de Firebase y un Android físico para probar). La colección `posiciones` se suma a las 15 de AGENTS.md (como ya lo hacían `geo_puntos` y `geo_eventos`).

### 4.1 [P1 · hecho, ver 4.0] Posición con tiempo y calidad: `viajes.ultimaPosicion`
Plan original (antes era `GeoPoint` sin timestamp, rumbo ni velocidad). Propuesta:

```ts
ultimaPosicion: {
  type: 'Point', coordinates: [lng, lat],   // validar longitud 2 y rangos
  registradaEn: Date,                       // hora del dispositivo/AIS
  recibidaEn: Date,                         // hora del servidor
  rumbo?: number, velocidadNudos?: number,
  fuente: 'ais' | 'manual' | 'simulado'
}
```
Índice: `{ 'ultimaPosicion': '2dsphere' }` y `{ estado: 1, 'ultimaPosicion.registradaEn': -1 }`. El `GET /cargas/mis-cargas` y `/cargas/:id` deben devolver `registradaEn` para que el cliente muestre «posición de hace X» y la marque como desactualizada pasadas N horas.

### 4.2 [P1 · hecho, ver 4.0] Validación del tipo `GeoPoint`
`coordinates: [Number]` acepta cualquier longitud y rango. Añadir validador (`length === 2`, lng/lat en rango) en el esquema compartido `GeoPoint` y en el DTO. Validar también anillos de `zona`: cerrado (primer = último vértice), ≥ 4 posiciones, sin autointersección, orientación derecha (RFC 7946).

### 4.3 [P1 · hecho, ver 4.0; cotizaciones pendiente] Una sola fuente de verdad para puertos
Hay dos: `puertos` (catálogo) y `geo_puntos` con `tipo: 'puerto'` (con `codigo` UN/LOCODE y geocerca). Unificar: `puertos` gana `codigo` (UN/LOCODE, único) y `geocerca`; `geo_puntos` solo guarda puntos que no son puertos, o referencia a `puertoId`. Las cotizaciones (`cotizaciones_web.origen/destino`) son **texto libre**: pasar a `origenPuertoId` / `destinoPuertoId` con el nombre como copia de lectura.

### 4.4 [P2] Historial de posiciones (TTL de Redis ya hecho, ver 4.0)
Las posiciones viven solo en el hash de Redis `geo:flota:posiciones` (última posición, con vigencia de 15 min desde P1, sin historia). Sin historial no hay estela real, ni auditoría de desvíos, ni reconstrucción de incidentes. Crear una colección de series temporales:

```js
db.createCollection('posiciones', {
  timeseries: { timeField: 'registradaEn', metaField: 'viajeId', granularity: 'minutes' },
  expireAfterSeconds: 60 * 60 * 24 * 365
})
// campos: viajeId, registradaEn, ubicacion (Point), rumbo, velocidadNudos, fuente
db.posiciones.createIndex({ viajeId: 1, registradaEn: -1 })
db.posiciones.createIndex({ ubicacion: '2dsphere' })
```
Escritura por lotes desde `PUT /geo/flota/:viajeId/posicion` (ya existe); Redis queda como caché de la última posición **con TTL** (p. ej. 15 min) para no mostrar buques fantasma.

### 4.5 [P2] Entidad `rutas` (hoy dos rutas fijas en el frontend)
```ts
{ origenPuertoId, destinoPuertoId, nombre, version,
  geometria: { type: 'LineString', coordinates: [...] },   // WGS84, longitudes [-180,180]; cruces de antimeridiano como MultiLineString
  distanciaKm, activa }
// índices: { origenPuertoId: 1, destinoPuertoId: 1, activa: 1 } único parcial; { geometria: '2dsphere' }
```
Endpoint: `GET /viajes/:id/ruta?tolerancia=0.05` → GeoJSON `Feature` simplificado (Douglas-Peucker con la tolerancia pedida; el móvil usa más, la web menos) más `posicion` con `registradaEn`. Así el móvil dibuja cualquier viaje, y la ruta deja de estar en el bundle.

### 4.6 [P2] Eventos geográficos (`geo_eventos`)
Hoy solo tiene índice `{ createdAt: -1 }`. Añadir `{ ubicacion: '2dsphere' }`, `{ viajeId: 1, createdAt: -1 }`, `{ puntoId: 1, createdAt: -1 }`, `{ tipo: 1, createdAt: -1 }`, y TTL o archivado (p. ej. 18 meses). Paginación por cursor (`?antes=<createdAt>&limite=`) en lugar de solo `limite`. El mapa de calor agrega hoy en la aplicación con `$limit: 5000`; moverlo a `$group` por celda (`$geoNear`/geohash o H3) sobre el índice.

### 4.7 [P2] Consultas espaciales sobre geocercas
`zona` (polígono) no tiene índice. Añadir `{ zona: '2dsphere' }` en `geo_puntos` para `$geoIntersects` («¿en qué geocercas está esta posición?») evaluado en servidor al recibir cada posición, y emitir `geocerca_entrada/salida` desde el backend, no desde el navegador (hoy los genera el cliente al simular, y un cliente cerrado no los genera).

### 4.8 [P3] Entrega de mapa
- `GET /geo/flota?bbox=w,s,e,n&desde=<ISO>`: solo buques dentro del encuadre y con cambios desde la última consulta (delta), con `ETag`.
- Proveedor de mosaicos propio o con contrato; estilo vectorial con caché offline (PMTiles) si se quiere mapa sin conexión en la app.
- Caché cliente móvil solo con almacenamiento cifrado ligado a la sesión (ver 3.2).

## 5. Pruebas que respaldan los cambios
- `shared/geo/coordenadas.spec.ts`: lectura de Point/lista, descarte de fuera de rango/no finito, redondeo.
- `shared/geo/rutas-maritimas.spec.ts`: equivalencia con Turf (largo, posición < 1 m, tramos), casos límite y banco de rendimiento (50 buques × 200 pasos).
- `shared/geo/rutas-maritimas.spec.ts` (`tramoEntre`): el tramo simulado empieza y acaba donde debe y mide lo mismo; vacío si es nulo o invertido.
- `web/shared/geo/geo-math.spec.ts`: el descarte por latitud equivale a la distancia completa.
- `web/shared/geo/geo-buque.spec.ts`, `geo-simulador.spec.ts`: avance, estado y desvío de un buque; cruces de geocerca registrados una sola vez, llegada y reinicio.
- `web/shared/geo/geo-edicion.spec.ts`, `geo-trazo.spec.ts`, `geo-panel.spec.ts`: validación y permisos de los puntos, dibujo y figuras guardadas, orden y filtros del panel por rol.
- `web/shared/geo/geo-fichas.spec.ts`: contenido de las fichas, cierre con la X, actualización en el sitio y que los datos no se interpretan como HTML.
- Backend `common/geo/wgs84.spec.ts`: pares `[lng, lat]`, anillos (cerrado, 4–201, vértices distintos) y `@IsLngLat`.
- Backend `redis/redis.service.spec.ts`: posiciones caducadas descartadas y borradas (memoria y Redis: `MULTI HSET+EXPIRE`, `HDEL`).
- Backend `modules/geo/flota-historial.spec.ts`: encuadre (incluido el antimeridiano), consulta incremental, un punto por minuto, persistencia de telemetría real y estela.
- Backend `modules/push/push.service.spec.ts`: registro de tokens, preferencia y cuenta activa, borrado de tokens rechazados.
- E2E `backend_navi/test/geo-push.e2e-spec.ts` (Mongo y Redis reales): la colección `posiciones` es `timeseries`, `bbox`/`desde`, historial y una notificación de timeline que llega como push.
- Backend `modules/geo/puertos-geo.service.spec.ts` y `geo.service.spec.ts`: publicación y alineación de puertos, migración de UN/LOCODE y propagación al mover un punto.
- Backend `modules/tracking/posicion-viaje.spec.ts`: metadatos de la posición y velocidad imposible omitida.
