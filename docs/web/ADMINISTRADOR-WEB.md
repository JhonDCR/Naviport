# Web del Administrador

El panel de Administración es el área web donde se configura la operación: viajes, flota, puertos, cargas y cuentas. También se responden cotizaciones, se publican tableros para Gerencia y se consulta la auditoría. Se entra por `/admin` con una cuenta de rol `admin`.

**Contenido:** [Pantallas](#pantallas) · [Cómo funciona cada pantalla](#cómo-funciona-cada-pantalla) · [Diferencias con Gerente](#diferencias-con-gerente) · [Elementos comunes](#elementos-comunes) · [Estructura del código](#estructura-del-código) · [Datos del backend](#datos-del-backend) · [Probarlo en tu equipo](#probarlo-en-tu-equipo) · [Límites actuales](#límites-actuales)

## Pantallas

| Grupo del menú | Pantalla | Ruta | Para qué sirve |
|---|---|---|---|
| — | Inicio | `/admin/inicio` | Ver el estado de la operación y entrar a las tareas frecuentes. |
| Análisis | Tableros | `/admin/tableros` | Crear, editar y publicar tableros para Gerencia. |
| Análisis | Reportes | `/admin/reportes` | Consultar ingresos, costos y ganancia, y exportarlos. |
| Operación | Mapa en vivo | `/admin/mapa` | Ver la flota en vivo y administrar puertos, puntos de paso, controles y zonas de alerta. |
| Operación | Viajes | `/admin/viajes` | Programar viajes y actualizar su estado. |
| Operación | Buques | `/admin/buques` | Gestionar la flota y exportarla. |
| Operación | Puertos | `/admin/puertos` | Gestionar los puertos que usan los viajes. |
| Operación | Cargas | `/admin/cargas` | Gestionar contenedores y registrar sus eventos. |
| Operación | Mantenimientos | `/admin/mantenimientos` | Programar y seguir los trabajos de cada buque. |
| Operación | Incidentes | `/admin/incidentes` | Revisar incidentes, inspecciones del escáner y turnos. |
| Administración | Usuarios y roles | `/admin/usuarios` | Crear cuentas, asignar roles y suspenderlas. |
| Administración | Cotizaciones | `/admin/cotizaciones` | Aprobar o rechazar las solicitudes de los clientes. |
| Administración | Soporte | `/admin/soporte` | Responder las solicitudes recibidas. |
| Administración | Auditoría | `/admin/auditoria` | Consultar las acciones recientes en el sistema. |
| — | Mi perfil | `/admin/perfil` | Cambiar los datos de la cuenta y la contraseña. |

A Mi perfil se entra desde el pie del menú, donde también están el tema claro u oscuro, Cerrar sesión y el botón para contraerlo. En pantallas de hasta 820 px, el menú se convierte en una barra superior desplegable.

## Cómo funciona cada pantalla

### Confirmar antes de editar

Un registro que ya está en marcha no se edita sin más: un viaje en ruta, con retraso o finalizado, un buque navegando, una carga que ya salió, un mantenimiento completado o cualquier cuenta de usuario. Al tocar Editar, Eliminar o Suspender, una ventana explica qué consecuencias tiene. En Mi perfil, «Pedir mi contraseña antes de editar» hace que esa ventana pida además la contraseña, y que cualquier cambio la pida pasados 15 minutos desde que se entró o se confirmó. La opción está apagada de entrada, es de cada administrador y se enciende o apaga escribiendo la contraseña; queda en la auditoría. El servidor exige ese plazo aunque la petición no venga de la página. Con la opción apagada, las cuentas de usuario se editan sin aviso.

### Inicio

1. **Requiere atención:** una sola lista, de lo más urgente a lo menos: viajes con retraso (hasta tres y «N más»), mantenimientos vencidos, cotizaciones por responder, solicitudes de soporte abiertas y tableros con cambios sin publicar. Un viaje abre directamente su ficha (`?ver=<código>`); las demás filas, su lista ya filtrada (`?situacion=vencido`…).
2. **Llegadas pendientes:** las cinco próximas (o más atrasadas), con buque y estado.
3. **Actividad reciente:** los últimos cinco cambios con el nombre de quien los hizo, sin los inicios de sesión; «Ver todo» abre la auditoría.
4. **Operación:** viajes en ruta, programados y con retraso (cada cifra filtra Viajes), buques en mantenimiento o fuera de servicio, mantenimientos programados esta semana y «Ver la flota en el mapa».
5. **Usuarios y acceso:** cuentas por rol (cada una abre Usuarios filtrado con `?rol=`) y cuántas están suspendidas.
6. **Tableros para Gerencia:** cuántos están publicados y cuántos en borrador.
7. **Altas frecuentes:** Programar viaje, Registrar usuario y Nuevo tablero abren directamente el formulario.

Cada fuente se consulta por separado: si una falla, las demás se muestran igual, el bloque afectado ofrece «Reintentar» y un aviso arriba permite «Volver a cargar».

### Mapa en vivo

Es el mismo mapa de Gerencia ([GERENTE-WEB.md](GERENTE-WEB.md#mapa-en-vivo)). Administración además crea cualquier tipo de zona, las mueve y elimina, edita la zona de un puerto desde la ventana del puerto y abre el viaje desde la ventana del buque.

### Viajes, Buques y Puertos

Un clic en la fila abre la ficha lateral: el viaje muestra su ruta en el globo, la navegación, el resultado estimado y sus cargas; el buque, su viaje y sus mantenimientos; el puerto, su ubicación y los viajes sin terminar que salen o llegan. Los viajes en curso van primero, y después los terminados, del más reciente al más antiguo.

Las tres pantallas usan la misma lista: se busca por texto (el buscador dice qué busca: «Buscar viaje, buque o puerto», «Buscar buque, IMO o capitán»…), y «Agregar» y el botón de editar abren el formulario en una ventana. En Viajes y Buques también se filtra por estado.

| Pantalla | Datos que se registran | Cuándo se puede eliminar |
|---|---|---|
| Viajes | Código, buque, puertos, fechas, estado, capitán, velocidad, ingresos, costo y posición | Si no tiene contenedores asignados |
| Buques | Nombre, IMO, tipo, bandera, capacidad, capitán, estado del registro y estado operativo | Si no tiene viajes asociados |
| Puertos | Nombre, ciudad, país y coordenadas | Si ningún viaje lo usa |

- En Viajes, el botón de eliminar solo aparece cuando el viaje está vacío. En Buques y Puertos aparece siempre; si no se puede eliminar, la ventana muestra el motivo.
- El código de un viaje no se cambia después de crearlo. La llegada real solo se registra al editar.
- Las fechas del formulario de viajes se escriben en hora de Ecuador (UTC−5) y se guardan en UTC.
- Buques incluye un resumen de la flota y la descarga en CSV.

### Cargas

Se busca por contenedor, precinto, cliente, buque o ruta, y se filtra por ciudad de origen y de destino. El código del contenedor abre su detalle con datos, eventos y manifiesto. Al crear una carga se elige entre todos los clientes.

### Mantenimientos

La lista separa vencidos, pendientes y completados. Un trabajo se puede programar, editar, completar, reabrir o eliminar. Completarlo puede devolver el buque al servicio; en ese caso se avisa antes.

### Incidentes

Tiene tres vistas: incidentes, últimas inspecciones del escáner y turnos de los operadores. El detalle de un incidente permite cambiar su estado y, si hay consecuencias sobre el viaje, las explica antes de confirmar. También se descarga como informe en PDF.

### Tableros

La tarjeta muestra una miniatura y abre el tablero con un clic; «Editar» va al editor y el menú «…» cambia el nombre, duplica o elimina. Abierto, el menú lateral se contrae y las flechas pasan al anterior o al siguiente.

```mermaid
flowchart LR
  A[Borrador] -->|Publicar| B[Publicado]
  B -->|Editar| C[Cambios sin publicar]
  C -->|Publicar| B
```

1. **Crear:** «Nuevo tablero» pide un nombre y una plantilla o un tablero en blanco. El menú ⋯ permite duplicar y renombrar.
2. **Editar:** «Agregar» ofrece indicadores, gráficas, tablas, mapa, imagen y texto. Cada elemento se mueve, cambia de tamaño y se configura con el lápiz. Deshacer y rehacer funcionan con Ctrl+Z y Ctrl+Y.
3. **Guardar:** los cambios se guardan solos. Al salir solo se pregunta si el servidor rechazó el guardado.
4. **Publicar:** se elige a todos los gerentes o a uno. Ven la versión de ese momento; los cambios posteriores no les llegan hasta volver a publicar.
5. **Consultar y descargar:** la vista del tablero se filtra al pulsar una gráfica y se restablece con otro clic, doble clic, Esc o la × de la tarjeta. «Descargar PDF» crea el informe del tablero; en el editor, el doble clic sin selección abre las propiedades.

Cada tablero admite 40 visualizaciones y necesita al menos una para publicarse. Eliminar un tablero publicado también lo quita a los gerentes. Siempre debe quedar al menos uno.

### Reportes

Muestra ingresos, costos, ganancia y viajes completados de los últimos 30 días, 90 días, un año o un rango de fechas. Se exporta en PDF, Excel o CSV, o se copia el enlace de ese periodo.

### Usuarios y roles

Un clic en la fila abre la ficha: qué puede hacer ese rol, sus datos, su actividad reciente y las acciones de editar y suspender.

| Acción | Detalle |
|---|---|
| Agregar | Nombre, correo, contraseña inicial de 6 caracteres o más y rol: cliente, operador, gerente o administrador. |
| Editar | Nombre y rol. El correo no se cambia desde esta pantalla. |
| Suspender o activar | Quita o devuelve el acceso sin borrar la cuenta. |

Nadie puede suspender su propia cuenta ni cambiar su propio rol: lo hace otro administrador. Las cuentas no se eliminan.

### Cotizaciones

Cada solicitud se abre en un panel con su ruta en el globo y lo que pide el cliente. Ahí se aprueba o se rechaza. Al fijar el monto se ve cuánto sale por contenedor y los últimos precios aprobados en la misma ruta.

```mermaid
flowchart LR
  A[Pendiente] -->|Aprobar con un monto| B[Aprobada]
  A -->|Rechazar| C[Rechazada]
  B -->|Registrar carga| D[Nueva carga]
```

La pantalla empieza por las pendientes y se filtra por estado. Aprobar pide el monto total en dólares y un mensaje; rechazar, solo el mensaje. El cliente recibe un aviso con la respuesta y la decisión no se puede repetir.

«Registrar carga», en una cotización aprobada, abre Cargas con los datos de la solicitud. Aprobar no crea la carga por sí solo. La lista visible se descarga en Excel.

### Soporte

Reúne las solicitudes de clientes, operadores y otros usuarios. Se busca por código, asunto o remitente y se filtra por estado. La respuesta se envía junto con el nuevo estado, y quien la pidió recibe un aviso.

### Auditoría

Muestra quién hizo qué, agrupado por día y en hora de Ecuador, con los últimos 200 registros. Se separa en cambios y accesos, se filtra por persona y fechas, y se descarga en Excel. Los eventos iguales y seguidos se juntan («5 veces»). Es solo de consulta.

## Diferencias con Gerente

Administración configura y elimina; el Gerente vigila y da seguimiento.

| Sección | Administrador | Gerente |
|---|---|---|
| Alertas | No tiene esta pantalla | Las atiende y cierra |
| Cargas | También elimina y elige entre todos los clientes | Crea y edita |
| Buques | Crea, edita y elimina | Solo cambia el estado |
| Mantenimientos | También programa y elimina | Edita, completa y reabre |
| Incidentes | También elimina | Cambia el estado |
| Tableros | Los crea, edita y publica | Ve los publicados para su cuenta o para todos |
| Reportes y Soporte | Igual | Igual |
| Viajes, Puertos, Usuarios, Cotizaciones y Auditoría | Disponibles | No disponibles |

El detalle del otro rol está en [GERENTE-WEB.md](GERENTE-WEB.md).

## Elementos comunes

- **Listas:** tabla en pantallas amplias y tarjetas en las pequeñas, con 12 registros por página.
- **Formularios:** se abren en una ventana. Al guardar con datos incompletos, cada campo dice qué le falta («Elige el buque.», «Indica la fecha de salida.»), se marca en rojo y el foco va al primero. Viajes, Buques, Puertos, Usuarios, Mantenimientos y Cargas siguen esta regla. Se cierran con la ×, «Cancelar» o Esc.
- **Eliminar y suspender:** siempre piden confirmación.
- **Carga y errores:** cada pantalla indica cuándo está cargando, cuándo no hay datos y cuándo algo falla.
- **Fechas:** se muestran y se escriben en hora de Ecuador (UTC−5).
- **Estados del viaje:** Programado, En ruta, Con retraso y Finalizado, con los mismos nombres que ven Gerencia, el Cliente y el Operador (`shared/estados-viaje.ts`).
- **Tema claro y oscuro:** la elección se recuerda en el navegador, igual que el menú contraído.

## Estructura del código

Todo está en `frontend_navi/src/app/web`. Lo exclusivo de Administración vive en `admin/`; lo compartido, en `shared/` y `acceso/`.

```text
admin/
  admin.routes.ts         rutas y redirecciones de direcciones antiguas
  admin.guard.ts          protección por rol
  admin-navigation.ts     secciones del menú lateral
  admin-shell.*           marco: menú, título y menú contraído al editar un tablero
  inicio/                 pantalla de Inicio
  viajes/ buques/ puertos/ usuarios/ auditoria/    configuran la lista común
  reportes/               página de reportes
  tableros/
    tableros.store.ts     borradores, autoguardado y publicación
    lista/ vista/ editor/ gestor, lectura y edición de tableros

shared/ (lo que usa Administración)
  operacion/              lista común y resumen de flota
  cotizaciones/           cotizaciones, con lógica común al Cliente
  cargas/ mantenimientos/ incidentes/ soporte/ perfil/ reportes/    páginas comunes con Gerencia
  paneles/ charts/        lienzo, filtros, mapa y gráficas de los tableros
  documentos/             manifiesto, Excel, CSV y PDF
  ui/                     menú, ventanas, formatos, paginación, tema y estilos comunes
```

Puntos de partida para hacer cambios:

- **Columnas y filtros de una lista:** `shared/operacion/operation-sources.ts`.
- **Campos, validaciones y permisos de un formulario:** `shared/operacion/operation-edit.ts`.
- **Menú:** `admin-navigation.ts`. Una sección nueva necesita además su ruta en `admin.routes.ts`.
- **Aspecto general:** `shared/ui/web-chrome.scss`, `web-components.scss`, `web-data.scss` y `web-overlays.scss` (en `shared/ui/`). También afectan a Gerencia.

El funcionamiento interno de los tableros está en [ARQUITECTURA-WEB.md](ARQUITECTURA-WEB.md#tableros).

## Datos del backend

La web consulta la API de NestJS y no guarda información de negocio.

| Pantalla | Consulta | Modifica |
|---|---|---|
| Inicio | `GET /viajes`, `/cotizaciones` y `/paneles/borradores` | — |
| Viajes | `GET /viajes`, `/buques` y `/puertos` | `POST /viajes`, `PATCH` y `DELETE /viajes/:id` |
| Buques | `GET /buques`, `/buques/resumen-flota` y `/buques/exportar-csv` | `POST /buques`, `PATCH` y `DELETE /buques/:id` |
| Puertos | `GET /puertos` | `POST /puertos`, `PATCH` y `DELETE /puertos/:id` |
| Cargas | `GET /cargas`, `/viajes`, `/auth/usuarios` y `/cargas/:id/manifiesto` | `POST /cargas`, `PATCH` y `DELETE /cargas/:id`, `POST /cargas/:id/eventos` y `PATCH /cargas/:id/eventos/:indice` |
| Mantenimientos | `GET /mantenimientos` y `/buques` | `POST /mantenimientos`, `PATCH` y `DELETE /mantenimientos/:id`, `PATCH /mantenimientos/:id/estado` |
| Incidentes | `GET /incidentes`, `/incidentes/:id`, `/escaner/historial` y `/auth/turnos` | `PATCH /incidentes/:id/estado` y `DELETE /incidentes/:id` |
| Tableros | `GET /paneles/borradores`, `/viajes`, `/auth/usuarios` y la fuente de cada indicador | `PUT /paneles/borradores` y `/paneles/:id/publicacion` |
| Reportes | `GET /kpis/reportes` y `/kpis/reportes/rango`; con `/exportar-csv` al descargar | — |
| Usuarios | `GET /auth/usuarios` | `POST /auth/usuarios`, `PATCH /auth/usuarios/:id` y `/auth/usuarios/:id/estado` |
| Cotizaciones | `GET /cotizaciones` | `PATCH /cotizaciones/:id/decision` |
| Soporte | `GET /soporte` | `PATCH /soporte/:id/responder` |
| Auditoría | `GET /auth/auditoria` | — |
| Mi perfil | `GET /auth/perfil` | `PATCH /auth/perfil` y `/auth/cambiar-password` |

Los parámetros y respuestas de cada ruta están en [API_CONTRACT.md](../API_CONTRACT.md).

El token se guarda en `sessionStorage` y termina al cerrar la pestaña. La web confirma el rol con el servidor antes de abrir una pantalla, y el backend lo comprueba de nuevo en cada petición: ocultar un botón no es la protección.

## Probarlo en tu equipo

Levanta la API y la web como indica el [README](../../README.md#cómo-abrirlo-en-tu-equipo); ahí también está la cuenta de prueba. Antes de entregar un cambio, ejecuta desde `frontend_navi`:

```sh
npm run lint
npm test -- --watch=false
npm run build
```

## Límites actuales

- La auditoría no guarda el valor anterior de lo que cambió.
- Al editar un registro, vaciar un campo opcional no borra el dato guardado.
- Las cifras de Inicio abren la lista completa, sin filtrar.
- El precio de una cotización se fija a mano; no hay tarifa automática.
- Un tablero publicado no se puede retirar sin eliminarlo.
- El backend guarda los indicadores y reportes por periodo hasta 5 minutos, así que un cambio reciente puede tardar en verse.
