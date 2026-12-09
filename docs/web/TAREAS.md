# Tareas de la web

## Movimiento libre, panel flotante y bordes · 09-12-2026

- [x] Mover tarjetas agarrando el asa o el título: siguen al puntero, las demás se reacomodan en vivo, desplazamiento automático y guardado al soltar (también táctil). Verificado en Chrome a 1440 y 390 px contra la API (recarga incluida).
- [x] Botón ⋮ (solo editor) abre las propiedades en un panel flotante arrastrable en la capa superior; clic solo selecciona; hoja inferior en móvil. Se quitó la × de cada tarjeta (quitar: panel o Supr).
- [x] Preferencia «Bordes rectos / redondeados» por navegador en editor, vista y Gerencia (sin cambios de backend).
- [x] Menú lateral sin tirones: sin transición de ancho y reajuste de gráficas escalonado.
- [x] Limpieza: exportaciones sin uso y reglas CSS muertas de `web-frame`; las tarjetas no quedan bajo la barra fija al enfocarlas.

## Lienzo redimensionable, menú contraíble y auditoría de roles · 09-12-2026

- [x] Lienzo: mover con indicador antes/después (no desde gráficas, mapas ni tablas) y redimensionar con asas de borde y esquina o Alt + Mayús + flechas, ajustado a los anchos y altos del DTO, con vista previa y un paso de deshacer. Verificado en Chrome contra la API: guardado, recarga y deshacer.
- [x] Alturas proporcionales al ancho del lienzo; KPI, gráficas y mapa escalan con su tarjeta. Mismo aspecto en editor, vista y Gerencia (1280, 1920 y 2560 px).
- [x] Menú lateral contraíble (72 px), automático en el editor; compacto en pantallas bajas. Visor de Gerencia con filtros compactos y selector en la cabecera.
- [x] Corregido: regla de ancho completo de editor y vista (selectores renombrados), tarjetas a media fila en lienzos de 390 px, espacio entre código y ruta en Inicio de Administración y hueco vertical del visor en monitores grandes.
- [x] Una sesión de otro rol vuelve a su propia área en lugar de ver el acceso. Ancho de trabajo fluido hasta 1920 px. Red de seguridad para `prefers-reduced-motion`.
- [x] Recorrido de las rutas de Cliente, Administrador y Gerente a 390, 1280, 1920 y 2560 px: sin errores de consola ni desbordamientos. Lint, 111 pruebas y build en verde.
- [ ] Posición libre (x/y) y más alturas: requieren ampliar `PanelWidgetDto` en el backend.

## Reestructuración de Administración y tableros · 08-12-2026

- [x] `/admin` abre **Inicio** (`/admin/inicio`): viajes en ruta, programados y retrasados, cotizaciones pendientes, viajes que requieren atención, resumen de tableros y accesos rápidos. Cada fuente muestra su propia carga y error.
- [x] Rutas de Admin en `admin/admin.routes.ts` con título en todas; menú en `admin-navigation.ts`; el shell rotula por prefijo y ya no cae en «Directorio de buques». `/admin/constructor-paneles` redirige a `/admin/tableros`.
- [x] Tableros en dos pantallas: lista (`/admin/tableros`, buscador, estado, Editar y ⋯ Duplicar/Renombrar/Eliminar) y tablero (`:id` lectura, `:id/editar` edición). El botón Atrás del navegador funciona y Esc solo sale de pantalla completa.
- [x] Editor con una barra (volver, nombre editable, estado de guardado, deshacer/rehacer, vista previa, estado de publicación, Publicar), fila de filtros y «+ Visualización», lienzo e inspector acoplado (Datos · Estilo · Posición). Reordenar por arrastre o Alt + flechas.
- [x] `TablerosStore`: un solo indicador de guardado (Guardando / Guardado / Error · Reintentar), autoguardado serializado y acciones estructurales que solo se aplican si el servidor las acepta. Ningún flujo permite eliminar el último tablero (el DTO exige uno).
- [x] Publicar con selector de gerentes activos (`GET /auth/usuarios`) o «Todos». `GET /paneles/borradores` devuelve además las publicaciones, así la web distingue Borrador, Publicado y Cambios sin publicar.
- [x] Se retiró la capa solo-navegador del editor (texto libre, posiciones libres, fondos e instantáneas en `localStorage`) y la migración desde `localStorage`: no se compartía con Gerencia y contradecía la regla de persistencia en servidor.
- [x] Visor de Gerencia sobre el mismo `BoardGridComponent` y `BoardFiltersComponent`: mismo título por visualización y altura respetada.
- [x] Avisos breves compartidos (`shared/ui/web-toast.component.ts`), también en las listas operativas. El color de estado se aplica solo a la columna declarada en la fuente. Listas vacías con acción «Agregar …».
- [x] La guardia de rol recuerda la confirmación de `auth/perfil` 60 s por sesión.
- [x] Limpieza: `home/` (plantilla Ionic sin ruta), `constructor-paneles/` y documentos superados (`PLAN_MEJORAS_WEB`, `INFORME-FUNCIONAL-WEB`, `STACK-Y-LIBRERIAS`, `GUIA-DISENO-POWERBI`, integrados en `ARQUITECTURA-WEB.md`).
- [x] Build, lint y 37 pruebas en verde; backend `tsc` y pruebas de `panels` en verde.
- [ ] Verificar en navegador con la API levantada: crear, editar, publicar, eliminar; claro/oscuro; 390 px; teclado; movimiento reducido.
- [ ] Visualizaciones de texto libre: requieren un campo nuevo en `PanelWidgetDto` acordado con backend.

- [x] Unificar Texto en un componente para edición, lectura y Gerencia. El fondo sigue el contenido con ancho, altura mínima y alineación opcionales. En Edge a 390 px, «Llegada prevista» midió 149 × 32 px en las tres vistas. El visor se comprobó con una instantánea local de prueba. Se verificó el restablecimiento de filtros en Gerencia.

- [x] Texto usa el inspector Datos / Estilo / Posición, permite fondo transparente y tamaño de letra, y comparte el asa de tamaño. Filtros agrupa fecha, ruta y estados con limpieza conjunta. Comprobado en Edge a 390 px.
- [x] Publicar conserva una instantánea local de Texto para el visor del gerente asignado en el mismo origen y perfil del navegador. Para compartir Texto entre equipos queda pendiente que el contrato de publicación lo persista.

- [x] Corregir la restauración de Texto local y concentrar los ajustes en un menú. En Edge a 390 px se recuperó una nota previa y se verificó que contenido, subtítulo y color sobreviven a la recarga y reapertura del tablero.

## Editor de Administración · 07-12-2026

- [x] Integrar navegación y acciones en una cabecera compacta, añadir transiciones con movimiento reducido y abrir los filtros globales desde el catálogo. Edge verificó el foco en filtros y ausencia de desbordamiento horizontal a 390 px.
- [x] Mantener filas de tamaño estable, habilitar color principal en KPI y añadir reordenación por puntero táctil desde el asa. Pendiente comprobar el gesto en dispositivo físico.
- [ ] Acordar el contrato para visualizaciones de texto libre y filtros persistentes, colores independientes de fondo, diámetro y posición libre. El DTO actual conserva ancho, altura, orden y un color principal.

## Diagnóstico de «Nuevo tablero» · 07-12-2026

- [x] Reproducido en la API local con los nueve borradores de Admin y un tablero vacío nuevo. El PUT del conjunto devuelve 400 al validar `imageUrl: null` en visualizaciones existentes de tipo KPI. El gestor pierde el detalle del error y abre el editor únicamente tras guardar. El botón también se deshabilita mientras carga el espacio o hay otra acción en curso.
- [x] Omitir las URL nulas al enviar borradores e instantáneas desde Angular. En Edge a 390 px, el clic en «Nuevo tablero» guardó con HTTP 200, abrió el editor y dejó diez tableros.
- [ ] Verificar el ciclo completo con teclado, incluido publicar y eliminar.

## Fase 1 · Paneles en el servidor (28-11-2026)

- [x] Guardar el avance local e integrar `origin/develop` en `feature/front/paneles-servidor`. El remoto incorporó el PR #7 sin cambios adicionales de archivos.
- [x] Persistir borradores, configuración y publicaciones en MongoDB. Verificar propiedad, roles y destinatarios en la API. Publicar el ejemplo «Resumen de operación».
- [x] Conectar constructor y visor al servidor, importar el almacenamiento previo por cuenta y conservar deshacer, rehacer, duplicación y plantillas.
- [x] Verificar con dos perfiles separados de Brave que Admin publica y que Gerente abre ese panel con datos reales. Comprobar HTTP 400, 401, 403 y 404.
- [x] Continuar con los formularios de viajes y buques en la Fase 2.

Esta sección actualiza el estado de persistencia mencionado en las fases históricas.

## Fase 2 · Administración operativa (28-11-2026)

- [x] Ejecutar el Paso 0. `develop` ya estaba integrado y no llegaron commits nuevos. Angular y NestJS compilaron y respondieron en sus puertos locales.
- [x] Crear, editar y eliminar viajes programados, buques y puertos. Reutilizar catálogos, tabla y formulario con búsqueda, filtros de estado y confirmación antes de eliminar.
- [x] Crear usuarios, cambiar el rol, activar y suspender. La web protege el cambio de rol y estado de la propia cuenta.
- [x] Probar en Brave altas, ediciones y bajas operativas, validación de puertos, filtro de viajes y alta, cambio de rol, suspensión y reactivación de usuarios. La API devolvió 403 a un cliente al intentar las cuatro altas.
- [x] Aprobar lint, compilación de producción y 31 pruebas web. NestJS conserva su compilación verificada en el Paso 0.
- [x] Continuar con auditoría administrativa y ciclo de atención de alertas.

## Fase 3 · Auditoría y alertas (28-11-2026)

- [x] Abrir Auditoría desde Administración y filtrar hasta 200 eventos por usuario, acción y fechas.
- [x] Registrar las operaciones administrativas exitosas de viajes, buques, puertos y paneles. Usuarios mantiene su auditoría existente.
- [x] Guardar en MongoDB el historial de nuevas alertas, atención y resolución. Proteger las transiciones con rol Gerente y estado esperado.
- [x] Recuperar eventos por cursor de Redis y conservarlos ante reconexiones durante la sesión del navegador.
- [x] Compilar Angular y NestJS. Pasar lint y 31 pruebas web. En Brave, filtrar un alta real en Auditoría y atender y resolver la alerta asociada con historial. Verificar dos eventos entre consultas y respuestas 400, 403 y 409.
- [x] Continuar con la Fase 4 de Reportes.

## Fase 4 · Reportes (28-11-2026)

- [x] Agregar rango personalizado en reportes y CSV con días inclusivos en Ecuador continental. Conservar los periodos de mes, trimestre y año.
- [x] Reutilizar el filtro de fechas de paneles y compartir el intervalo aplicado en el enlace de Admin o Gerencia.
- [x] Seleccionar secciones para vista previa y PDF. Incluir identidad NaviPort, fechas, numeración y tablas con encabezados repetidos y filas completas.
- [x] Verificar en Brave los dos roles, un PDF con una sección y el límite de medianoche entre dos viajes en JSON y CSV. Compilar frontend y backend. Aprobar lint y pruebas de Reportes.
- [x] Continuar con la Fase 5 de Cliente conectado.

## Fase 5 · Cliente conectado (28-11-2026)

- [x] Agregar solicitud de cotización en el portal. Persistir datos, estado y respuesta por cliente en MongoDB.
- [x] Agregar bandeja de Admin con filtro, aprobación con monto en USD, rechazo con motivo y registro de auditoría.
- [x] Entregar el aviso en las notificaciones existentes del Cliente. Reintentar entregas pendientes y evitar avisos duplicados.
- [x] Probar en Brave solicitud, aprobación, rechazo y estados. Confirmar permisos, privacidad entre dos cuentas Cliente e idempotencia mediante la API local.
- [x] Continuar con la Fase 6 de preparación para la demo.

## Fase 6 · Preparación para la demo (28-11-2026)

- [x] Preparar dos cotizaciones de ejemplo con las cuentas semilla existentes. Ejecutar el script dos veces para comprobar que conserva los ejemplos sin duplicarlos.
- [x] Documentar en README los perfiles de Cliente, Admin y Gerente y un guion de cinco minutos.
- [x] Implementar tres mejoras. Enlace directo desde el aviso a la cotización, copia del resumen con alternativa al portapapeles y CSV de la bandeja filtrada de Admin.
- [x] Pasar tres escenarios automatizados contra MongoDB y Redis. Abarcan publicación de panel, alerta y auditoría, reportes y cotización con aviso.
- [x] Compilar Angular y NestJS. Aprobar lint web, 33 pruebas web y 32 de backend. En Brave verificar las tres mejoras, foco de teclado y ausencia de desbordamiento en la cotización a 390 px.
- [x] Revisar el build de producción. Transferencia inicial estimada de 216,91 kB. PDF, Excel, mapas y pantallas de cotización se cargan bajo demanda. Se mantienen las advertencias existentes de navegadores antiguos y CommonJS.

No quedan fases del plan web de seis entregas. El guion usa datos de la instalación local.

## Constructor Admin y visor Gerente · 28-11-2026

- [x] Auditar plan MongoDB, requisitos y contrato: faltan persistencia y asignación de servidor; alternativa local documentada en API-Y-DATOS.
- [x] Reducir barra a selector, edición, guardar, publicar y menú contextual. Paleta flotante buscable, propiedades laterales con vista previa real, duplicar widget, quitar con confirmación y deshacer/rehacer; conservar arrastre/redimensión y teclado existentes.
- [x] Tema ECharts compartido con ocho colores Power BI, líneas rectas, área lisa tenue, barras planas y ejes discretos. Añadir torta y barras apiladas por estado con agregación real. Separar unidades del valor KPI para evitar cortes.
- [x] Publicar instantáneas por propietario y correo destinatario o todos; ejemplo inicial con configuración publicada y viajes de la API. Visor de solo lectura, selector, fechas, pantalla completa y reintento.
- [x] Mapa Leaflet bajo demanda con posiciones registradas y estado vacío; detalle de series en lateral.
- [x] Persistencia, autorización por cuenta y asignación de paneles en backend; sincronización de borradores entre equipos.

Prueba de flujo en Brave con API local: Admin inició sesión, creó «QA publicado», agregó mapa, publicó, cerró sesión; Gerente inició sesión, seleccionó ese panel y cargó sus nueve widgets con viajes reales. Capturas a 1440 y 390 px. Build y lint aprobados, 31 pruebas aprobadas. Pruebas nuevas cubren instantánea, destinatario, actualización sin duplicación y ejemplo único. Leaflet aporta 37,63 kB estimados de transferencia bajo demanda; se mantienen advertencias de compatibilidad de navegadores y CommonJS. Esta sección sustituye el estado histórico de «visor pendiente» de las fases anteriores; el servidor sigue pendiente.

## Fase 1 · Diagnóstico y limpieza

- [x] Revisar requisitos, rutas, enlaces, dependencias web y páginas con datos de demostración.
- [x] Centralizar la validación de sesión y rol mediante `GET /auth/perfil` para Cliente, Administrador y Gerente en web.
- [x] Quitar enlaces de demostración del acceso y datos ficticios de Buques, Puertos, Viajes, Usuarios, Flota y Alertas. Las rutas muestran la integración pendiente. Alertas enlaza al resumen operativo, que ya consulta incidentes.
- [x] Eliminar plantillas, estilos y adaptador de demostración sin uso. Conservar ECharts, pdfmake y ExcelJS, usados en gráficas y exportaciones existentes.

| Rol | Entrada web | Destinos |
| --- | --- | --- |
| Público | `/servicios` | `/login`, `/rutas-maritimas`, `/seguimiento-maritimo`, `/preparar-embarque`, `/operacion-de-flota`, `/contenedores`, `/privacidad` |
| Cliente | `/portal-cliente` | Resumen, `envios`, `envios/:id`, `notificaciones` |
| Administrador | `/admin` → `/admin/buques` | `overview`, `buques`, `puertos`, `viajes`, `usuarios`, `constructor-paneles` |
| Gerente | `/gerente` → `/gerente/dashboard` | `dashboard`, `resumen-operativo`, `flota`, `alertas`, `reportes` |

El navegador verifica el rol de Gerencia en todas sus rutas hijas. La configuración compartida conserva una condición específica para Capacitor. Queda fuera del alcance web.

Verificación de Fase 1: compilación de producción, lint y 21 pruebas automatizadas. Angular advierte sobre navegadores antiguos y dependencias CommonJS de exportación.

## Fase 2 · Estructura e integración

- [x] Constructor de Admin con vista previa de viajes reales y borradores locales. Actualizar los datos conserva la sesión de edición. El visor de Gerencia solo acepta paneles asignados y tiene filtros de fecha.
- [x] Compartir el componente ECharts, los widgets, el cliente HTTP y la tabla de consulta con estados de carga, vacío, error y reintento.
- [x] Conectar las consultas de Buques, Puertos, Viajes y Usuarios de Admin y Flota y Alertas de Gerencia. Verificar los cinco endpoints de lectura con cuentas locales.
- [~] Gestión operativa de Admin. Las listas ya consultan la API. Faltan interfaces para altas, cambios, suspensión y eliminación.
- [ ] Integrar persistencia y asignaciones cuando exista el contrato de servidor. El visor informa la dependencia y nunca carga borradores del navegador.
- [x] Compilación de producción, lint y 21 pruebas automatizadas. Brave comprobó las seis vistas, la búsqueda, el reintento tras un 503 y el bloqueo de Administración con una cuenta de Gerencia. Siguen los avisos previos de Angular sobre navegadores antiguos y CommonJS de exportación.

## Fase 3 · Diseño y experiencia

- [x] Unificar barra lateral, tipografía, colores y controles en Cliente, Administración y Gerencia. Portada, guías y acceso comparten el tema.
- [x] Aplicar tema claro y oscuro a superficies, texto y ECharts. La preferencia sigue al sistema por defecto y se puede guardar en este navegador.
- [x] Mostrar el arranque de rutas protegidas al validar una sesión existente, progreso entre páginas y esqueletos de listas y gráficas. Las transiciones respetan movimiento reducido.
- [x] Verificar a 1440 y 390 px en Brave con cuentas locales, foco de teclado, persistencia del tema, apertura del menú compacto y estados de carga. Una muestra local de la transición a Puertos dio una mediana de 16,6 ms por fotograma. La medición en más vistas y equipos queda para QA.

## Fase 4 · Tablero y reportes

- [x] Habilitar todo el catálogo de widgets y aplicar un intervalo global por fecha de salida. El periodo de cada widget se cruza con el intervalo. El desglose de una gráfica abre su tabla de viajes y conserva el foco de teclado.
- [x] Crear, duplicar, renombrar y restablecer tableros. Guardar borradores por ID de cuenta en este navegador y migrar las disposiciones anteriores asociadas al correo.
- [x] Compartir Reportes entre Admin y Gerencia en `/admin/reportes`, dentro del espacio protegido. Se eliminó la vista general redundante; `/admin` abre directamente el directorio de Buques.
- [x] Generar vista previa del PDF descargable. PDF incluye encabezado, gráfica, tablas paginadas y pie. Excel agrega una hoja con la gráfica. CSV se descarga del endpoint existente.
- [ ] Conectar la persistencia de servidor y la asignación de paneles a Gerencia cuando exista un contrato de API. El visor permanece en solo lectura con estado explícito de integración pendiente.
- [ ] Rango arbitrario en reportes. La API admite mes, trimestre y año para indicadores y carga por ruta. La evolución mensual se rige por los meses que devuelve el servicio.

Verificación de Fase 4: lint, build y 24 pruebas aprobadas en ejecución aislada. En Brave se verificaron el constructor, la navegación por teclado, el guardado tras recarga y los reportes con las dos cuentas. El PDF descargado coincide con la vista previa y Excel contiene la gráfica.

## Fase 5 · QA y pulido

- [x] Revisar flujos de Cliente, Administración y Gerencia en Brave con sesiones locales. Probar rutas de otro rol con la API local. Simular avisos vacíos, texto largo, sesión vencida, doble clic y recarga con exportación en curso.
- [x] Bloquear exportaciones simultáneas y descartar la descarga cuando cambia la cuenta o se abandona la vista. Probar la generación de archivos por separado de la descarga.
- [x] Revisar el tamaño inicial del build de producción, estimado en 214,44 kB de transferencia. Las dependencias de PDF y Excel se cargan bajo demanda. Los avisos previos de Angular sobre compatibilidad de navegadores y CommonJS siguen presentes.
- [x] Añadir al detalle de Cliente un archivo de calendario con la fecha estimada del arribo. Los envíos finalizados quedan fuera de esta acción.
- [x] Compartir reportes con el periodo incluido en el enlace. El destinatario necesita acceso al área correspondiente.
- [x] Filtrar arribos en riesgo desde el resumen de Gerencia. El filtro incluye viajes retrasados y previsiones vencidas.
- [ ] Pendientes de integración: asignaciones, persistencia de servidor, rango libre en reportes y acciones de edición operativa de Admin. Los borradores se guardan por cuenta en este navegador.

Verificación de Fase 5: build de producción, lint y 28 pruebas aprobadas. Brave validó los tres roles a 320 px, el archivo de calendario, los enlaces de reportes con y sin permiso de portapapeles y los formatos PDF, Excel y CSV con la API local.

# Unificación visual web · 28-11-2026

## Fase A · Sistema de diseño unificado

- [x] Llevar el encabezado azul oscuro del portal Cliente a Administración y Gerencia desde la capa compartida.
- [x] Centralizar estados semánticos: activo/aprobado, error/rechazado, pendiente y estado informativo, con variantes clara y oscura.
- [x] Unificar botones, controles, radios, foco y tablas; corregir alineación vertical en listados operativos como Buques.
- [x] Sustituir colores aislados de envíos, cotizaciones y resumen operativo por los tokens compartidos.

## Fase B · Portal del Cliente

- [x] Convertir la solicitud de cotización en modal validado, con confirmación y sin desplazar la página.
- [x] Unificar Mis cotizaciones con Notificaciones, aplicar estados semánticos y retirar el acceso redundante a avisos.
- [x] Separar Resumen de Mis envíos con indicadores, envío destacado, arribos, actividad, cotizaciones y una gráfica ECharts.
- [x] Cambiar Mi cuenta por Perfil y cierre visible en la cabecera pública, con destino según rol.
- [x] Añadir Mi perfil a Cliente, Administración y Gerencia con lectura y edición mediante el endpoint existente `PATCH /auth/perfil`.
- [x] Verificar Resumen, Cotizaciones, modal y Mi perfil en Brave a 1440 y 390 px; confirmar el guardado real del perfil.

Verificación de Fases A y B: lint limpio, build de producción aprobado y 33 pruebas web aprobadas. La revisión en Brave confirmó jerarquía, modal sin desbordamiento, navegación por rol y edición de perfil con la API local.

## Constructor de paneles · estilo Power BI · 29-11-2026

- [x] Aplicar lienzo gris, visuales rectangulares planos, tipografía del sistema y paleta Power BI mediante el tema ECharts compartido.
- [x] Adaptar el catálogo a mosaicos de cuatro columnas, búsqueda y categorías; conservar navegación por teclado y apertura de propiedades.
- [x] Añadir variantes de KPI, metas y grupos de hasta tres métricas; mantener filtros cruzados y configuración compatible con paneles guardados.
- [x] Alinear la validación del backend con el ancho mínimo y los campos nuevos de KPI. `color` queda opcional únicamente para cargar configuraciones antiguas; la web no permite colores por visual.
- [x] Verificar build y lint web, 33 pruebas web, build backend y 2 pruebas específicas del DTO de paneles.
- [ ] Revisión visual autenticada en navegador: la ruta de Administración redirigió al inicio de sesión y el navegador registró una respuesta 502; falta una sesión de Admin con API disponible.

El build conserva advertencias de compatibilidad de navegadores, CommonJS y 101 bytes sobre el presupuesto CSS existente de Leaflet.

### Fase 1 · Constructor con datos reales
- Paso 0: avance local guardado en `048ae79`; `origin/develop` ya estaba integrado tras el fetch.
- Segmentación por ruta y nuevas métricas de fuentes reales en el constructor y el visor, con validación al guardar. Los catálogos y alertas son una consulta actual; los ingresos usan el rango completo o el reporte anual.
- Brave: Administración creó y publicó un KPI de buques, Gerencia lo abrió y se comprobaron los endpoints por rol. Lint, builds de Angular y NestJS, 33 pruebas web y 2 del DTO aprobadas.
- Cotizaciones es una fuente exclusiva de Administración; Gerencia indica la restricción. Pendiente Fase 2, previa confirmación.

### Fase 2 · Limpieza y carga web
- Reutilizados los lectores de respuesta de la API; retirados estilos y campos sin referencias. Se conservaron las dependencias con consumidores y la migración de paneles previos.
- ECharts se carga al mostrar Resumen de Cliente. Brave confirmó con la API local que Envíos prescinde del bloque de gráficos y Resumen lo renderiza.
- Bundle inicial estimado: 216,88 → 217,62 kB; la carga diferida retira el bloque de gráficos de las pantallas del portal que no lo usan.
- Lint, compilación de producción y 33 pruebas web aprobadas en ambos bloques.

### Rediseño de dashboards
- A1 hecho: KPI textual, grupos conservados y guía de cinco líneas. Build aprobado; Brave verificó el KPI en Administración a 1366 y 1920 px y su publicación a Gerencia.
- Sigue A2: ampliar el catálogo de ECharts, conectar las series y verificar cada visual.
- A2 hecho: variantes apiladas, doble eje, rosa, radar, dispersión y Gantt; medidor, embudo y matriz actualizados. Builds aprobados; Brave verificó tarjetas o estados vacíos a 1366 y 1920 px.
- Sigue A3: herramientas, cambio de tipo y validación de interacción.
- A3 hecho: descarga PNG, cambio de tipo compatible, leyendas y zoom temporal; build aprobado y acciones verificadas en Brave a 1366 y 1920 px.
- Sigue A4: completar el histórico local de demostración y comprobar series con datos.
- A4 hecho: `backend_navi/test/seed-dashboard-demo.cjs` prepara 12 meses; dos ejecuciones dieron 6 puertos, 8 buques, 72 viajes, 72 cargas, 12 incidentes y una alerta de demo. Nest compiló y Brave dibujó los visuales con datos a 1366 y 1920 px.
- Sigue A5: miniaturas diferenciadas en el catálogo flotante.
- A5 hecho: 19 miniaturas propias en el selector, una por visual. Angular compiló y Brave confirmó las 19 a 1366 y 1920 px.
- Sigue B1: lienzo a ancho completo y filtros plegables.
- B1 hecho: barra de tablero a ancho completo, filtros plegables a la izquierda e inspector a la derecha al seleccionar. Angular compiló y Brave verificó encaje a 1366 y 1920 px.
- Sigue B2: modo presentación a pantalla completa.
- B2 hecho: Vista y Edición conservan controles separados, y el lienzo entra y sale de pantalla completa. Angular compiló; Brave comprobó ambos anchos.
- Sigue B3: tamaños de rejilla y acomodo automático.
- B3 hecho: tamaños S/M/L/XL y ajuste automático en 12 columnas con separación de 12 px. Angular compiló; Brave comprobó los cuatro tamaños a 1366 y 1920 px.
- Sigue B4: plantillas operativas conectadas.
- B4 hecho: Operación, Flota, Comercial y Ejecutivo cargan widgets preconfigurados; DTO y builds aprobados. Brave confirmó las cuatro plantillas a 1366 y 1920 px.
- Sigue B5: mantener el lienzo visible mientras se exploran los datos en un lateral.
- B5 hecho: datos y detalle de viaje se abren en un lateral y conservan el gráfico. Angular compiló y Brave verificó interacción y encaje en ambos anchos.
- Sigue B6: visor de Gerencia con el lienzo de presentación y filtros superiores.
- B6 hecho: Gerencia comparte widgets y modo de presentación, con filtros arriba y acceso de lectura. Angular compiló; navegador verificó publicación, filtros y pantalla completa en ambos anchos.
- Sigue B7: calendario de rango, tablas, encuadre de mapa y retiro del tablero de prueba identificado.
- B7 hecho: calendario propio, tablas sin cortes de palabra y mapa con encuadre inicial y al cambiar de tamaño. Se retiró el borrador y la publicación `QA servidor 1795915833408`; no hay papelera en la API.
- Sigue: sin ítems pendientes de A ni B. Angular y Nest compilaron; lint y 35 pruebas pasaron. Brave verificó 1366 y 1920 px, además de publicar Flota con doble eje y abrirlo en Gerencia con la API actualizada.

## Widget Mapa · 29-11-2026

- [x] Inicializar Leaflet cuando la tarjeta tenga dimensiones visibles e invalidar el tamaño al redimensionarla.
- [x] Mostrar un error con opción de reintento si falla la carga o inicialización del mapa.
- [x] Verificar build, lint y 33 pruebas web.
- [ ] Confirmar el mapa en el tablero autenticado; las páginas compartidas continúan en la pantalla pública.

## Revisión visual por rol · 28-11-2026

- [x] Revisar los paneles de Cliente, Administración y Gerencia con cuentas locales autorizadas; conservar accesos rápidos que aportan un atajo contextual.
- [x] Quitar el total repetido junto a la gráfica del resumen de Cliente y evitar repetir el envío destacado en Próximos arribos.
- [x] Ordenar la navegación del Cliente para mostrar primero Resumen y dar estilo de botón del sistema al control de pantalla completa de Gerencia.
- [x] Quitar el acceso duplicado a Reportes en el encabezado del resumen de Gerencia; permanece en la navegación lateral.
- [x] Reemplazar nombres de icono de texto en la Vista general de Administración por referencias de Ionicons, eliminando iconos faltantes y avisos en consola.
- [x] Evitar el título duplicado de Mi perfil en Administración: la página conserva su encabezado descriptivo y el shell no añade otro igual.

## Constructor de paneles · 05-12-2026

- [x] Integrar catálogo de visualizaciones, inspector con vista previa y posición editable, confirmación de eliminación y retorno tras guardar el borrador.

## Página de entrada con fotos reales · 09-12-2026

- [x] Carrusel de etapas del viaje (patio, estiba, arribo, retiro) con fotos de Unsplash acreditadas y el estado del portal en cada etapa; avanza solo, se pausa al pasar el puntero o con el botón y no se mueve con movimiento reducido.
- [x] Quitar la franja de cifras y los pasos repetidos; rutas y guías pasan a listas de acceso directo y los roles a columnas sin tarjetas.
- [x] Lint, 113 pruebas y build de producción sin avisos; sin desbordes a 390, 1440 y 2560 px, en claro y oscuro.

## Rediseño de las páginas públicas · 09-12-2026

- [x] Portada: carrusel de etapas, sección de producto con capturas reales de los tres paneles, esquema de rutas y guías como lista de acceso directo.
- [x] Guías con cuerpo propio: esquema de líneas y tramos (rutas), ficha anotada, estados y código ISO 6346 (seguimiento), calculadora de encaje y lista para el operador (preparar), equipos, carril de un viaje retrasado y captura de Gerencia (flota).
- [x] Contenedores con dibujo a escala de puerta y largo, comparación con huecos vacíos y frente acotado; catálogo compartido en `referencia/equipos.ts` con pruebas de la calculadora.
- [x] Privacidad con resumen, índice fijo y secciones numeradas.
- [x] Lint, 116 pruebas y build de producción sin avisos; sin desbordes a 390, 1440 y 2560 px, en claro y oscuro.
