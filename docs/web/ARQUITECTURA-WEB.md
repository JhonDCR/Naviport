# Arquitectura de la web NaviPort

Cómo funciona hoy la aplicación web (`frontend_navi/src/app/web`) y la parte del backend que usa. Para reglas y criterios, ver [SPEC-WEB.md](SPEC-WEB.md); para endpoints, [API-Y-DATOS.md](API-Y-DATOS.md).

## Stack

| Pieza | Uso real |
|---|---|
| Angular 22 standalone + signals | Todas las vistas web. El estado de vista se guarda en signals; RxJS solo aparece en puntos de integración con el router. |
| Ionic Angular 9 | `ion-content` en los shells, `ion-icon` e `ionicons`. Los controles de formulario son HTML nativo con las clases `g-*`. |
| ECharts 6 (API modular) | Única fachada de gráficas: `shared/charts/web-chart.component.ts`; inicializa al tener tamaño visible. |
| Leaflet | Mapa de viajes (`shared/paneles/board-map.component.ts`). |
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
    tableros/            lista, editor, inspector, catálogo, diálogos y TablerosStore
    buques/ puertos/ viajes/ usuarios/ auditoria/   páginas delgadas sobre shared/operacion
    reportes/
  gerente/           shell, visor de tableros (paneles/), resumen, flota, alertas, reportes
  cliente/           portal independiente (/portal-cliente)
  servicios/ referencia/   páginas públicas
  shared/
    api/        cliente HTTP
    charts/     WebChartComponent + tema
    operacion/  listas CRUD de Admin (fuentes, formularios, lista)
    paneles/    modelo de tablero, API, filtros, lienzo (BoardGrid), visualización (BoardWidget), mapa
    reportes/ cotizaciones/ perfil/
    ui/         sidebar, tema, aviso (toast), esqueleto, actividad de navegación, estilos web-chrome.scss
```

Regla: lo que usan dos roles vive en `shared/`; lo exclusivo de un rol, en su carpeta.

## Sesión y autorización

1. El acceso guarda `{ accessToken, usuario }` en `sessionStorage` por rol (`WebSessionService`).
2. `requireWebRole(rol)` (en `canActivateChild` de `/admin`, `/gerente` y `/portal-cliente`) compara el rol local y lo confirma con `GET /auth/perfil`. La confirmación se recuerda 60 s por token para no esperar a la red en cada clic del menú.
3. Un 401 de cualquier endpoint expira la sesión y vuelve a `/servicios?acceso=login`.
4. El backend autoriza cada endpoint con `JwtAuthGuard` + `RolesGuard`; ocultar controles en la web no es una medida de seguridad.

## Rutas de Administración

| Ruta | Pantalla |
|---|---|
| `/admin` → `/admin/inicio` | Estado operativo (viajes en ruta, programados, retrasados, cotizaciones pendientes), viajes retrasados, resumen de tableros y accesos rápidos. |
| `/admin/tableros` | Lista con buscador, estado de publicación y acciones (Editar, ⋯ Duplicar / Renombrar / Eliminar). Único punto de creación. |
| `/admin/tableros/:id` | Tablero en lectura con filtros y pantalla completa. |
| `/admin/tableros/:id/editar` | Editor. Al salir guarda lo pendiente (`canDeactivate`). |
| `/admin/constructor-paneles`, `/admin/overview` | Redirecciones de rutas antiguas. |
| `/admin/viajes`, `buques`, `puertos`, `cargas`, `mantenimientos`, `incidentes`, `usuarios`, `cotizaciones`, `soporte`, `auditoria`, `reportes`, `perfil` | Operación y cuenta. Cargas, mantenimientos, incidentes y soporte son páginas de `shared/` que también usa Gerencia. |

Las rutas con `data.ownHeading` dibujan su propio `h1`; el resto recibe el título del ítem de menú cuyo prefijo coincide.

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
   ├─ TablerosListaPage    crear / duplicar / renombrar / eliminar  → guardado inmediato
   └─ TableroPage          visualizaciones → autoguardado 850 ms, deshacer/rehacer (30 pasos)
         ├─ BoardFiltersComponent  fecha, ruta, estado (+ selección al pulsar un punto)
         ├─ BoardGridComponent     lienzo compartido con el visor de Gerencia
         ├─ TableroInspectorComponent  Datos · Estilo · Posición (cambios en vivo)
         ├─ VisualCatalogComponent     tipos de visualización
         └─ TableroPublicarDialogComponent  PUT /paneles/:id/publicacion
```

- **Guardado.** Una sola escritura a la vez; `flush()` espera hasta que el servidor tenga la última versión. Estados visibles: «Guardando…», «Guardado», «Error al guardar · Reintentar». Las acciones estructurales solo se reflejan si el servidor las acepta.
- **Al menos un tablero.** `LayoutDto` exige `ArrayMinSize(1)`, así que la lista no permite eliminar el último.
- **Imagen.** Una imagen nueva no se agrega hasta tener una URL HTTPS válida, porque el backend la valida.
- **Datos.** Las visualizaciones de viajes usan `GET /viajes` y agregan en el navegador (`board-data.ts`); los KPI de flota, puertos, cargas, alertas, incidentes, cotizaciones e ingresos consultan su endpoint (`sourceValue`).
- **Publicación.** Copia la versión actual como instantánea para un gerente (por correo) o para todos (`*`). Volver a publicar reemplaza la instantánea. Estado en la lista y el editor: *Borrador*, *Publicado* o *Cambios sin publicar* (la versión de trabajo difiere de la instantánea).
- **Visor de Gerencia** (`/gerente/dashboard`): `GET /paneles/asignados`, mismos filtros y mismo `BoardGridComponent` en modo lectura.

### Persistencia en el backend

`backend_navi/src/modules/panels/` — colección `paneles_web`:

```text
{ owner: <id del admin, único>,
  layout: { active: <uuid>, boards: Board[] },          // borradores; máx. 30 tableros, 40 visualizaciones c/u
  publications: [{ board: Board, recipientId: <id gerente | '*'> }],
  createdAt, updatedAt }
```

Al guardar borradores se retiran las publicaciones de tableros eliminados. `GET /paneles/borradores` devuelve `{ boards, active, publications: [{ board, recipient }] }`. El DTO (`panels.dto.ts`) valida tipos, métricas compatibles, anchos, UUID y URL HTTPS; `ValidationPipe` rechaza campos no declarados.

## Interfaz

- **Tokens.** `_web-public-theme.scss` y `shared/ui/web-chrome.scss` (`--web-*`, `--g-*`, `--board-*`), con tema claro y oscuro. No repetir hexadecimales en las pantallas.
- **Lienzo de tableros.** Bordes de 1 px, radio ≤ 4 px, sin sombras; una sola paleta de gráficas.
- **Clases comunes.** `g-button`, `g-button-secondary`, `g-control`, `g-panel`, `g-table`, `g-status[data-tone]`, `web-dialog`, `field-error`.
- **Estados.** Cada vista cubre carga (`app-web-skeleton`), vacío con acción, error con «Reintentar» y aviso breve (`TimedNotice` + `app-web-toast`).
- **Movimiento.** Transiciones de 120–180 ms con `ease-out` en opacidad y desplazamiento corto (entrada de vista, diálogos, menús, inspector, reordenación FLIP). Todas se desactivan con `prefers-reduced-motion: reduce`.
- **Teclado.** Foco visible; en el editor, Enter abre una visualización, Supr la quita, Alt + flechas la reordena, Ctrl+Z / Ctrl+Y deshacen y rehacen.
