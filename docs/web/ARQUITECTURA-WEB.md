# Arquitectura de la web NaviPort

Cómo funciona hoy la aplicación web (`frontend_navi/src/app/web`) y la parte del backend que usa. Para el Cliente, ver [CLIENTE-WEB.md](CLIENTE-WEB.md); para el Gerente, [GERENTE-WEB.md](GERENTE-WEB.md); para endpoints, [API_CONTRACT.md](../API_CONTRACT.md).

## Stack

| Pieza | Uso real |
|---|---|
| Angular 22 standalone + signals | Todas las vistas web. El estado de vista se guarda en signals; RxJS solo aparece en puntos de integración con el router. |
| Ionic Angular 9 | `ion-content` en los shells, `ion-icon` e `ionicons`. Los controles de formulario son HTML nativo con las clases `g-*`. |
| ECharts 6 (API modular) | Única fachada de gráficas: `shared/charts/web-chart.component.ts`; inicializa al tener tamaño visible. |
| Leaflet | Mapa de viajes (`shared/paneles/board-map.component.ts`). |
| MapLibre GL JS + Turf (módulos `@turf/*`) | Mapa geoespacial 2D/3D (`shared/geo/`). Sin claves de API: teselas de Esri (Light Gray y Dark Gray Canvas con sus capas de nombres, World Street Map, World Imagery con World Boundaries and Places) y OpenSeaMap. |
| pdfmake, ExcelJS | Exportación de reportes; se cargan bajo demanda. |
| `fetch` | Todas las llamadas pasan por `shared/api/web-api.ts` (`webRequest`, `readWebData`). Tiempo límite: 10 s. |

Pruebas con Vitest (`npm test`), lint con angular-eslint (`npm run lint`).

## Estructura

```text
app/web/
  acceso/            sesión (WebSessionService), guardia por rol, pantalla de acceso
  admin/
    admin.routes.ts      rutas hijas de /admin (títulos, guardia de salida del editor)
    admin-navigation.ts  menú lateral
    admin-shell.*        marco: menú + título de sección (si la ruta no trae el suyo)
    inicio/              página principal: estado operativo y accesos rápidos
    tableros/            TablerosStore, viajes (trips-resource), estados de página; lista/, vista/ y editor/
    buques/ puertos/ viajes/ usuarios/ auditoria/   páginas delgadas sobre shared/operacion
    reportes/
  gerente/           gerente.routes.ts, gerente-navigation.ts y shell; inicio/, alertas/, flota/, tableros/ (visor), reportes/
  cliente/           portal independiente (/portal-cliente)
  servicios/ referencia/   páginas públicas
  shared/
    api/        cliente HTTP; SessionApi (llamadas con sesión) y Records (lista con su estado de carga)
    cargas/ incidentes/ mantenimientos/ soporte/   operación que comparten Admin y Gerencia
    charts/     WebChartComponent + tema
    operacion/  listas CRUD (fuentes, formularios, lista) y resumen de flota
    paneles/    modelo de tablero, API, filtros, lienzo (BoardGrid), visualización (BoardWidget), mapa
    reportes/ cotizaciones/ perfil/ documentos/
    ui/         sidebar, formatos (format.ts), confirmación, menú, paginación, tema, aviso (toast), esqueleto, actividad de navegación, estilos web-chrome.scss
```

Regla: lo que usan dos roles vive en `shared/`; lo exclusivo de un rol, en su carpeta.

## Sesión y autorización

1. El acceso guarda `{ accessToken, usuario }` en `sessionStorage` por rol (`WebSessionService`).
2. `requireWebRole(rol)` (en `canActivateChild` de `/admin`, `/gerente` y `/portal-cliente`) compara el rol local y lo confirma con `GET /auth/perfil`. La confirmación se recuerda 60 s por token para no esperar a la red en cada clic del menú. Una sesión de otro rol web vuelve al inicio de su propia área (`/admin/inicio`, `/gerente/inicio` o `/portal-cliente`); sin sesión se pide el acceso con `destino`.
3. Un 401 de cualquier endpoint expira la sesión y vuelve a `/servicios?acceso=login`.
4. El backend autoriza cada endpoint con `JwtAuthGuard` + `RolesGuard`; ocultar controles en la web no es una medida de seguridad.

## Web y app móvil

La web y la app móvil (`app/movil/`) comparten el árbol de rutas, pero son experiencias distintas. Quién ve cuál lo decide solo `prefersMobileUi()` en `core/plataforma.ts` (y `PlataformaService.modoMovil`, la misma decisión como señal, que cambia solo cuando cambia la pantalla):

1. La app nativa (Capacitor) siempre ve la app móvil.
2. El forzado `?vista=movil` o `?vista=web` manda mientras dure la pestaña; `?vista=auto` lo quita.
3. Si no hay forzado, ve la app móvil un agente de usuario de teléfono (también un envoltorio WebView manejado con ratón) o una pantalla solo táctil (puntero grueso y sin hover) de hasta 1024 px de ancho o 500 px de alto, en cualquier orientación. Una laptop táctil con ratón o panel táctil tiene hover y sigue viendo la web.

Las reglas de la ruta según la vista están en `core/cambio-de-vista.ts` (`destinoParaLaVista`). Se aplican al entrar, con el guard `seguirVistaMovil` (páginas públicas, `/portal-cliente`, `/gerente`, `/admin`) y el inicio de `/`, y también al cambiar de vista con la página abierta (pantalla, modo dispositivo de devtools o `?vista=` al navegar): `AppComponent` vuelve a evaluar la ruta activa en los dos sentidos.

| Ruta activa | Al pasar a vista móvil | Al pasar a web |
|---|---|---|
| Páginas públicas, `/portal-cliente/*`, `/gerente/*`, `/admin/*` | `/introduccion`, con cualquier cuenta | Se queda |
| `/cliente/*` | Se queda | Su pantalla de `/portal-cliente` |
| `/introduccion` | Se queda | Panel de la cuenta web de la pestaña; sin ella, `/servicios` |
| `/login-movil` | Se queda | Panel de la cuenta web de la pestaña; sin ella se queda (entrada del Operador en escritorio) |
| `/operador/*` | Se queda | Se queda (no tiene versión web) |

Cuándo se ve `/introduccion`: al pasar de la web a la vista móvil (también si un emulador o una extensión recarga el frame) y al abrir en vista móvil una página web. La introducción nunca navega sola; «comenzar» lleva al acceso, que entra al inicio si la sesión móvil es real y verificada. Al abrir la app en `/` con una sesión móvil vigente de Cliente u Operador se va directo a su inicio; sin ella, a la introducción. Al cerrar sesión en la web se va a `/introduccion` (en escritorio su guard lleva a `/servicios`).

Roles en la vista móvil: solo Cliente y Operador tienen sesión móvil. Si Gerencia o Administración inician sesión en la app, solo queda su sesión web y el acceso muestra el aviso en ese momento (al volver al acceso se ve el formulario); una sesión móvil de esos roles guardada por versiones anteriores se descarta. «Abrir el panel web de todos modos» abre su panel con `?vista=web` (forzado de la pestaña; no aparece en la app nativa). Una pestaña trabaja con una sola cuenta: si su sesión web es de otra cuenta que la sesión móvil guardada, la móvil no se usa en esa pestaña (no se borra, porque puede ser de otra pestaña), y el login del Operador cierra en la pestaña la sesión web de otra cuenta. Si en un teléfono entra un Cliente o un Operador desde el acceso web, va al inicio de su app (`/cliente/inicio`, `/operador/inicio`).

En sentido contrario, `redirectClientToWebOnDesktop` (en `core/mobile-auth.guard.ts`) manda `/cliente/*` a su pantalla de `/portal-cliente` cuando, en navegador, `prefersMobileUi()` es falso (escritorio o `?vista=web`). Conserva la subruta: `seguimiento` → `envios`, `detalle/:id` → `envios/:id`, `cotizaciones` → `cotizaciones`, `perfil?soporte=1` → `soporte`, `perfil` → `perfil`, y lo demás → el inicio del portal. En la app nativa no redirige. `/operador/*` no tiene equivalente web y no cambia.

Sesión de la app móvil (`requireMobileClient`, `requireMobileOperator`):

- Solo vale la sesión móvil (`localStorage`: `naviport_access_token` y `naviport_usuario`, leída con `getMobileSession()`). Una sesión del portal web (`sessionStorage`) no abre `/cliente` ni `/operador`. `getToken()` sigue usando la sesión web como respaldo para que las llamadas de la web funcionen.
- Un JWT vencido (campo `exp`) se rechaza sin red. Si no, se confirma con `GET /auth/perfil`, guardado 60 s por token como en la web (`core/sesion-movil.ts`). `clearSession()` borra esa confirmación; también se llama en cualquier 401.
- Si el perfil responde 401, 403 o 404, o trae otro rol, se borra la sesión y se va a `/login-movil` (`/login` en la app nativa). Mientras se verifica no se crea el shell, así que no aparece ningún dato del usuario. Sin conexión o con un error del servidor solo se entra con una sesión que la API ya aceptó en este equipo (marca `naviport_sesion_verificada`, que guarda solo el final de la firma y se borra con `clearSession()`); una sesión nunca verificada va al login sin borrarse.
- Al abrir la app (`/`, `/home` o una ruta desconocida) se va al inicio del rol si hay una sesión móvil vigente, y si no a `/introduccion`, que lleva al login. Una ruta protegida sin sesión va directo al login. El login y la introducción solo saltan al inicio con una sesión ya verificada en el equipo.
- En el navegador, `redirectIntroToWebOnDesktop` manda `/introduccion` a `/servicios` en escritorio o con `?vista=web`: la columna móvil no se muestra en escritorio salvo con `?vista=movil`.
- La app no usa service worker: en el navegador, `main.ts` da de baja cualquiera que haya quedado en el origen, junto con su caché.
- Cerrar sesión en la web (`WebSessionService.signOut`) también cierra la app móvil del navegador: borra su token, usuario y verificación en caché y el forzado `naviport_vista`, y revoca en la API el token móvil si era otro.
- `logout()` revoca la sesión en la API y borra la local y el forzado `naviport_vista` de la pestaña. Los perfiles cierran con `cerrarSesionMovil` (`core/cierre-sesion.ts`), que abre el login como raíz (`navigateRoot` con `replaceUrl`): Ionic descarta las pantallas de la cuenta anterior, y volver atrás en el navegador pasa por el guard y regresa al login.
- Las peticiones de `NaviportApiService` llevan solo el token móvil. Sin él, una ruta protegida no llega a la red: responde como un 401 y va al login, sin cerrar la sesión del portal web. Las pantallas muestran el usuario con `getMobileUser()`, que no usa el respaldo web.
- Mientras un shell (`/cliente`, `/operador`) está abierto, `watchMobileSession` revisa la sesión al volver a la pestaña o a la app, al cambiar el almacenamiento en otra pestaña y cada 5 s. Si se borró o venció, va al login; si cambió de rol, al inicio de ese rol.

La app móvil, `login/` y `shared/` no importan código de `web/`; la regla `no-restricted-imports` de `eslint.config.js` hace fallar el lint si ocurre. Lo común va a `core/` (sesión, API, plataforma, red) o a `shared/`: por ejemplo, el cálculo de rutas marítimas está en `shared/geo/rutas-maritimas.ts`, y `web/shared/geo/geo-math.ts` lo reexporta para el Geovisor. La sesión de la app se abre con `NaviportApiService.startSession`, que también la comparte con la web del mismo navegador. El acceso rápido de prueba vive en `shared/components/acceso-rapido/`.

Servicios comunes de la app móvil:

- `core/naviport-api.service.ts`: cada petición tiene tiempo de espera (15 s; 60 s si sube una foto). Una lectura (GET) que falla por la red se reintenta una vez; las escrituras no, para no duplicar datos.
- `core/conexion.service.ts`: estado de la red e `isNetworkError` (sin conexión, servidor inalcanzable o sin respuesta a tiempo).
- `core/registro-errores.ts`: registro central (`registrarError`, con origen, pantalla y contexto sin datos personales) y `NaviportErrorHandler`, el `ErrorHandler` global que se registra en `main.ts`. La API registra los fallos de red y los 5xx.
- `movil/refresco-de-pagina.ts`: deslizar para recargar, conectado por cada shell a la pantalla activa.
- `movil/operador/inspecciones-pendientes.service.ts`: cola de inspecciones sin conexión, por operador. No guarda dos veces la misma inspección pendiente, borra cada registro solo cuando el servidor lo confirma o lo rechaza con un 4xx, y ante un fallo pasajero con red reintenta con espera creciente (de 30 s hasta 5 min).
- `movil/operador/scan-camara/barcode-reader.service.ts`: lee QR y códigos de barras con `BarcodeDetector` y, donde el navegador no lo trae, con ZXing (`@zxing/browser`), que se descarga solo al abrir la cámara.

Flujos del Operador en `movil/operador/inicio-empleado/` (verificados contra los DTO de la API):

| Acción | Petición | Notas |
|---|---|---|
| Iniciar o terminar turno | `PATCH /auth/turno` (`turnoActivo`, `turno`, `horarioTurno`) | Terminar pide confirmación; no se envía dos veces por un doble toque. |
| Registrar hito | `POST /cargas/:idOCodigo/eventos` (`estado`, `ubicacion`, `descripcion`, `completado`) | Acepta el código con o sin `#`. |
| Incidente | `POST /incidentes/reportar` (`viajeId`, `buqueId`, `tipo`, `gravedad`, `descripcion` ≥ 10, `codigoContenedor`) | Bloqueado mientras se envía. |

Límites de la app móvil que dependen del backend o del hardware:

- La API no define una meta diaria de escaneos; por eso la app no muestra meta ni porcentaje.
- El nombre del turno se envía siempre como «Matutino»; la API no ofrece la lista de turnos del operador.
- No hay notificaciones push: los avisos se leen dentro de la app.
- Sin conexión, la inspección se guarda sin la foto. Evitar un duplicado cuando la respuesta se pierde necesita una clave de idempotencia en la API.
- Linterna, cambio de cámara y lectura en vivo dependen del teléfono; con poca luz, la lectura de la etiqueta (OCR) puede fallar y el código se confirma a mano.

## Rutas de Administración

| Ruta | Pantalla |
|---|---|
| `/admin` → `/admin/inicio` | Estado operativo (viajes en ruta, programados, retrasados, cotizaciones pendientes), viajes retrasados, resumen de tableros y accesos rápidos. |
| `/admin/tableros` | Gestor de tableros en tarjetas: estado de publicación y acciones Ver, Editar, Eliminar (⋯ Duplicar / Renombrar). Único punto de creación. |
| `/admin/tableros/:id` | `TableroVistaPage`: tablero en lectura con filtros y pantalla completa. |
| `/admin/tableros/:id/editar` | `TableroEditorPage`: barra del tablero, fila de herramientas (Agregar, filtros compactos, bordes, contador), lienzo y panel flotante de propiedades. Al salir guarda lo pendiente (`canDeactivate`). |
| `/admin/constructor-paneles`, `/admin/overview` | Redirecciones de rutas antiguas. |
| `/admin/mapa` | `GeoMapaPage` en modo administración (`data.mode: 'admin'`, `ownHeading`). Ver [Mapa geoespacial](#mapa-geoespacial). |
| `/admin/viajes`, `buques`, `puertos`, `cargas`, `mantenimientos`, `incidentes`, `usuarios`, `cotizaciones`, `soporte`, `auditoria`, `reportes`, `perfil` | Operación y cuenta. Cargas, mantenimientos, incidentes y soporte son páginas de `shared/` que también usa Gerencia. |

Las rutas con `data.ownHeading` dibujan su propio `h1`; el resto recibe el título del ítem de menú cuyo prefijo coincide.

## Rutas de Gerencia

| Ruta | Pantalla |
|---|---|
| `/gerente` → `/gerente/inicio` | Indicadores, «Requiere atención» (alertas, atrasos, incidentes y soporte en una sola lista), viajes en curso, mapa y tendencias. Se actualiza cada 60 s. |
| `/gerente/alertas` | `alertas-web` (seguimiento) y `kpis/alertas-activas` unidas por referencia en `AlertasStore`. «Marcar resuelta» solo cierra el seguimiento; «Cerrar caso» (`DELETE`) además resuelve incidentes y devuelve el viaje a «En ruta», y lo explica antes de confirmar. |
| `/gerente/mapa` | `GeoMapaPage` en modo gerencia. Ver [Mapa geoespacial](#mapa-geoespacial). |
| `/gerente/flota`, `/gerente/flota/mantenimientos` | Buques (solo cambia su estado) y mantenimientos, en pestañas. |
| `/gerente/tableros` | Tableros publicados en tarjetas; `?tablero=<id>` abre uno en lectura. |
| `/gerente/cargas`, `incidentes`, `reportes`, `soporte`, `perfil` | Páginas de `shared/` que también usa Administración; eliminar es solo de Administración. |
| `/gerente/dashboard`, `resumen-operativo`, `mantenimientos` | Redirecciones de rutas antiguas. |

Gerencia no puede consultar `auth/usuarios`: al crear una carga elige entre los clientes de las cargas existentes o escribe el identificador.

## Mapa geoespacial

Código en `shared/geo/`; backend en `backend_navi/src/modules/geo/`.

| Archivo | Responsabilidad |
|---|---|
| `geo.models.ts` | Tipos, etiquetas, puntos de respaldo y rutas de referencia (Shanghái → Guayaquil por el Pacífico; Miami → Guayaquil por el Paso de los Vientos y Panamá). |
| `geo-math.ts` | Cálculo con Turf (el trayecto sobre una ruta viene de `app/shared/geo/rutas-maritimas.ts`, compartido con la app móvil): ruta entre puertos (referencia, vía Canal de Panamá entre Caribe y Pacífico, u ortodrómica), posición y rumbo sobre la ruta, estela y tramo pendiente, desvío, geocercas y ETA. |
| `geo-dibujo.ts` | Figuras con Turf: círculo, triángulo y pentágono regulares (`anilloRegular`, a partir de un centro y un radio), ancla de la etiqueta bajo la figura (`anclaEtiqueta`), validación del polígono libre (mínimo 3 vértices, sin lados cruzados con `kinks`), área, perímetro y centroide, normalización de longitudes para guardar la zona, punto dentro de zona (`booleanPointInPolygon`) y tramos de la medición. |
| `geo-carga.ts` | Simulación de carga: rutas precalculadas (distancias acumuladas e interpolación por búsqueda binaria, sin Turf por paso), flota virtual reproducible con semilla y su GeoJSON para una única capa `circle`. Niveles Normal, Alta (300) y Estrés (1.500). |
| `geo-lugares.ts` | Imágenes locales de los puntos (`assets/geo/lugares/*.svg`) y la imagen por defecto de cada tipo. |
| `geo-calor.ts` | Puntos ponderados del mapa de calor: modo Incidencias (eventos de `GET /geo/calor` o, sin conexión, los del panel; buques demorados o desviados; zonas de alerta y control si hay menos de 8 eventos reales) y modo Actividad (flota, muestras de ruta cada 250 km, posiciones de Redis y puertos). |
| `geo.service.ts` | Llamadas a la API y respaldo local. |
| `geo-estilo.ts` | Estilo del mapa sin estado: bases (Neutro claro/oscuro, Calles, Satélite, carta náutica), colores por estado y tipo, capas de cada grupo (`capasDeGrupo`), alta de las capas propias (`agregarCapas`), paleta según el tema (`aplicarPaleta`) y ancho del corredor a zoom 0 (`anchoCorredorZoom0`). |
| `geo-fichas.ts` | Fichas flotantes de buque y puerto construidas con nodos del DOM y `textContent` (sin HTML interpolado). La del buque se actualiza en el sitio en cada paso de la simulación. |
| `geo-mapa.page.*` | Pantalla: carga los datos, crea el mapa y coordina las piezas de abajo (qué herramienta está abierta, qué está seleccionado, teclado y modo enfoque). |
| `geo-mapa.global.scss` | Estilos de los marcadores que MapLibre crea fuera de la plantilla, de la leyenda de capas, los indicadores y el pulso de eventos, y adaptación a pantallas medianas (≤ 1280 px) y estrechas (≤ 900 px). Se carga en `angular.json`, junto a `maplibre-gl.css`; así el SCSS del componente queda dentro de su presupuesto. |

**Piezas de la pantalla.** `GeoMapaPage` las declara en sus `providers`: nacen y mueren con ella, y comparten los datos por `GeoEstado`. Cada una se ocupa de una sola cosa; un cambio en el dibujo, por ejemplo, se hace en `geo-trazo.ts` sin tocar la página.

| Archivo | Pieza |
|---|---|
| `geo-estado.ts` | `GeoEstado`: flota, puntos, eventos, capas, selección, borrador, hora simulada y permisos del rol. |
| `geo-lienzo.ts` | `GeoLienzo`: crea y destruye el mapa MapLibre; las demás piezas dibujan a través de él. |
| `geo-panel.ts` | `GeoPanel`: pestañas, búsqueda, filtros, indicadores y listas del panel lateral. |
| `geo-capa-flota.ts`, `geo-capa-puntos.ts`, `geo-capa-calor.ts`, `geo-etiquetas.ts` | Buques y rutas; puntos, geocercas y catálogo; mapa de calor; nombres sin solaparse. |
| `geo-fichas-mapa.ts`, `geo-telemetria.ts`, `geo-historial.ts` | Fichas flotantes, textos de telemetría y posiciones guardadas del buque. |
| `geo-medicion.ts`, `geo-trazo.ts` | Herramientas «Medir» y «Dibujar». |
| `geo-edicion.ts` | `GeoEdicion`: alta, edición, movimiento y baja de puntos, con su validación. |
| `geo-registro.ts`, `geo-avisos.ts` | Pestaña «Eventos» y avisos breves. |
| `geo-simulador.ts`, `geo-prueba-carga.ts` | Movimiento de la flota, cruces de geocerca y desvíos; prueba con buques virtuales. |
| `geo-buque.ts`, `geo-textos.ts` | Funciones puras: estado y avance de un buque; formatos de fecha, coordenadas y horas. |

Una pieza no llama a la página: cuando necesita que decida (pulsar un buque o soltar un punto), la página le pasa la función en `conectarPiezas()`. `geo-pruebas.ts` reúne los datos de ejemplo de los `.spec.ts`.

**Datos.** La flota sale de `GET /viajes` (sin los finalizados) y los contenedores de `GET /cargas`. Puntos y geocercas viven en la colección `geo_puntos` (índice `2dsphere`); el catálogo `puertos` se muestra solo en lectura. Endpoints (`/geo`, Gerente y Administrador):

| Endpoint | Uso |
|---|---|
| `GET /geo/puntos`, `GET /geo/puntos/cercanos?lat&lng&km` | Lista (caché Redis `geo:puntos`, 5 min) y búsqueda por cercanía (`$nearSphere`). |
| `POST /geo/puntos`, `PATCH /geo/puntos/:id` | Crear y mover/editar. Gerencia solo tipos `control` y `alerta` (403 en otro caso). Campos opcionales: `imagen` (`puerto`, `terminal`, `canal`, `faro`, `boya`, `tormenta`) y `zona` (anillo cerrado de 4 a 201 pares `[lng, lat]`, se guarda como `Polygon` GeoJSON y sustituye al radio al detectar entradas y salidas; `null` en `PATCH` la quita). Los puntos antiguos sin estos campos siguen igual. |
| `DELETE /geo/puntos/:id` | Solo Administración. |
| `PUT /geo/flota/:viajeId/posicion`, `GET /geo/flota`, `DELETE /geo/flota` | Última posición en vivo en el hash Redis `geo:flota:posiciones`. No modifica `viajes.ultimaPosicion`. |
| `GET /geo/eventos?limite&tipos&viajeId&desde`, `POST /geo/eventos` | Auditoría geográfica en `geo_eventos`: altas, cambios y bajas de puntos, cruces de geocerca y desvíos. Filtros validados por DTO: `limite` 1-200, `tipos` separados por coma, `viajeId` y `desde` (ISO 8601). Cada cambio de punto también entra en `auditoria:eventos`. |
| `GET /geo/calor?dias=1\|7\|30\|90` | Mapa de calor: cruces de geocerca y desvíos agregados en MongoDB por celdas de 0,1° y ponderados (desvío 3, entrada 2, salida 1), en caché Redis `geo:calor:{dias}` 2 min (se invalida al registrar un evento), más la última posición de cada viaje leída del hash `geo:flota:posiciones`. |

**Respaldo.** Si la API no responde (red o 5xx), la pantalla usa los puntos sembrados y una flota de demostración, y guarda los puntos nuevos en `localStorage` (`naviport.geo.local-points`, marcados «local»). Los 4xx sí se muestran al usuario. Si Redis no está, el backend usa su memoria interna como en el resto de módulos.

**Capas.** Orden de abajo arriba: base ráster, mapa de calor (`heatmap`, se desvanece desde zoom 6), geocercas, corredores (banda de ±50 km con `line-width` interpolado en base 2 desde el ancho a zoom 0, más bordes con `line-gap-width`; el zoom solo puede ir en el `interpolate` de primer nivel, así que el mínimo de 6 px va dentro de cada parada), rutas pendientes, estimadas (punteadas) y flechas de sentido (`symbol` con imagen SDF teñida por `icon-color`), recorridos y tramos simulados (cada uno con un borde del color del fondo y grosor interpolado por zoom; `line-dasharray` no admite expresiones, por eso cada trazo es una capa filtrada), historial de posiciones (`GET /geo/flota/:viajeId/historial`), figuras dibujadas, flota virtual de la simulación de carga, ruta del buque seleccionado (halo, recorrido, pendiente y flechas `symbol` con una imagen dibujada en canvas, sin fuentes de glifos), catálogo de puertos (desde zoom 2), trazo en curso y medición. La barra superior (`.geo-barra`) es un contenedor con `container-type: inline-size` acotado entre el panel, los controles de MapLibre y la ficha: con poco ancho pasa a iconos y salta de línea. El modo Enfoque usa `requestFullscreen` sobre el componente (o, si el navegador lo niega, el mapa fijo sobre toda la ventana). Las figuras se guardan en `localStorage` (`naviport.geo.figuras`). Las etiquetas de los puntos son marcadores HTML: `ajustarEtiquetas` las oculta por zoom mínimo por tipo y por colisión en pantalla, por prioridad (seleccionado, puerto, control, alerta, waypoint).

**Detalles de MapLibre.** El worker se publica como asset (`assets/maplibre/maplibre-gl-worker.mjs`) y se registra con `setWorkerUrl`; así funciona igual con `ng serve` y en producción. Las rutas transpacíficas usan longitudes desenvueltas (más de 180°) para no cortarse en el antimeridiano. El mapa se destruye con `map.remove()` al salir de la pantalla. Un `effect` sobre `WebTheme.dark()` cambia la base Neutro y la paleta de las capas sin recrear el mapa. Los errores de MapLibre que no son de teselas se escriben en consola en desarrollo (antes se silenciaban todos y una capa inválida desaparecía sin aviso). Las fichas son `Popup` con `setDOMContent`, `focusAfterOpen: false` y un desplazamiento por ancla para no tapar el pin; la X y Esc las cierran.

## Tableros

**Términos.** *Tablero*: contenedor con nombre. *Visualización*: cada gráfico, KPI, tabla, mapa o imagen dentro de él.

### Modelo (`shared/paneles/board-layout.ts`)

```ts
interface Board { id: string; name: string; template: BoardTemplate; widgets: BoardWidget[] }
interface BoardWidget {
  id: string; kind: WidgetKind; metric: WidgetMetric; period: 'all' | '30' | '90';
  width: 2 | 3 | 4 | 6 | 8 | 12;            // columnas de 12
  height: 'compact' | 'normal' | 'tall';      // 120 / 208 / 360 px de gráfico
  color?: string; background?: 'muted' | 'accent'; imageUrl?: string;   // imageUrl solo en kind 'image', HTTPS
  kpiVariant?: 'card' | 'trend' | 'target' | 'status' | 'group'; target?: number | null; groupMetrics?: WidgetMetric[];
}
```

`metricsFor(kind)` define qué datos admite cada tipo y coincide con `specificMetrics` del DTO del backend. `widgetLabel()` da el título visible en editor y visor.

### Flujo de datos

```text
TablerosStore (root)  ── GET/PUT /paneles/borradores ──▶  MongoDB paneles_web
   │  layout, publicaciones, saveState                     (un documento por administrador)
   ├─ lista/TablerosListaPage    crear / duplicar / renombrar / eliminar  → guardado inmediato
   ├─ vista/TableroVistaPage     lectura, filtros y pantalla completa
   └─ editor/TableroEditorPage   visualizaciones → autoguardado 850 ms, deshacer/rehacer (WidgetHistory, 30 pasos)
         ├─ VisualCatalogComponent     menú flotante «Agregar»: búsqueda, categorías; clic agrega al final, arrastrar inserta
         ├─ BoardFiltersComponent      fecha, ruta, estado y «Limpiar» (con sitio fijo: la barra no cambia de alto)
         ├─ BoardGridComponent         lienzo compartido con el visor de Gerencia
         ├─ TableroInspectorComponent  panel flotante (⋮): título, tipo, dato, periodo y meta (cambios en vivo); posición y tamaño se cambian en el lienzo
         └─ TableroPublicarDialogComponent  PUT /paneles/:id/publicacion
   (vista y editor comparten trips-resource.ts, TableroEstadoComponent y _tablero-page.scss)
```

- **Guardado.** Una sola escritura a la vez; `flush()` espera hasta que el servidor tenga la última versión. Estados visibles: «Guardando…», «Guardado», «Error al guardar · Reintentar». Las acciones estructurales solo se reflejan si el servidor las acepta.
- **Al menos un tablero.** `LayoutDto` exige `ArrayMinSize(1)`, así que la lista no permite eliminar el último.
- **Tipos.** `visualCatalog` (`board-layout.ts`) es el registro único de tipos: nombre, descripción, categoría y miniatura. El backend repite la lista en `panels.dto.ts`.
- **Editor.** El lienzo ocupa siempre todo el ancho. «Agregar» abre un menú flotante. Clic en una tarjeta solo la selecciona; el botón ⋮ (solo en el editor), el doble clic o Enter abren las propiedades en un panel flotante en la capa superior nativa (`popover="manual"`, así no depende de los contenedores de la página): aparece del lado contrario a la tarjeta, se arrastra desde su cabecera y no reduce el lienzo; con el panel abierto, clic en otra tarjeta pasa a editarla. En pantallas de 720 px o menos es una hoja inferior con fondo atenuado. Esc cierra el menú, luego el panel y luego la selección. Cada tarjeta muestra su posición en una etiqueta sobre el borde (también es el asa), así el contenido se ve igual que en la vista y en Gerencia. Al entrar al editor el menú lateral se contrae a íconos (`data.editing` → `autoCollapse`) y se puede expandir.
- **Selección en una gráfica.** `BoardFilters.toggle` guarda etiqueta, viajes y gráfica de origen. La gráfica de origen conserva todos sus datos y atenúa lo no elegido; las demás se filtran. Se quita con otro clic en el mismo segmento, doble clic, Esc o la etiqueta con × (`app-filtro-activo`) que queda en la propia tarjeta. En el editor, el doble clic limpia si hay selección y, si no la hay, abre las propiedades. «Ver viajes» abre la lista sin cambiar el filtro. Una gráfica sin `[active]` es de solo lectura.
- **Animación de la selección.** `Realce` (`shared/charts/realce.ts`) lleva cada elemento de su nivel actual a «elegido» (crece un poco), «normal» o «atenuado» en 220 ms, y si se elige otro a medias sigue desde donde iba. `WebChartComponent.paint()` solo rehace la gráfica si cambia su tipo o su vista; si cambian los datos los actualiza sobre el mismo lienzo, y si solo cambia la selección repinta las series. El mapa (`BoardMapComponent`) conserva su lienzo y solo se reencuadra si algún punto queda fuera. Con `prefers-reduced-motion` el cambio es inmediato.
- **Lienzo.** `BoardGridComponent` es una cuadrícula de 12 columnas: la posición de cada visualización es su orden y su tamaño, `width` (2, 3, 4, 6, 8 o 12 columnas) y `height` (`compact`, `normal`, `tall`), más su celda `x`/`y` opcional (los tableros anteriores sin celda se ubican por orden). En edición se mueve agarrando el asa o el título (eventos de puntero: la tarjeta sigue al cursor, las demás se reacomodan en vivo con FLIP, la página se desplaza cerca de los bordes respetando la barra fija mediante `--board-scroll-offset`/`scroll-margin-top`, y al soltar se guarda en un paso de deshacer; también con el dedo) o con Alt + flechas; el arrastre HTML5 queda solo para soltar tipos desde el catálogo. Se redimensiona con las asas del borde derecho, inferior y la esquina (vista previa en vivo, ajuste al tamaño válido más cercano, un solo paso de deshacer) o con Alt + Mayús + flechas.
- **Bordes.** «Bordes redondeados / rectos» (editor, vista y Gerencia) es una preferencia de este navegador (`BoardAppearance`, `localStorage`), no del tablero: el DTO no guarda estilo de borde y el backend no se modificó.
- **Escala.** El alto es `heightRows[height]` × `--row-unit`, una fila que crece con el ancho del lienzo (`clamp(104px, 8cqi, 176px)`), así una tarjeta conserva su proporción en una portátil y en un monitor grande. `--row-unit` y `--widget-height` están registradas con `@property` para llegar en píxeles a gráficas, mapa e imagen. El número del KPI escala con el ancho y el alto de la tarjeta (`--kpi-value-size`); las gráficas ocupan el alto sobrante de su fila. Por debajo de 900 px de lienzo las tablas ocupan la fila completa; por debajo de 720 px las tarjetas de 2 a 4 columnas pasan a media fila (solo queda el asa de alto) y por debajo de 520 px todas ocupan la fila completa, con gráficas más altas, salvo los KPI pequeños, que van de dos en dos. Todo depende del ancho del lienzo, no de la ventana: igual en editor, vista y visor de Gerencia.
- **Imagen.** Una imagen nueva no se agrega hasta tener una URL HTTPS válida, porque el backend la valida.
- **Datos.** Las visualizaciones de viajes usan `GET /viajes` y agregan en el navegador (`board-data.ts`); los KPI de flota, puertos, cargas, alertas, incidentes, cotizaciones e ingresos consultan su endpoint (`sourceValue`).
- **Publicación.** Copia la versión actual como instantánea para un gerente (por correo) o para todos (`*`). Volver a publicar reemplaza la instantánea. Estado en la lista y el editor: *Borrador*, *Publicado* o *Cambios sin publicar* (la versión de trabajo difiere de la instantánea).
- **Visor de Gerencia** (`/gerente/tableros`): `GET /paneles/asignados`, tarjetas con miniatura, búsqueda y tipo. «Ver tablero» avisa que el menú se minimizará y ofrece pantalla completa; el tablero abierto queda en `?tablero=<id>` (el marco lo detecta y contrae el menú). Usa la misma fila compacta de filtros y el mismo `BoardGridComponent` en modo lectura.

### Persistencia en el backend

`backend_navi/src/modules/panels/` — colección `paneles_web`:

```text
{ owner: <id del admin, único>,
  layout: { active: <uuid>, boards: Board[] },          // borradores; máx. 30 tableros, 40 visualizaciones c/u
  publications: [{ board: Board, recipientId: <id gerente | '*'> }],
  createdAt, updatedAt }
```

Al guardar borradores se retiran las publicaciones de tableros eliminados. `GET /paneles/borradores` devuelve `{ boards, active, publications: [{ board, recipient }] }`. El DTO (`panels.dto.ts`) valida tipos, métricas compatibles, anchos, UUID, URL HTTPS y los campos de texto (`text`, `textSize`, `uppercase`, `font`, `background: 'none'`); `ValidationPipe` rechaza campos no declarados. MongoDB devuelve los opcionales vacíos como `null`; `board-api.ts` los normaliza antes de validar.

## Interfaz

- **Tokens.** `_web-public-theme.scss` y `shared/ui/web-chrome.scss` (las clases `g-*` de página están en `web-components.scss`; listas, tablas y estados en `web-data.scss`; diálogos y paneles laterales en `web-overlays.scss`) (`--web-*`, `--g-*`, `--board-*`), con tema claro y oscuro. No repetir hexadecimales en las pantallas.
- **Lienzo de tableros.** Tarjetas con borde de 1 px, radio de 12 px y sombra ligera sobre fondo neutro; una sola paleta de gráficas.
- **Ancho de trabajo.** `--web-workspace: clamp(1400px, 88vw, 2240px)`: 1400 px en portátiles y más ancho en monitores grandes; los formularios conservan su propio ancho de lectura. El menú lateral agrupa sus secciones y el nombre de la cuenta abre el perfil; mide 224 px (72 px contraído; la preferencia se recuerda en el navegador) y se compacta en pantallas de poca altura.
- **Listas.** `g-toolbar` (búsqueda y filtros) y `g-records` dentro de `g-list`: tabla que pasa a tarjetas cuando su contenedor mide 860 px o menos (cada celda lleva `data-label`). El detalle se abre en un `app-panel-detalle`; las páginas de 12 filas usan `paginate` + `app-paginas`.
- **Formatos.** Números, moneda, fechas y hora de Ecuador salen de `shared/ui/format.ts`.
- **Confirmación.** Eliminar, cerrar alertas y cambiar estados con consecuencias pasa por `app-confirm-dialog`.
- **Clases comunes.** `g-button`, `g-button-secondary`, `g-control`, `g-panel`, `g-table`, `g-status[data-tone]`, `web-dialog`, `field-error`.
- **Estados.** Cada vista cubre carga (`app-web-skeleton`), vacío con acción, error con «Reintentar» y aviso breve (`TimedNotice` + `app-web-toast`).
- **Texto.** Título o etiqueta compacta (`kind: 'text'`, hasta 160 caracteres) con tamaño, mayúsculas, tipografía, color y opción «Sin fondo». Su alto depende del contenido; no consulta datos (conserva `metric: 'trips'` por compatibilidad).
- **Ventanas.** Cada `<dialog>` lleva `app-dialog-close` como primer hijo (o `inline` en su cabecera). En `(cancel)` no se usa `busy() && …`: devolver `false` impide cerrar.
- **Paneles de detalle.** `shared/ui/panel-detalle.component.ts` da la misma estructura a los tres roles: cabecera (tipo, identificador, estado, contexto y cierre), pestañas opcionales, cuerpo en secciones `panel-seccion` con datos en `g-facts` y acciones en un pie fijo. Solo el cuerpo se desplaza. Las fichas del mapa usan las mismas clases sin ser `<dialog>`, para no tapar el mapa.
- **Documentos.** Todos los PDF usan la plantilla `shared/documentos/documento-pdf.ts` (logo, folio, emisión, secciones numeradas, huella, QR y pie paginado). La web añade incidente (`INC-`), cotización (`COT-`) y tablero o gráfica (`TAB-`, `GRA-`) en `web/shared/documentos/`. Las gráficas se dibujan aparte, siempre en claro, y llevan su tabla de valores. Los PDF toman nombre, logo y colores de `shared/ui/brand.ts`; para cambiar el logo basta con reemplazar su SVG.
- **Movimiento.** Transiciones de 120–180 ms con `ease-out` en opacidad y desplazamiento corto (entrada de vista, diálogos, menús, panel de propiedades, reordenación FLIP). El menú lateral cambia de ancho en 160 ms y las gráficas se reajustan una por cuadro tras 90 ms de calma, para que contraer o expandir no se trabe. Todas se desactivan con `prefers-reduced-motion: reduce` (además, `web-chrome.scss` anula cualquier transición o animación dentro de `.nav-web` con esa preferencia).
- **Teclado.** Foco visible; en el editor, Enter abre el panel de una visualización, Supr la quita, Alt + flechas la mueve, Alt + Mayús + flechas cambia su tamaño, Ctrl+Z / Ctrl+Y deshacen y rehacen.
