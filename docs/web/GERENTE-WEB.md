# Web del Gerente

El panel del Gerente es el área web donde Gerencia vigila la operación, atiende alertas, da seguimiento a cargas y flota, y consulta resultados. Se entra por `/gerente` con una cuenta de rol `gerente`.

**Contenido:** [Pantallas](#pantallas) · [Cómo funciona cada pantalla](#cómo-funciona-cada-pantalla) · [Diferencias con Administrador](#diferencias-con-administrador) · [Elementos comunes](#elementos-comunes) · [Estructura del código](#estructura-del-código) · [Datos del backend](#datos-del-backend) · [Probarlo en tu equipo](#probarlo-en-tu-equipo) · [Límites actuales](#límites-actuales)

## Pantallas

| Pantalla | Ruta | Para qué sirve |
|---|---|---|
| Inicio | `/gerente/inicio` | Ver cómo va la operación y qué necesita atención. |
| Alertas | `/gerente/alertas` | Atender y cerrar retrasos, averías, incidentes y mantenimientos vencidos. |
| Mapa en vivo | `/gerente/mapa` | Ver dónde está cada buque, cuándo llega, qué mar le espera y qué espera cada puerto; planificar rutas y marcar zonas. |
| Cargas | `/gerente/cargas` | Buscar, crear y editar contenedores, y registrar sus eventos. |
| Flota | `/gerente/flota` | Consultar los buques y cambiar su estado. |
| Mantenimientos | `/gerente/flota/mantenimientos` | Dar seguimiento a los trabajos de cada buque. |
| Incidentes | `/gerente/incidentes` | Revisar incidentes, inspecciones del escáner y turnos. |
| Tableros | `/gerente/tableros` | Ver los tableros que publica Administración. |
| Reportes | `/gerente/reportes` | Consultar ingresos, costos y ganancia, y exportarlos. |
| Soporte | `/gerente/soporte` | Responder las solicitudes recibidas. |
| Mi perfil | `/gerente/perfil` | Cambiar los datos de la cuenta y la contraseña. |

El menú lateral agrupa las secciones en Operación, Análisis y Ayuda, y muestra cuántas alertas hay pendientes. Al pie están Mi perfil, el tema claro u oscuro, Cerrar sesión y el botón para contraerlo. En pantallas de hasta 820 px se convierte en una barra superior con menú desplegable.

## Cómo funciona cada pantalla

### Inicio

1. **Cifras:** viajes en curso, puntualidad, buques activos y ocupación por peso.
2. **Requiere atención:** alertas, viajes pasados de fecha, incidentes y solicitudes de soporte en una sola lista. Cada fila abre la pantalla donde se resuelve.
3. **Viajes en curso** y **posición de los buques** en un mapa.
4. **Estado de los viajes** y contenedores en camino por ruta.
5. **Carga por mes** e **incidentes recientes.**

Los datos se vuelven a consultar cada 60 segundos mientras la pestaña está a la vista. Si una consulta falla, se conserva la última información y se avisa.

### Alertas

```mermaid
flowchart LR
  A[Nueva] -->|Atender| B[En atención]
  B -->|Marcar resuelta| C[Resuelta]
  A -->|Cerrar caso| C
  B -->|Cerrar caso| C
```

La lista agrupa las alertas por estado (nuevas, en atención, resueltas) e indica cuántos días de atraso lleva cada viaje. Al elegir una se abre un panel con el globo de su ruta (o el buque en el taller y el trabajo atrasado, si es un mantenimiento), quién la cambió y cuándo, qué pasa si se cierra el caso y las acciones. `?alerta=<referencia>` abre una directamente; así llegan Inicio y el aviso emergente.

| Acción | Qué cambia |
|---|---|
| Atender | La alerta pasa a «En atención». |
| Marcar resuelta | Solo se cierra la alerta. |
| Cerrar caso | También cambia lo que la causó: resuelve sus incidentes y, si el viaje iba con retraso, lo devuelve a «En ruta». Antes de confirmar se explica cada efecto. |

Fuera de esta pantalla, un aviso emergente anuncia las alertas nuevas, con sonido opcional. La búsqueda de novedades se repite cada 30 segundos. Si otra persona cambia una alerta al mismo tiempo, la lista se actualiza y se avisa.

### Mapa en vivo

Ocupa toda la pantalla y se actualiza cada minuto. `?buque=CÓDIGO` abre ese buque: la dirección se puede guardar o compartir.

- **Flota.** Buques en viaje o por zarpar. Primero los que hay que revisar, con el motivo escrito: incidente abierto, atraso, sin reportar, fuera de ruta, dentro de una zona de alerta o mal tiempo en camino. El mapa muestra los mismos buques que la lista.
- **Ventana del buque.** Cuándo llegaría y cuánto antes o después de lo previsto, dónde está (y si la posición fue reportada o calculada), mar en su ruta por día, carga, clientes e incidentes.
- **Puertos.** Qué buques llegan y salen de cada uno y cuándo.
- **Línea de tiempo.** Mueve la flota hasta 15 días atrás o hasta la última llegada calculada. Es un cálculo con la ruta y la velocidad, no una grabación. Los puntos de colores son las llegadas: al pulsar uno, el mapa salta a ese momento. La barra espaciadora reproduce o pausa.
- **Buques encimados.** De lejos se ven como uno con su cantidad; al pulsarlo, el mapa se acerca y se separan.
- **Excel.** El botón junto al buscador descarga los buques de la lista con sus fechas y lo que hay que revisar.
- **Planificar ruta.** Distancia por mar entre dos puertos, días de navegación y llegada según la velocidad.
- **Zonas.** Gerencia crea puntos de control y zonas de alerta como punto, círculo o contorno. El servidor anota en «Registro» cada entrada, salida y desvío, aunque nadie tenga el mapa abierto.
- **Capas.** Mapa o satélite, plano o globo, rutas, olas y viento, zonas y carta náutica.
- **Medir** y **pantalla completa.**

### Cargas

- Se busca por contenedor, precinto, cliente, buque o ruta, y se filtra por ciudad de origen y de destino. El destino solo ofrece ciudades con cargas desde el origen elegido.
- «Nueva carga» y el botón de editar abren el mismo formulario; si falta algo, cada campo dice qué y el foco va al primero.
- Un clic en la fila abre su detalle con tres apartados: datos (con la ruta del viaje en el globo), eventos y manifiesto. El manifiesto se descarga en PDF o en texto. Las acciones quedan siempre al pie del panel.

### Flota

**Buques** muestra la situación de la flota y la lista, que se exporta en Excel. Un clic en la fila abre la ficha del buque: su viaje en el globo, sus datos, cuántos viajes terminó y sus mantenimientos. Desde ahí, «Cambiar estado» modifica el estado del registro y el operativo, no los demás datos.

**Mantenimientos** separa vencidos, pendientes y completados. Se puede editar, completar o reabrir un trabajo. Completarlo puede devolver el buque al servicio; en ese caso se avisa antes.

### Incidentes

| Vista | Qué muestra | Filtros |
|---|---|---|
| Incidentes | Tipo, viaje, gravedad y estado; el detalle permite cambiarlo | Estado |
| Inspecciones | Últimas 50 lecturas del escáner, con foto si existe | Estado del sello |
| Turnos | Jornadas de los operadores, con sus escaneos e incidentes | Operador, tipo de turno y estado |

Cambiar el estado de un incidente grave o de retraso pide confirmación y explica las consecuencias sobre el viaje y sus alertas. Su detalle se descarga como informe en PDF.

### Tableros

1. **Elegir:** cada tablero es una tarjeta con una miniatura de sus gráficas. Si hay varios, se buscan por nombre o se filtran por tipo.
2. **Abrir:** un clic en la tarjeta lo abre con el menú contraído; el botón de al lado lo abre en pantalla completa. Las flechas junto al nombre pasan al tablero anterior o siguiente, también en pantalla completa.
3. **Consultar:** el nombre y los filtros de fecha, ruta y estado van en una fila compacta. Al pulsar un segmento, barra o punto, el resto del tablero se filtra por él; lo elegido crece un poco y lo demás se atenúa, sin que el tablero se mueva. Para quitar el filtro: otro clic en lo mismo, doble clic, Esc o la etiqueta con × de esa tarjeta. «Ver viajes» muestra la lista filtrada.
4. **Descargar:** el botón de la barra crea un informe PDF del tablero con los filtros aplicados, sus gráficas y sus valores (las listas largas traen las primeras 24 filas y el total). Cada gráfica también tiene su «Descargar PDF».

El tablero abierto queda en la dirección (`?tablero=<id>`), así que se puede recargar o volver atrás. Un tablero sin gráficas aparece como «Sin contenido» y no se puede abrir. En pantallas pequeñas los indicadores van de dos en dos, las gráficas ocupan todo el ancho y los filtros se despliegan con un botón.

### Reportes

Muestra ingresos, costos, ganancia y viajes completados de los últimos 30 días, 90 días, un año o un rango de fechas. La gráfica mensual (ingresos, costos o ganancia) y la carga por ruta completan el resumen, junto con el balance de los mismos meses; la gráfica mensual no cambia con el periodo. Al pulsar un mes se ve su detalle; otro clic, doble clic o Esc lo cierran.

| Salida | Contenido |
|---|---|
| PDF | Cifras principales, últimos meses, carga por ruta y QR; con vista previa para imprimir. |
| Excel | Las mismas tres secciones, una por hoja, con totales y filtros. |
| CSV | Un viaje por fila, listo para abrirse en Excel en español. |
| Copiar enlace | La dirección de ese mismo periodo. Quien la abra necesita una cuenta de Gerente. |

### Soporte

Reúne las solicitudes de clientes, operadores y otros usuarios. Se busca por código, asunto o remitente y se filtra por estado. Cada una se abre en una ventana de chat, abajo a la derecha, que se puede minimizar y sigue abierta al cambiar de página. Los mensajes nuevos llegan solos en unos segundos. Desde ahí también se marca resuelta, se cierra o se reabre.

### Mi perfil y cerrar sesión

Se editan el nombre y los datos de contacto; la contraseña se cambia aparte y exige la actual. Cerrar sesión pide confirmación, borra la sesión del navegador y la anula en el servidor.

## Diferencias con Administrador

Los dos roles comparten pantallas; el Gerente vigila y da seguimiento, y Administración configura y elimina.

| Sección | Gerente | Administrador |
|---|---|---|
| Alertas | Las atiende y cierra | No tiene esta pantalla |
| Cargas | Crea y edita; elige entre los clientes que ya tienen cargas o escribe su identificador | También elimina y elige entre todos los clientes |
| Buques | Solo cambia el estado | Crea, edita y elimina |
| Mantenimientos | Edita, completa y reabre | También programa y elimina |
| Incidentes | Cambia el estado | También elimina |
| Tableros | Ve los publicados para su cuenta o para todos | Los crea, edita y publica |
| Reportes y Soporte | Igual | Igual |
| Viajes, Puertos, Usuarios, Cotizaciones y Auditoría | No disponibles | Disponibles |

Si un Gerente abre una dirección de Administración, vuelve a su Inicio.

## Elementos comunes

- **Listas:** tabla en pantallas amplias y tarjetas en las pequeñas, con 12 registros por página.
- **Estados:** rojo requiere atención, ámbar está pendiente, azul está en curso y verde está resuelto.
- **Tema claro y oscuro:** la elección se recuerda en el navegador, igual que el menú contraído.
- **Ventanas:** se cierran con la ×, «Cancelar» o Esc. En pantallas muy bajas, los botones siguen a la vista.
- **Animaciones:** duran entre 120 y 180 ms y se desactivan si el equipo pide movimiento reducido.
- **Fechas:** se muestran en hora de Ecuador (UTC−5).
- **Carga y errores:** cada pantalla indica cuándo está cargando, cuándo no hay datos y cuándo algo falla.

## Estructura del código

Todo está en `frontend_navi/src/app/web`. Lo exclusivo del Gerente vive en `gerente/`; lo que comparte con Administración, en `shared/` y `acceso/`.

```text
gerente/
  gerente.routes.ts             rutas y redirecciones de direcciones antiguas
  gerente.guard.ts              protección por rol
  gerente-navigation.ts         secciones del menú lateral
  gerente-shell.*               marco: menú, aviso de alertas y menú contraído al ver un tablero
  inicio/                       pantalla de Inicio; operacion.ts calcula sus cifras
  alertas/                      lista, aviso emergente, sonido y AlertasStore
  flota/                        pestañas de Buques y Mantenimientos
  tableros/                     tarjetas y visor de tableros
  reportes/                     página de reportes

shared/ (lo que usa el Gerente)
  api/                          llamadas al backend y listas con carga y error
  cargas/ mantenimientos/ incidentes/ soporte/ perfil/    páginas comunes con Administración
  operacion/                    lista de buques y resumen de flota
  paneles/                      lienzo, filtros, mapa y datos de los tableros
  reportes/                     consulta, PDF y Excel de los reportes
  charts/                       gráficas
  documentos/                   manifiesto, hojas de Excel, CSV y PDF
  ui/                           menú, ventanas, formatos, paginación, tema y estilos comunes

acceso/
  web-session.service.ts        sesión del usuario
  web-role.guard.ts             comprobación del rol
```

Tres puntos de partida para hacer cambios:

- **Menú:** `gerente-navigation.ts`. Una sección nueva necesita además su ruta en `gerente.routes.ts`.
- **Aspecto general:** `shared/ui/web-chrome.scss` (colores y marco) y `shared/ui/web-components.scss` (botones y controles), `web-data.scss` (listas y tablas) y `web-overlays.scss` (ventanas). También afectan a Administración.
- **Diferencias por rol:** las páginas comunes preguntan por `isAdmin()` antes de mostrar una acción exclusiva.

Está hecho con Angular 22 (componentes independientes y signals) e Ionic 9. Las gráficas usan ECharts; el mapa de los tableros, Leaflet; el mapa en vivo, MapLibre; y los documentos, pdfmake y ExcelJS, que solo se descargan cuando hacen falta. El funcionamiento interno de los tableros está en [ARQUITECTURA-WEB.md](ARQUITECTURA-WEB.md#tableros).

## Datos del backend

La web consulta la API de NestJS y no guarda información de negocio. Cada llamada pasa por `webRequest`, que agrega el token y espera 10 segundos como máximo.

| Pantalla | Consulta | Modifica |
|---|---|---|
| Inicio | `GET /kpis/resumen`, `/viajes`, `/soporte` y las de Alertas | — |
| Alertas | `GET /kpis/alertas-activas`, `/alertas-web`, `/alertas-web/eventos`, `/viajes` y `/buques` | `PATCH /alertas-web/:id/estado`, `DELETE /kpis/alertas-activas/:id` |
| Cargas | `GET /cargas`, `/viajes` y `/cargas/:id/manifiesto` | `POST /cargas`, `PATCH /cargas/:id`, `POST /cargas/:id/eventos` y `PATCH /cargas/:id/eventos/:indice` |
| Flota | `GET /buques`, `/buques/resumen-flota` y `/buques/exportar-csv` | `PATCH /buques/:id` |
| Mantenimientos | `GET /mantenimientos` | `PATCH /mantenimientos/:id` y `/mantenimientos/:id/estado` |
| Incidentes | `GET /incidentes`, `/incidentes/:id`, `/escaner/historial` y `/auth/turnos` | `PATCH /incidentes/:id/estado` |
| Tableros | `GET /paneles/asignados`, `/viajes` y la fuente de cada indicador | — |
| Reportes | `GET /kpis/reportes` y `/kpis/reportes/rango`; con `/exportar-csv` al descargar | — |
| Soporte | `GET /soporte` | `POST /soporte/:id/mensajes`, `PATCH /soporte/:id/estado` |
| Mi perfil | `GET /auth/perfil` | `PATCH /auth/perfil`, `PATCH /auth/cambiar-password` |
| Cerrar sesión | — | `POST /auth/logout` |

Los parámetros y respuestas de cada ruta están en [API_CONTRACT.md](../API_CONTRACT.md).

**Sesión y seguridad**

1. Al ingresar, el token se guarda en `sessionStorage`, así que termina al cerrar la pestaña.
2. Antes de abrir una pantalla, la web confirma el rol con `GET /auth/perfil`, como máximo una vez por minuto.
3. Si el token vence, se vuelve a la página de acceso.
4. Ocultar un botón no es la protección: el backend comprueba el rol en cada petición.

## Probarlo en tu equipo

Levanta la API y la web como indica el [README](../../README.md#cómo-abrirlo-en-tu-equipo); ahí también está la cuenta de prueba del Gerente. Antes de entregar un cambio, ejecuta desde `frontend_navi`:

```sh
npm run lint
npm test -- --watch=false
npm run build
```

## Límites actuales

- El backend guarda los indicadores y los reportes por periodo hasta 5 minutos, así que un cambio reciente puede tardar en verse ahí.
- La posición de un buque es la última registrada, no un seguimiento GPS en vivo.
- Gerencia no puede consultar la lista de usuarios; por eso, al crear una carga, solo ve clientes con cargas previas.
- Los indicadores de un tablero que usan cotizaciones requieren permisos de Administración.
