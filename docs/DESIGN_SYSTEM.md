# Guía de Diseño y Figma a Código — NaviPort (OceanTrack)

Esta guía orienta a los **2 desarrolladores Frontend** y a los agentes de IA para traducir con fidelidad pixel-perfect los diseños de **Figma** a componentes nativos de **Ionic 9 + Angular 22**.

---

## 1. Tokens de Diseño Oficiales (Extraídos de Figma)

### 1.1 Paleta de Colores
| Nombre del Token | Variable CSS | Hexadecimal | Uso en la Aplicación |
| :--- | :--- | :--- | :--- |
| **Primario** | `--ion-color-primary` / `--navi-color-primary` | `#005cff` | Azul eléctrico marítimo. Botones principales, barra de progreso activa, tabs seleccionados |
| **Acento / Secundario** | `--ion-color-secondary` / `--navi-color-accent` | `#ffb703` | Amarillo ámbar. Tag `EN RUTA` y marcador del buque sobre el mapa real. El pin de las barras de progreso es un disco blanco con borde azul |
| **Texto Principal** | `--navi-text-principal` | `#1f2937` | Títulos, nombres de puertos, identificadores `#BU-...`, texto oscuro |
| **Texto Secundario** | `--navi-text-secundario` | `#6b7280` | Subtítulos, labels "Origen", "Destino", textos de apoyo y placeholders |
| **Fondo General** | `--ion-background-color` | `#f3f6f8` | Fondo suave de toda la app móvil |
| **Cards / Superficie** | `--ion-card-background` | `#ffffff` | Tarjetas de rutas, métricas, modales e inputs |
| **Navbar Flotante** | `--navi-navbar-dark` | `#111827` | Barra de navegación inferior oscura tipo píldora flotante |
| **Track de Progreso** | `--navi-progress-track` | `#c3c4c7` | Barra gris inactiva de las rutas marítimas |
| **Éxito / Confianza IA**| `--navi-good-bg` / `--navi-good-text` | `#defde2` / `#418e4a` | Badges de confianza IA (ej. `85%`) |

### 1.2 Tipografía
- **Familia tipográfica**: Google Font **`Poppins`** (`weights: 300, 400, 500, 600, 700`).
- **Títulos de Pantalla / Hero**: `Poppins Bold` 20px - 24px.
- **Títulos de Tarjeta / Rutas**: `Poppins Bold` 16px.
- **Labels y Estado**: `Poppins Bold` 10px - 14px en mayúsculas (`text-transform: uppercase`).
- **Cuerpo y Fechas**: `Poppins Regular` 12px - 14px.

### 1.3 Radios de Borde (Border Radius)
- **Tarjetas de Envíos y Métricas**: `border-radius: 24px;`
- **Píldora del Navbar y Botones Principales**: `border-radius: 99px;`
- **Badges de Estado y Tags**: `border-radius: 12px;`
- **Modales e Hojas Inferiores (Action Sheets)**: `border-radius: 24px 24px 0 0;`

### 1.4 Sombras
- **Tarjetas**: `box-shadow: 0px 4px 4px 0px rgba(0, 0, 0, 0.1);`
- **Píldoras y Botones**: `box-shadow: 0px 3px 4.6px 0px rgba(0, 0, 0, 0.25);`

---

## 2. Mapa de Pantallas Móviles y Asignación

### Frontend Dev 1 (Vistas Principales y Navegación Core)
1. **`Introduccion` (Onboarding / Splash)** (`node-id: 14:3`):
   - Ilustración central de logística marítima.
   - Eslogan: *"Importaciones Fáciles, Negocios Inteligentes"*.
   - Botón CTA: *"Empezar"* con radio `99px` y flecha indicadora.
2. **`Inicio` (Home Cliente)** (`node-id: 17:342`):
   - Cabecera: Avatar circular con inicial `"G"`, saludo *"Hola, Gary Industries"*, campana de notificaciones.
   - Tarjeta Principal de Ruta:
     - Header con status badge `#ffb703` (`EN RUTA`) y código `#BU-1234XYZ`.
     - Origen: `Shanghai (Terminal Yangshan - CHN)` con fecha de salida.
     - Destino: `Guayaquil (Puerto Marítimo - ECU)` con fecha estimada de llegada.
     - Barra de progreso bicolor (`#005cff` sobre fondo `#c3c4c7`) con ícono de barco.
   - Tarjetas de métricas rápidas (KPIs).
   - Barra de navegación inferior flotante (`#111827`) con píldora activa azul (`#005cff`).
3. **`Seguimiento` (Tracking de Envíos)** (`node-id: 30:77`):
   - Barra de búsqueda: *"Buscar contenedores/buques..."* con botón de filtros.
   - Filtros de estado tipo segmentos: `[ En Curso ]` (activo con fondo azul) y `[ Completados ]`.
   - Lista scrolleable de tarjetas de buques activos (Shanghai -> Guayaquil, Miami -> Guayaquil).
   - Badge de tiempo restante (ej. *"Llegada: 5 días (3 Jul)"*).

### Frontend Dev 2 (Vistas Operativas, Detalle, Cámara IA y Servicios)
4. **`Inicio Empleado` (Home Operador)** (`node-id: 31:372`):
   - Cabecera: Foto de perfil, indicador *"Turno activo"*, saludo *"Hola, Gary Barreiro"*.
   - Botón de acción rápida: *"Reportar Incidente"* (`Avería, precinto o sello roto`).
   - Métrica de rendimiento diario: *"Rendimiento / Escaneos hoy: 32"*.
   - Lista de *"Últimos Registros"* con estado de verificación `OK`.
   - Botón flotante central para abrir la cámara/escáner.
5. **`Scan Camara` (Escáner de Contenedores con IA)** (`node-id: 32:833`):
   - Visor de cámara en vivo con visor de encuadre óptico.
   - Indicador inferior de procesamiento: *"Analizando imagen... Inspección óptica de contenedor"*.
   - Badge de confianza de IA: `85%` (fondo `#defde2`, texto `#418e4a`).
   - Tarjeta inferior deslizante con el código detectado (`#CN-9823`), ruta actual (`En Tránsito - Océano Pacífico`), y estimación de días.
   - Texto de guía al operador: *"Mantén la cámara firme y alineada a los dígitos en fondo liso"*.
6. **`Detalle Pedido`** (`node-id: 19:543`):
   - Información técnica del contenedor (Seco / Refrigerado, peso en toneladas).
   - Timeline vertical interactivo de eventos (Recogido en fábrica -> En patio de contenedores -> A bordo -> En tránsito marítimo -> Desembarque en Guayaquil).
7. **`Perfil` (Configuraciones)** (`node-id: 29:119` / `32:986`):
   - Información de la empresa o datos de empleado.
   - Toggles nativos de Ionic: *Notificaciones Push*, *Modo Oscuro*.
   - Botón de cerrar sesión (revocación de token en Redis).

### Implementación móvil vigente (convenciones comunes)
- **Tokens** (`src/theme/movil.scss`): todo el color y el ritmo de la app sale de variables `--m-*`: fondos (`--m-bg`, `--m-surface`, `--m-surface-2`), tinta (`--m-ink`, `--m-ink-2`, `--m-ink-3`), divisores (`--m-line`, `--m-line-strong`), acento (`--m-accent`, y `--m-accent-fill` para el relleno de botones), estados (`--m-ok`, `--m-warn`, `--m-danger`, `--m-violet`), radios, margen de página (`--m-page-x`, 20 px), separación entre secciones (`--m-section`) y altura de toque (`--m-touch`, 44 px). `html.navi-dark` redefine los mismos tokens: las pantallas no llevan reglas oscuras propias ni `!important`. Cero neón: en oscuro los estados van en tonos medios y menos saturados que en claro (la pauta de Material para fondos oscuros): azul `#6f9ef0` (relleno de botón `#2f68d8`, blanco encima 5,1:1), verde `#58b583`, ámbar `#d9a347`, rojo `#e8716e` y violeta `#a294ec`, todos ≥ 5,8:1 sobre `#000`, `#111` y `#16181c`. Los colores `success` / `warning` / `danger` de Ionic (avisos con color, giradores) se redefinen dentro de la app con esos mismos tonos sobrios, en claro y en oscuro, en lugar del verde y el ámbar brillantes por defecto. `--m-ok-soft`, `--m-warn-soft` y `--m-danger-soft` son los fondos tenues de estado; el texto encima va siempre en tinta. Los nombres antiguos (`--navi-bg-app`, `--navi-surface-card`, …) se mapean a los nuevos dentro de la app móvil.
- **Superficies**: superficies planas, sin borde ni sombra. Una lista es un `.m-group` con filas separadas por un divisor fino, no una tarjeta por elemento. `.m-hero` se usa una vez por pantalla, para lo que manda: el embarque destacado del Cliente y el viaje en operación del Operador. Es la misma superficie (`--m-surface`) con borde fino (`--m-line`), sin acentos de color; destaca por jerarquía (código grande, ruta y seguimiento), no por una caja oscura. En oscuro queda en carbón `#111` con borde `#2f3336`.
- **Seguimiento de un vistazo** (`.m-track`): el riel de avance con su % discreto al lado y, debajo, el tramo actual a la izquierda («En el mar», «Desembarque en puerto», «Zarpa el …») y la llegada a la derecha («Llega en 5 días · 26 dic 2026»), en rojo si va con retraso. El tramo nunca repite la etiqueta de estado. Las tarjetas llevan solo identificador, ruta, estado, avance y una fecha; buque, terminales y salida viven en el detalle.
- **Tipografía**: `.m-title` (28 px) para el título de la pantalla, `.m-eyebrow`, `.m-h2`, `.m-body`, `.m-meta` y `.m-figure` para las cifras. Números, fechas y códigos con dígitos tabulares.
- **Estados**: `.m-status` (punto y texto en el color del estado, sin relleno pastel). Las `ion-badge.navi-badge` de la app adoptan ese mismo aspecto. Las notas en línea (`.m-note`, con `--warn` o `--danger`) van sin caja: solo cambia el color del icono.
- **Piezas**: avance de viaje `.m-progress` (riel de 4 px y punto en la posición actual, `--p` de 0 a 1), cifras en fila con divisores `.m-stats`, chips de filtro `.m-chips` / `.m-chip` (el activo en tinta), botón redondo de icono `.m-icon-btn`, hoja de ventana `.m-sheet` / `.m-sheet-head`, esqueletos `.navi-skeleton`, estado vacío `.navi-empty` y encabezado de sección `.m-section-head`.
- **Datos de prueba**: `movil/demo.pipe.ts` (`sinDemo`, `esDemo`) quita el prefijo `DEMO-` / `DEMO ·` de códigos, buques y textos. Donde importa, la pantalla añade una etiqueta pequeña `.demo-tag` junto al código.
- **Botones**: `.navi-btn` con `--primary` (una acción principal por bloque), `--secondary`, `--tonal`, `--text` y `--danger`, más `--block` y `--sm`. Sin onda de Ionic ni resaltado del navegador: al tocar, el botón baja un poco la opacidad y la escala. Los botones sobre la cámara son translúcidos sobre fondo oscuro.
- **Barra inferior** (`mobile-navbar`): anclada al borde, sobre la superficie lisa (sin cápsula, transparencia ni sombra) y con un divisor fino arriba. Tiene 8 px de respiro sobre los destinos y abajo el área segura del sistema (`--m-dock-bottom`, mínimo 10 px). A los lados usa el margen seguro `--m-page-x`, que crece con `safe-area-inset-left/right` en pantallas curvas. El destino activo lleva el icono relleno, la etiqueta en tinta y una marca corta del acento pegada al divisor; no hay aros ni brillos. Las etiquetas son de una palabra. El shell reserva `--m-dock-space` abajo y `safe-area-inset-top` arriba. Cliente: Inicio · Envíos · Cotizar · Perfil. Operador: Inicio · Escanear · Métricas · Perfil.
- **Acceso**: barra con volver y el logo de cada tema, y el título «Iniciar sesión» o «Crear cuenta», sin párrafos. Los campos van en un solo bloque con divisor y la etiqueta dentro de cada campo; el borde rojo marca el error. Debajo, «Entrar» y el cambio de modo como enlace. El acceso de prueba ocupa una línea al pie.
- **Ventanas**: toda `ion-modal` de la app es una hoja inferior (`class="m-sheet-modal"`, `[breakpoints]="[0, 1]"`). Su alto se ajusta al contenido y se cierra de tres formas: la X de su cabecera, tocando el fondo o deslizando desde el asa. Los `ion-select` se abren como hoja de acciones (`interface="action-sheet"`, clase `m-select-sheet`) con título y botón «Cerrar». Los avisos (`ion-toast.m-toast`) llevan una X para descartarlos.
- **Cliente**:
  - **Inicio**: el envío destacado en `.m-hero` (código y estado, ruta y `.m-track`), dos atajos compactos en píldora (Cotizar flete, Soporte) y una vista previa de hasta tres envíos más, en dos líneas cada uno (código y ruta; estado y llegada).
  - **Envíos**: buscador, chips «En curso» / «Con retraso» / «Entregados» con contador (pasan a otra fila si no caben, nunca se recortan), filas con código, estado, ruta y `.m-track`, y el filtro en una hoja.
  - **Cotizaciones**: «Nueva» (botón compacto) y la ayuda junto al título; pestañas de texto con subrayado «Todas · Por hacer · En revisión · Cerradas» (sin el conteo en 0, caben en una fila desde 360 px). En cada solicitud van el estado, la ruta y el precio como cifra grande, con su acción («Aceptar», «Pagar» o «Comprobante») en la misma fila; si un precio largo no deja sitio, la acción baja de fila. Solo hay texto de apoyo cuando aporta (en revisión, pago fallido, pagada).
    - «Pagar» no cobra de inmediato: abre la hoja «Confirmar pago» con un resumen corto (ruta, carga, total), el respaldo «Pago de prueba: no se hace ningún cargo» y los botones «Volver» / «Confirmar pago».
    - «Probar rechazo del pago» queda fuera del flujo principal, dentro de «Ver solicitud», y solo en desarrollo (`environment.production` falso).
  - **Detalle**: el mapa con volver y el buque en una barra con margen de página, el código, la ruta con su avance, los datos en filas y el historial con puntos finos (sin cortes en el borde).
- **Operador**:
  - **Inicio**: el turno arriba, en la cabecera («En turno · 08:00–16:00»), y el viaje en operación en una franja compacta (código y estado, ruta y `.m-track` con el buque y la llegada prevista).
    - Debajo, «Escanear contenedor» como única acción principal y tres controles secundarios bajos (Registrar hito, Incidente, Terminar turno); terminar el turno pide confirmación.
    - «Hoy»: las cifras del día en una línea (escaneos · correctos · con novedad, con un punto ámbar si hay novedades) y los tres últimos registros en un grupo.
  - **Métricas**: el total del periodo (Hoy / 7 días) como cifra grande. Debajo, un riel que lo reparte por resultado y Correctos · Novedades · Éxito.
  - **Escáner**: conserva la barra inferior de la app. Arriba, la cámara con la fuente de la lectura, el visor centrado con una guía de una línea y los controles de la cámara. Debajo, la hoja de trabajo: una fila de tres acciones del mismo alto (Cámara, Galería, Código; con la cámara abierta, la primera pasa a «Leer», en relleno), el código con etiqueta flotante, el resultado como control segmentado en línea (Sin anomalías · Sello roto · Daño o avería, sin hoja aparte), las observaciones y «Guardar inspección». Las aclaraciones van en la ayuda «?». Los QR y códigos de barras se leen solos; «Leer» usa el OCR. Sin red, la inspección se guarda en el teléfono.
- **Perfiles** (Cliente y Operador): misma estructura y estilos compartidos en `movil/_perfil.scss`. Llevan la inicial, listas agrupadas con divisores insertados, interruptores, «Cerrar sesión» como fila roja y hojas de soporte e historial con filas y divisores. La preferencia de modo oscuro guardada en el servidor manda sobre la del dispositivo.
- **Estados de embarque del cliente**: nombre y explicación corta en `SHIPMENT_STATUS_INFO` (`movil/cliente/client-shipment.mapper.ts`). Un embarque `Programado` muestra el avance en cero. Si la llegada prevista ya pasó, se muestra «por confirmar» con una nota; el ámbar queda para los retrasados.
- **Sin conexión**: aviso fijo arriba en los shells (`app-offline-banner`). Deslizar hacia abajo recarga la pantalla activa en inicio, envíos, cotizaciones, inicio del operador y métricas.
- **Confirmaciones**: `ion-alert` con la clase `navi-alert`.
- **Animación**: solo la entrada de pantalla y la respuesta al toque; respeta `prefers-reduced-motion`.
- **`global.scss`**: solo la base compartida con la web (fondo y variables del modo oscuro, `ion-modal`, `ion-toast`), los contenedores `.navi-mobile-shell` / `.navi-mobile-fullbleed` y las etiquetas `navi-badge`. Las reglas de cada pantalla móvil viven en su componente.

---

## 3. Componentes Ionic Recomendados

| Elemento Figma | Componente Ionic Nativo | Clases / Estilos Recomendados |
| :--- | :--- | :--- |
| **Barra Superior** | `<ion-header class="ion-no-border">` `<ion-toolbar>` | `style="--background: transparent;"` |
| **Tarjeta de Buque** | `<ion-card>` | `class="navi-card"` con `border-radius: 24px` |
| **Buscador** | `<ion-searchbar>` | `mode="ios"` con `border-radius: 12px` |
| **Tabs Flotantes** | `<ion-tab-bar>` | Custom CSS encapsulado con fondo `#111827` y píldora `#005cff` |
| **Tags de Estado** | `<ion-badge>` | `class="navi-badge-accent"` (`#ffb703`) |
| **Barra de Progreso** | `<ion-progress-bar>` | `color="primary"` con valor decimal (`[value]="progreso"`) |
| **Timeline de Eventos**| `<ion-list>` con items conectados | Línea vertical pseudo `::before` y avatars de estado |
| **Cámara** | Servicio `@capacitor/camera` | Acceso nativo y preview en canvas/video |
