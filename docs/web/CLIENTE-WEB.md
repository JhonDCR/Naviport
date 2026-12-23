# Web del Cliente

El portal del Cliente es el área web donde una empresa importadora sigue sus contenedores, acepta cotizaciones y consulta a NaviPort. Se entra por `/portal-cliente` con una cuenta de rol `cliente`.

**Contenido:** [Pantallas](#pantallas) · [Cómo funciona cada pantalla](#cómo-funciona-cada-pantalla) · [Elementos comunes](#elementos-comunes) · [Estructura del código](#estructura-del-código) · [Datos del backend](#datos-del-backend) · [Probarlo en tu equipo](#probarlo-en-tu-equipo) · [Límites actuales](#límites-actuales)

## Pantallas

| Pantalla | Ruta | Para qué sirve |
|---|---|---|
| Inicio | `/portal-cliente` | Ver qué envíos hay en curso y qué necesita atención. |
| Envíos | `/portal-cliente/envios` | Buscar y filtrar contenedores, y descargar la lista en Excel. |
| Detalle del envío | `/portal-cliente/envios/:id` | Ver el recorrido y el historial de un contenedor, y descargar su manifiesto. |
| Cotizaciones | `/portal-cliente/cotizaciones` | Pedir un precio, seguir la solicitud y aceptarla. |
| Ayuda | `/portal-cliente/soporte` | Enviar consultas y leer las respuestas. |
| Avisos | `/portal-cliente/notificaciones` | Leer las novedades de envíos y cotizaciones. |
| Mi perfil | `/portal-cliente/perfil` | Cambiar los datos de la cuenta y la contraseña. |

La barra superior lleva a Inicio, Envíos, Cotizaciones y Ayuda. A la derecha hay cuatro íconos: Avisos, tema claro u oscuro, Mi perfil y Cerrar sesión. En pantallas de hasta 960 px, estas cuatro secciones pasan a una barra inferior.

## Cómo funciona cada pantalla

### Inicio

1. **Cifras:** envíos en curso, con retraso y entregados, y cotizaciones por aceptar. Cada cifra abre la lista ya filtrada.
2. **Envíos en curso:** hasta seis, con su ruta y avance. Empieza por el próximo en llegar.
3. **Calendario de llegadas:** hasta siete envíos en una línea de tiempo. La línea punteada marca los días que pasaron desde la fecha prevista.
4. **Requiere tu atención:** retrasos y cotizaciones por aceptar.
5. **Novedades:** los últimos avisos.

Las secciones sin datos no aparecen. Si falla una consulta secundaria, Inicio muestra el resto y avisa qué faltó.

### Envíos

- Se filtra por estado, destino o texto (contenedor, buque o puerto), y se ordena por llegada o por código.
- La columna de avance muestra la barra y su porcentaje.
- Se muestran 10 envíos por página. «Ver detalles» o un clic en la fila abre el envío.
- El buscador de la barra superior lleva aquí con el texto ya aplicado.

**Descargar Excel** crea `naviport-envios-AAAA-MM-DD.xlsx` con todos los envíos que cumplen los filtros, no solo los de la página visible. El archivo incluye título, cliente, fecha, filtro aplicado y una tabla con fechas reales y filtros de Excel.

### Detalle del envío

Muestra la ruta, los datos del contenedor y el historial de movimientos, del más reciente al más antiguo. Cada movimiento se marca según lo que se sabe de él:

| Situación | Qué se muestra |
|---|---|
| Ya ocurrió | La hora |
| Está por ocurrir | «Previsto» |
| Su fecha pasó y nadie lo confirmó | «Sin confirmar» |

Si todo lo registrado ya ocurrió y el envío no ha llegado, el historial empieza con el **siguiente paso**: el zarpe desde el puerto de origen si el viaje está programado, o el arribo al destino con su fecha prevista. Si el viaje va con retraso, el paso se marca en rojo y avisa que la naviera confirmará la nueva fecha. La app móvil cierra su línea de tiempo con el mismo paso (`shared/siguiente-paso.ts`).

Si hay más de cinco movimientos, un botón muestra el resto. Acciones disponibles:

- **Manifiesto:** abre un panel lateral con el resumen y el botón para descargarlo en PDF. La hoja A4 incluye consignatario, contenedor, ruta, historial y estado en aduana.
- **Calendario:** descarga la llegada como archivo `.ics`. Solo aparece si la fecha prevista aún no pasó.
- **Consultar:** abre Ayuda con el contenedor ya escrito.

### Cotizaciones

```mermaid
flowchart LR
  A[En revisión] -->|Administración fija el precio| B[Por aceptar]
  A -->|Administración la rechaza| C[Rechazada]
  B -->|El cliente la revisa y acepta| D[Aceptada]
```

1. **Solicitar cotización:** el cliente indica origen y destino (con un botón para intercambiarlos), tipo de contenedor, cantidad de contenedores (1 a 500), peso total en toneladas, mercancía, productos y requisitos especiales opcionales. Cada campo muestra su error debajo y, al enviar con errores, el foco va al primero. La app móvil pide los mismos datos con las mismas reglas (`shared/formularios-cliente.ts`) y envía el mismo detalle a Administración.
2. **Espera:** la solicitud queda «En revisión» hasta que Administración responde. La respuesta llega también como aviso.
3. **Revisar y aceptar:** un panel lateral muestra ruta, carga, condiciones y total antes de confirmar. Cualquier cotización se abre en ese mismo panel con «Ver detalle» y, si ya tiene precio, se descarga en PDF. Si la respuesta tiene siete días o más, lo advierte.

Aceptar una cotización **no** crea un envío ni reserva espacio en un buque; eso lo coordina Administración.

### Ayuda

Reúne accesos directos, el formulario de consulta, las consultas enviadas con su respuesta, preguntas frecuentes y el significado de cada estado. Los cuatro temas (Mi envío, Aduana, La página, Otra consulta) se ven en columnas iguales, sin partirse en dos líneas. El asunto necesita al menos 4 caracteres y el mensaje, 10; cada error aparece bajo su campo. «Escribir a un agente» en la app móvil ofrece los mismos temas («La app» en lugar de «La página»), prioridad y contenedor opcional.

### Avisos

Se agrupan por día y se filtran por sin leer, envíos o cotizaciones. Cada uno enlaza a su envío o cotización, y se marca como leído al abrirlo o con «Marcar todo como leído». El punto rojo de la campana indica que hay avisos sin leer.

### Mi perfil

Permite editar nombre, teléfono y datos de la empresa, e indica qué falta por completar. El RUC, si se escribe, debe tener 13 dígitos sin espacios ni guiones; la app móvil aplica la misma regla. Los cambios se guardan o se descartan juntos. La contraseña se cambia aparte y exige escribir la actual.

### Cerrar sesión

El ícono de la puerta pregunta «¿Desea cerrar sesión?». Con «Sí», se borra la sesión del navegador, se anula en el servidor y se vuelve a la página pública.

## Elementos comunes

- **Estados de un envío:** Programado (ámbar), En ruta (azul), Con retraso (rojo) y Entregado (verde).
- **Tema claro y oscuro:** sigue la preferencia del equipo hasta que se elige uno; esa elección se recuerda en el navegador.
- **Ventanas:** se cierran con la ×, «Cancelar» o la tecla Esc.
- **Animaciones:** duran entre 120 y 180 ms y se desactivan si el equipo pide movimiento reducido.
- **Fechas:** se muestran en hora de Ecuador (UTC−5) y con el mismo formato que la app móvil: «23 dic 2026» y, con hora, «15 dic 2026 · 18:03».
- **Contraste:** el texto secundario cumple AA (4.5:1) sobre fondo, tarjetas y cabeceras de tabla en ambos temas.
- **Carga y errores:** cada pantalla indica cuando está cargando, cuando no hay datos y cuando algo falla.

## Estructura del código

Todo está en `frontend_navi/src/app/web`. Lo exclusivo del Cliente vive en `cliente/`; lo que comparte con otros roles, en `shared/` y `acceso/`.

```text
cliente/
  cliente.routes.ts             rutas y protección por rol
  portal-cliente-shell.*        marco: barra superior, barra inferior y estilos comunes
  cliente.page.*                consulta los datos de Inicio, Envíos, Detalle y Avisos
  inicio/                       pantalla de Inicio y calendario de llegadas
  mis-envios.component.*        lista de envíos
  envios-excel.ts               archivo de Excel
  detalle-envio.component.*     detalle y ventana del manifiesto
  arrival-calendar.ts           archivo .ics de la llegada
  cotizaciones/ soporte/ avisos/
  envio.ts                      textos, colores, fechas y avance de un envío
  avisos-pendientes.service.ts  avisos sin leer de la campana
  buscar-envio · ruta-envio · paginas · vacio    piezas reutilizables

shared/ (lo que usa el Cliente)
  api/web-api.ts                todas las llamadas al backend
  cotizaciones/quotes.page.ts   lógica de cotizaciones, común con Administración
  documentos/                   manifiesto y su PDF
  perfil/                       pantalla de perfil de los tres roles
  ui/                           tema, ventanas, logo y colores de los documentos

acceso/
  web-session.service.ts        sesión del usuario
  web-role.guard.ts             comprobación del rol
```

Dos puntos de partida para hacer cambios:

- **Aspecto general:** `portal-cliente-shell.component.scss` define tarjetas, botones, estados y ventanas para todas las pantallas.
- **Logo y colores de los documentos:** `shared/ui/brand.ts`. Para usar el logo definitivo, se reemplaza su SVG.

Está hecho con Angular 22 (componentes independientes y signals) e Ionic 9. ExcelJS y pdfmake generan los documentos y solo se descargan cuando hacen falta.

## Datos del backend

La web consulta la API de NestJS y no guarda información de negocio. Cada llamada pasa por `webRequest`, que agrega el token y espera 10 segundos como máximo.

| Pantalla | Consulta | Modifica |
|---|---|---|
| Inicio | `GET /cargas/resumen-cliente`, `/cargas/mis-cargas`, `/cargas/notificaciones` y `/cotizaciones/mias` | — |
| Envíos | `GET /cargas/mis-cargas` | — |
| Detalle | `GET /cargas/:id` y `/cargas/:id/manifiesto` | — |
| Cotizaciones | `GET /cotizaciones/mias` | `POST /cotizaciones`, `PATCH /cotizaciones/:id/aceptar` |
| Ayuda | `GET /soporte/mis-tickets` y `/cargas/mis-cargas` | `POST /soporte` |
| Avisos | `GET /cargas/notificaciones` | `PATCH /cargas/notificaciones/:id/leer` y `/leer-todas` |
| Mi perfil | `GET /auth/perfil` | `PATCH /auth/perfil`, `PATCH /auth/cambiar-password` |
| Cerrar sesión | — | `POST /auth/logout` |

Los parámetros y respuestas de cada ruta están en [API_CONTRACT.md](../API_CONTRACT.md).

**Sesión y seguridad**

1. Al ingresar, el token se guarda en `sessionStorage`, así que termina al cerrar la pestaña.
2. Antes de abrir una pantalla, la web confirma el rol con `GET /auth/perfil`, como máximo una vez por minuto.
3. Si el token vence, se vuelve a la página de acceso.
4. El backend es quien decide qué puede ver cada cuenta: un cliente no puede abrir envíos de otro.

## Probarlo en tu equipo

Levanta la API y la web como indica el [README](../../README.md#cómo-abrirlo-en-tu-equipo); ahí también está la cuenta de prueba del Cliente. Antes de entregar un cambio, ejecuta desde `frontend_navi`:

```sh
npm run lint
npm test -- --watch=false
npm run build
```

## Límites actuales

- El avance de un envío se calcula con sus fechas de salida y llegada; no es una posición GPS.
- El precio de una cotización lo fija Administración; no hay tarifa automática.
- La lista de cotizaciones llega hasta 100 solicitudes, el máximo que devuelve la API.
- El pago simulado existe en la API, pero la web del Cliente no lo usa.
