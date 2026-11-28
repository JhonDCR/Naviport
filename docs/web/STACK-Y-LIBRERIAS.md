# Stack y librerías web

## Stack comprobado

- **Angular + Ionic Angular:** los componentes web usan Angular standalone, signals, Router, Reactive Forms y componentes de `@ionic/angular`. `DESIGN_SYSTEM.md` documenta Angular 22 e Ionic 9; el manifiesto declara Angular 22.1.7 e Ionic Angular ^9.0.0.
- **API:** llamadas web con `fetch`, token Bearer y `environment.webApiBaseUrl`; encapsulados en `app/web/shared/api/web-api.ts`. Cada vista interpreta el contrato de su dominio.
- **Gráficas actuales:** `echarts/core` y módulos ECharts se encapsulan en `shared/charts/web-chart.component.ts`; constructor, reportes y resumen de Gerencia reutilizan el mismo componente.

## Decisiones para la web

- **ECharts (`echarts/core`, sin `ngx-echarts`):** ya está integrado directamente; mantener una sola fachada Angular reutilizable (`WebChartComponent`) para todos los tipos.
- **GridStack (`gridstack`, no Angular Gridster2):** resuelve arrastre, redimensionado y cuadrícula mediante un único adaptador Angular; reemplazará el prototipo de CSS Grid cuando se organice el constructor.
- **Ionic Angular (no PrimeNG ni Angular Material):** ya forma parte del stack y mantiene consistencia con los controles y tokens existentes.
- **pdfmake:** genera reportes PDF con metadatos, encabezado/pie, tablas y paginación desde los datos tipados del API; se carga bajo demanda.
- **ExcelJS:** genera libros `.xlsx` con hojas de resumen, evolución y carga por ruta, formatos numéricos, filtros y encabezados congelados; se carga bajo demanda. Se eligió frente a SheetJS porque la versión revisada de `xlsx` reportaba vulnerabilidades altas sin arreglo disponible.
- **Leaflet (planificado):** mapa de flota con marcadores y tiles web; es suficiente para el mapa operativo y no se encontró uso en `app/web`.

El constructor usa CSS Grid, controles de teclado y eventos nativos de arrastre y puntero. GridStack se mantiene como opción si la cuadrícula necesita más capacidades. Leaflet sigue planificado. El manifiesto no incluye ambas librerías. Para CSV, preferir el endpoint existente cuando corresponda, no reemplazarlo por datos de demostración.

## Regla de gráficas

Prohibido dibujar series manualmente con SVG, CSS o listas de barras si ECharts puede representarlas. El único `WebChartComponent` recibe tipo, puntos, unidades, tema y eventos; incluye tooltip, datos explorables y respeto a movimiento reducido. Las gráficas nativas son decorativas para lectores de pantalla y se acompañan de datos accesibles.
