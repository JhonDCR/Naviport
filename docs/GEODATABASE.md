# Geodatabase de NaviPort: auditoría y plan

Estado: diciembre 2026. Alcance: `frontend_navi` (web y móvil) y lectura del backend. **El backend no se modificó**; la sección 4 es el plan para quien lo haga.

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
| Geovisor web (MapLibre + Turf) | `web/shared/geo/geo-mapa.page.ts` (~1750 líneas) | Flota, puntos, geocercas circulares y poligonales, dibujo, medición, mapa de calor, simulación hasta 1.500 buques virtuales. |
| Cliente de la API geo | `web/shared/geo/geo.service.ts` | Respaldo local sin conexión (`localStorage`: `naviport.geo.local-points`) y flota demo. |
| Matemática geo | `web/shared/geo/geo-math.ts`, `geo-dibujo.ts`, `geo-calor.ts`, `geo-carga.ts` | Funciones puras. |
| Mapa del detalle (móvil) | `movil/cliente/detalle-pedido/ruta-mapa.component.ts` | Solo se dibuja si el par de puertos tiene ruta de referencia. |
| Rutas de referencia | `shared/geo/rutas-maritimas.ts` | **Dos rutas fijas en el código** (Shanghái↔Guayaquil, Miami↔Guayaquil), reconocidas por el nombre del puerto. |
| API | `geo/puntos`, `geo/puntos/cercanos`, `geo/flota`, `geo/eventos`, `geo/calor`, `puertos`, `viajes`, `cargas` | `$nearSphere` ya existe en `puntos/cercanos`. |
| Esquemas | `puertos.ubicacion` (2dsphere), `geo_puntos.ubicacion` (2dsphere), `viajes.ultimaPosicion`, `geo_eventos.ubicacion` | Ver hallazgos. |
| Posiciones en vivo | Redis, hash `geo:flota:posiciones` | Solo la última posición; sin historial. |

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
- **Obsolescencia:** `ultimaPosicion` llega sin marca de tiempo, por lo que la app no puede decir «hace 2 h» ni avisar de una posición vieja. Requiere backend (4.1).

## 4. Plan técnico para backend / base de datos (no aplicado)

Prioridad: P1 corrige datos incorrectos o consultas lentas; P2 mejora el modelo; P3 es mejora operativa.

### 4.1 [P1] Posición con tiempo y calidad: `viajes.ultimaPosicion`
Hoy es `GeoPoint` sin timestamp, rumbo ni velocidad. Cambiar a:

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

### 4.2 [P1] Validación del tipo `GeoPoint`
`coordinates: [Number]` acepta cualquier longitud y rango. Añadir validador (`length === 2`, lng/lat en rango) en el esquema compartido `GeoPoint` y en el DTO. Validar también anillos de `zona`: cerrado (primer = último vértice), ≥ 4 posiciones, sin autointersección, orientación derecha (RFC 7946).

### 4.3 [P1] Una sola fuente de verdad para puertos
Hay dos: `puertos` (catálogo) y `geo_puntos` con `tipo: 'puerto'` (con `codigo` UN/LOCODE y geocerca). Unificar: `puertos` gana `codigo` (UN/LOCODE, único) y `geocerca`; `geo_puntos` solo guarda puntos que no son puertos, o referencia a `puertoId`. Las cotizaciones (`cotizaciones_web.origen/destino`) son **texto libre**: pasar a `origenPuertoId` / `destinoPuertoId` con el nombre como copia de lectura.

### 4.4 [P1] Historial de posiciones (hoy no existe)
Las posiciones viven solo en el hash de Redis `geo:flota:posiciones` (última posición, sin TTL ni historia). Sin historial no hay estela real, ni auditoría de desvíos, ni reconstrucción de incidentes. Crear una colección de series temporales:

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

## 5. Pruebas que respaldan los cambios del cliente
- `shared/geo/coordenadas.spec.ts`: lectura de Point/lista, descarte de fuera de rango/no finito, redondeo.
- `shared/geo/rutas-maritimas.spec.ts`: equivalencia con Turf (largo, posición < 1 m, tramos), casos límite y banco de rendimiento (50 buques × 200 pasos).
- `web/shared/geo/geo-math.spec.ts`: el descarte por latitud equivale a la distancia completa.
