# Informe funcional de NaviPort Web

**Corte de revisión:** código disponible en esta sesión  
**Alcance:** pantallas, rutas, permisos, datos y cobertura CRUD del frontend web.  
**Conclusión principal:** la web no tiene CRUD completo para la operación. Admin, Gerencia y Cliente consultan principalmente datos; las excepciones son el registro de cuenta, marcar notificaciones del Cliente como leídas y el CRUD local del constructor de paneles.

## 1. Qué incluye la web

La aplicación tiene tres roles web: **Cliente**, **Administrador** y **Gerente**, además de páginas públicas. El rol **Operador** no tiene un portal web; sus herramientas corresponden al flujo móvil.

El acceso se realiza desde `/servicios`. Las rutas protegidas comprueban la sesión y confirman el rol con `GET /auth/perfil`. La API recibe el token de sesión en las solicitudes autorizadas.

## 2. Mapa de pantallas

| Área | Ruta | Qué permite hacer |
|---|---|---|
| Pública | `/servicios` | Portada, navegación, acceso y registro. |
| Pública | `/rutas-maritimas` | Consultar información de rutas de referencia. |
| Pública | `/seguimiento-maritimo` | Leer cómo funciona el seguimiento. |
| Pública | `/preparar-embarque` | Consultar recomendaciones para preparar la carga. |
| Pública | `/operacion-de-flota` | Leer información general de la operación. |
| Pública | `/contenedores` | Comparar tipos y dimensiones de contenedores. |
| Pública | `/privacidad` | Consultar el aviso de privacidad. |
| Acceso | `/login` | Redirige al acceso en `/servicios?acceso=login`. |
| Cliente | `/portal-cliente` | Ver resumen de contenedores y un envío destacado. |
| Cliente | `/portal-cliente/envios` | Buscar, filtrar y consultar los envíos asociados a la cuenta. |
| Cliente | `/portal-cliente/envios/:id` | Ver ruta, fechas, datos del contenedor e historial; descargar un evento de calendario para la llegada estimada. |
| Cliente | `/portal-cliente/notificaciones` | Consultar avisos, filtrar los no leídos y marcar avisos como leídos. |
| Administrador | `/admin` | Redirige al directorio de buques. |
| Administrador | `/admin/overview` | Abrir los módulos administrativos. |
| Administrador | `/admin/overview?vista=reportes` | Consultar y exportar reportes. |
| Administrador | `/admin/buques` | Consultar y buscar el directorio de buques. |
| Administrador | `/admin/puertos` | Consultar y buscar puertos. |
| Administrador | `/admin/viajes` | Consultar y buscar viajes. |
| Administrador | `/admin/usuarios` | Consultar y buscar usuarios, roles y estado. |
| Administrador | `/admin/constructor-paneles` | Crear y editar tableros y publicar asignaciones locales. |
| Gerente | `/gerente` | Redirige al visor de paneles. |
| Gerente | `/gerente/dashboard` | Ver paneles publicados para la cuenta en este navegador; filtrar por fechas. |
| Gerente | `/gerente/resumen-operativo` | Consultar indicadores, gráficas, arribos e incidentes. |
| Gerente | `/gerente/flota` | Consultar y buscar buques. |
| Gerente | `/gerente/alertas` | Consultar y buscar alertas operativas activas. |
| Gerente | `/gerente/reportes` | Consultar reportes, cambiar periodo, ver detalles y exportar archivos. |

## 3. Funciones por rol

### Público y acceso

- La portada enlaza a páginas informativas y al acceso.
- El Cliente puede registrarse con correo y contraseña. El acceso admite correo/contraseña y autenticación con Google.
- La cuenta activa muestra la identidad, el acceso a su portal/panel y la opción de cerrar sesión.
- No existe una interfaz de acceso web para el Operador.

### Cliente (usuario cliente)

- **Resumen:** total de contenedores, cuántos están en curso o completados y un envío destacado.
- **Mis envíos:** filtro por estado y búsqueda por código, buque o puerto; muestra ruta y llegada estimada.
- **Detalle:** estado, ruta, llegada, historial de eventos, peso, tipo y precinto; permite descargar un evento `.ics` si hay llegada estimada aplicable.
- **Notificaciones:** lista avisos del servicio, permite filtrar los no leídos y persistir el estado leído.
- No permite crear, editar ni eliminar cargas o envíos.

### Administrador

- **Vista general:** accesos a Buques, Puertos, Viajes, Usuarios y roles, Constructor y Reportes.
- **Directorios operativos:** las listas de Buques, Puertos, Viajes y Usuarios se consultan desde la API. Se pueden buscar, reintentar la consulta y revisar estados de carga, error y vacío.
- **Constructor de paneles:** dispone de plantillas; permite crear, seleccionar, renombrar, duplicar, eliminar y restablecer tableros; agregar, configurar, duplicar, mover, redimensionar y quitar widgets; deshacer/rehacer; filtrar datos por intervalo y publicar para un correo de Gerencia o para todos (`*`).
- El catálogo incluye KPI, línea, área, barras, barras apiladas, torta, anillo, embudo, mapa de calor, medidor, tabla y mapa de buques, según compatibilidad entre tipo y métrica.
- **Reportes:** comparte la pantalla de reportes con Gerencia: indicadores, evolución mensual, desglose por ruta, filtros de periodo, vista previa y exportación.
- Las pantallas de Buques, Puertos, Viajes y Usuarios **no tienen formularios de alta, edición, suspensión ni eliminación**.

### Gerente

- **Paneles:** visor de solo lectura, filtro de fechas, selección entre paneles publicados y pantalla completa. El Gerente no modifica widgets ni tableros.
- **Resumen operativo:** carga y estados de viajes, buques activos, ocupación, arribos a tiempo, carga por mes, rutas, arribos previstos e incidentes recientes; puede actualizar y filtrar arribos en riesgo.
- **Flota y Alertas:** consultas de lectura con búsqueda, estados y reintento.
- **Reportes:** indicadores para mes, trimestre o año, gráfica con detalle por mes, tabla de carga por ruta, copia de enlace, vista previa PDF y exportaciones PDF, Excel y CSV.
- **Aviso de incidente:** el aviso flotante sondea incidentes recientes del resumen cada 30 segundos, puede expandirse/cerrarse y tiene sonido silenciable. No equivale a una entrega garantizada en tiempo real.
- Gerencia no crea, edita ni elimina datos de buques, viajes, alertas o reportes.

## 4. ¿Hay CRUD completo?

**No hay CRUD completo para las entidades operativas.** La siguiente tabla describe las acciones del frontend; `C` = crear, `R` = consultar, `U` = actualizar, `D` = eliminar.

| Entidad o función | C | R | U | D | Evaluación |
|---|:---:|:---:|:---:|:---:|---|
| Cuenta de Cliente | Sí | Perfil propio | No | No | El registro crea una cuenta; cerrar sesión solo termina la sesión, no elimina la cuenta. |
| Usuarios y roles (Admin) | No | Sí | No | No | La pantalla muestra el directorio; no administra cuentas ni cambia roles/estado. |
| Buques | No | Sí | No | No | Directorio de lectura para Admin y Gerencia. |
| Puertos | No | Sí | No | No | Directorio de lectura para Admin. |
| Viajes | No | Sí | No | No | Lista de lectura para Admin; sus datos también alimentan resumen y paneles. |
| Cargas/envíos del Cliente | No | Sí | No | No | El Cliente ve solo sus cargas y detalles. |
| Notificaciones del Cliente | No | Sí | Sí | No | La actualización disponible es marcar un aviso como leído; no se crean ni eliminan avisos desde la web. |
| Alertas operativas | No | Sí | No | No | Gerencia consulta alertas activas. Cerrar el aviso flotante solo lo oculta en la interfaz; no resuelve ni elimina la alerta. |
| Reportes | No | Sí | No | No | Los datos se consultan; PDF, Excel y CSV son exportaciones, no operaciones CRUD. |
| Tableros/widgets del Constructor | Sí | Sí | Sí | Sí | CRUD funcional dentro del navegador para la cuenta Admin; no es CRUD persistido/autorizado por servidor. |
| Asignación de tableros | Sí, local | Sí, local | Sí, local | Sí, local | Publicación local en el mismo navegador/origen; no sincroniza equipos ni constituye autorización de servidor. |

### Qué significa el CRUD local de tableros

Los borradores se guardan en `localStorage` por identidad de cuenta. Las publicaciones también se guardan en el navegador y el visor de Gerencia filtra por correo destinatario o `*`. Por tanto, Admin y Gerente deben usar el mismo navegador/origen para compartir este prototipo. No es persistencia multiusuario segura y debe sustituirse por endpoints con autorización de servidor antes de producción.

## 5. Conexión con la API

La web utiliza endpoints autenticados para leer perfiles, cargas, viajes, buques, puertos, usuarios, alertas y reportes. Entre las operaciones de escritura verificadas desde la web están el registro/cierre de sesión, el desafío de acceso Google y marcar una notificación del Cliente como leída.

Endpoints funcionales relevantes:

- **Acceso:** `POST /auth/login`, `POST /auth/registro`, `POST /auth/google/challenge`, `POST /auth/google`, `POST /auth/logout`, `GET /auth/perfil`.
- **Cliente:** `GET /cargas/resumen-cliente`, `GET /cargas/mis-cargas`, `GET /cargas/:id`, `GET /cargas/notificaciones`, `PATCH /cargas/notificaciones/:id/leer`.
- **Admin:** `GET /buques`, `GET /puertos`, `GET /viajes`, `GET /auth/usuarios`.
- **Gerencia:** `GET /kpis/resumen`, `GET /viajes`, `GET /buques`, `GET /kpis/alertas-activas`.
- **Reportes Admin/Gerencia:** `GET /kpis/reportes?periodo=mes|trimestre|anio` y `GET /kpis/reportes/exportar-csv?periodo=...`. PDF y Excel se generan en el navegador.

La web no consume `GET /auth/auditoria`. La asignación y persistencia de paneles tampoco cuentan con un contrato de servidor.

## 6. Evaluación final y pendientes principales

1. **CRUD administrativo:** implementar endpoints y formularios autorizados para crear/editar/eliminar buques, puertos y viajes; para Usuarios, acordar operaciones de alta, cambio de rol/estado y baja.
2. **Paneles:** mover borradores, publicaciones y asignaciones de `localStorage` a persistencia de servidor, con autorización de escritura Admin y lectura Gerente por asignación.
3. **Alertas:** definir cursor/estado leído o entrega por eventos para evitar depender del sondeo de una lista reciente; el sondeo actual puede omitir eventos que desaparezcan de esa lista entre consultas.
4. **Reportes:** los filtros disponibles son mes, trimestre y año; no hay rango arbitrario `desde/hasta`. La tendencia mensual depende de los meses entregados por la API.
5. **Auditoría:** conectar la consulta disponible y acordar qué cambios administrativos deben registrarse.

**Veredicto:** la web ya ofrece acceso por roles, consulta operativa, paneles configurables y reportes exportables. No debe presentarse como un sistema con CRUD operacional completo: las listas de administración son de lectura, y la única gestión CRUD amplia (paneles/widgets) sigue siendo local al navegador.

## Fuentes revisadas

- [Rutas de la aplicación](../../frontend_navi/src/app/app.routes.ts)
- [Especificación web](./SPEC-WEB.md)
- [Contrato y estado de APIs](./API-Y-DATOS.md)
- [Seguimiento de tareas web](./TAREAS.md)
