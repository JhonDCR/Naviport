# NaviPort Tracking (OceanTrack)

NaviPort es una aplicación para seguir contenedores de importación y gestionar la operación de una flota naviera. Los datos de ejemplo incluyen viajes desde Shanghái y Miami hacia Guayaquil.

## Qué puede hacer cada rol

| Rol | Para qué usa NaviPort |
| --- | --- |
| Cliente | Consulta envíos y notificaciones; en la app móvil solicita cotizaciones, acepta una oferta aprobada y prueba un pago simulado. |
| Operador | Consulta su jornada y el historial de inspecciones. La API permite registrar turnos e incidentes con evidencia fotográfica. |
| Gerente | Consulta los tableros publicados para él, atiende alertas y exporta reportes por periodo o rango. |
| Administrador | Gestiona buques, puertos, viajes y usuarios. Construye y publica tableros, fija manualmente el precio de las cotizaciones y consulta auditoría. |

La web usa cuentas y datos del servidor. Una instalación local nueva carga una operación de ejemplo con los tres roles web. La app híbrida conserva su propio acceso.

El monto de cada flete lo propone manualmente Administración; no existe una tarifa automática. El pago es una simulación académica sin datos de tarjeta ni cobro real. Su comprobante no es fiscal y ni la aceptación ni el pago crean una carga, reservan espacio o asignan un buque: esa coordinación operativa sigue separada.

## Cómo está organizado

| Carpeta o archivo | Qué contiene |
| --- | --- |
| [`frontend_navi/src/app/web/`](frontend_navi/src/app/web/) | Página pública, inicio de sesión web y paneles de gerente y administrador. |
| [`frontend_navi/src/app/movil/`](frontend_navi/src/app/movil/) | Bienvenida y pantallas de cliente y operador de la app híbrida. |
| [`frontend_navi/src/app/login/`](frontend_navi/src/app/login/) | Acceso de demostración de la app híbrida. La web y la app móvil usan el mismo proyecto Ionic + Angular. |
| [`frontend_navi/src/app/shared/`](frontend_navi/src/app/shared/) | Menús, encabezados, iconos y datos de ejemplo compartidos. [`app.routes.ts`](frontend_navi/src/app/app.routes.ts) define la navegación y [`src/theme/`](frontend_navi/src/theme/) concentra variables visuales. |
| [`backend_navi/src/modules/`](backend_navi/src/modules/) | API de NestJS organizada por función: acceso y usuarios, seguimiento, cotizaciones, escáner, incidentes, indicadores, flota y soporte. |
| [`backend_navi/src/database/`](backend_navi/src/database/) | Modelos compartidos de MongoDB y datos iniciales de demostración. |
| [`backend_navi/src/redis/`](backend_navi/src/redis/) | Sesiones, alertas y consultas rápidas, como los indicadores del gerente. |
| [`backend_navi/test/`](backend_navi/test/) | Prueba de disponibilidad de la API y guion de verificación del flujo con el servidor levantado. |
| [`docs/`](docs/) y [`.github/workflows/`](.github/workflows/) | Documentación del equipo y tareas automáticas de GitHub. |
| [`docker-compose.yml`](docker-compose.yml) y [`.env.example`](.env.example) | Configuración local de MongoDB, Redis y Mongo Express. |

### Cómo viajan los datos

Al abrir un envío en el portal web, Angular solicita su detalle a NestJS. La API comprueba la sesión, el rol y la propiedad del envío antes de leer MongoDB. Redis valida sesiones, conserva el flujo de alertas y reutiliza consultas frecuentes. El contrato completo está en [API_CONTRACT.md](docs/API_CONTRACT.md).

## Cómo abrirlo en tu equipo

Usa Node.js 24.15 o una versión posterior de la serie 24, con npm. Para probar la API también necesitas Docker con Docker Compose.

### Ver las pantallas

Desde la raíz del repositorio, ejecuta estos comandos.

```sh
cd frontend_navi
npm ci
npm start -- --port 8100
```

- [Inicio web](http://localhost:8100/) abre la [página pública de servicios](http://localhost:8100/servicios).
- El menú web abre paneles al pasar el cursor y también funciona con clic y teclado. Cada opción lleva a su propia página, como [Rutas marítimas](http://localhost:8100/rutas-maritimas) y [Cómo preparar la carga](http://localhost:8100/preparar-embarque).
- En la app instalada con Capacitor, la bienvenida se abre en `/introduccion`. Las pantallas de cliente y operador se abren dentro de esa app; Cliente puede abrir **Cotizaciones** desde Inicio.
- Los botones **Acceder** y **Registrarse** abren el formulario sobre la portada. El registro público crea cuentas de cliente. Cada panel requiere una cuenta con su rol.
- [Catálogo de contenedores](http://localhost:8100/contenedores) para comparar medidas interiores, puertas y capacidades.
- [Portal del cliente](http://localhost:8100/portal-cliente) para revisar las cargas y notificaciones asociadas a una cuenta de cliente.
- [Aviso de privacidad](http://localhost:8100/privacidad) del prototipo académico.
- El acceso web usa la API local en el puerto 3000. En producción, `/api/v1` debe dirigir a NestJS desde el mismo origen.

### App móvil

- En el navegador, la app móvil se abre sola en un teléfono, en horizontal o vertical, o en la vista de dispositivo de las herramientas de desarrollo. Para probarla en el escritorio añade `?vista=movil` a cualquier dirección, por ejemplo [http://localhost:8100/servicios?vista=movil](http://localhost:8100/servicios?vista=movil). `?vista=web` fuerza la web y `?vista=auto` vuelve a la detección.
- Sin conexión, la app muestra un aviso y el operador puede guardar inspecciones: se envían solas al volver la red.
- El escáner del operador lee QR y códigos de barras con la cámara en vivo: usa el lector del navegador donde existe (Chrome y WebView de Android) y, si no, uno en JavaScript que se descarga al abrir la cámara. Siempre quedan la lectura de la etiqueta y el código escrito.

Para habilitar **Continuar con Google**, crea un cliente OAuth de tipo aplicación web en Google Cloud, autoriza `http://localhost` y `http://localhost:8100` como orígenes de JavaScript, agrega su ID a `GOOGLE_CLIENT_ID` en el archivo `.env` y reinicia la API. Abre la web con la misma dirección autorizada. En producción, añade el origen HTTPS del sitio. [Configuración de Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

#### Probar en Android

Requiere Android Studio. Los comandos compilan la web y la copian al proyecto Android; el APK se genera después desde Android Studio.

| Caso | Comando, dentro de `frontend_navi` |
| --- | --- |
| Emulador | `npm run android:dev` (la app llega a la API de tu PC en `10.0.2.2:3000`) |
| Teléfono en la misma wifi | `npm run android:dev -- --api=http://IP-DE-TU-PC:3000/api/v1` |
| Versión publicable | `npm run build:android -- --api=https://tu-api/api/v1` (exige https) |
| Demo para presentar | `npm run android:demo -- --api=https://tu-api/api/v1`: igual que la publicable, pero el login muestra «Acceso de prueba: Cliente · Operador» para entrar sin escribir correo. No la subas a la tienda. |

`android:dev` y `android:demo` muestran el acceso de prueba en el login; `build:android` no lo incluye, ni la contraseña de prueba.

Después, `npm run android:open` abre el proyecto en Android Studio.

Para probar en un teléfono físico por la red local:

1. Conecta la PC y el teléfono a la misma red wifi. Evita redes de invitados o con aislamiento de clientes, porque no dejan que los equipos se vean entre sí.
2. Busca la IPv4 de la PC con `ipconfig` en Windows, o `ip addr` en Linux. Al terminar, `npm run android:dev` también sugiere la dirección.
3. Levanta la API como en [Probar la API](#probar-la-api) y permite en el firewall de Windows las conexiones entrantes al puerto 3000 en redes privadas.
4. Desde el navegador del teléfono, abre `http://IP-DE-TU-PC:3000/api/v1/health`. Si no responde, la app tampoco llegará.
5. Ejecuta `npm run android:dev -- --api=http://IP-DE-TU-PC:3000/api/v1` y luego, en Android Studio, ejecuta la app en el teléfono con la depuración USB activada.
6. Si en el archivo `.env` definiste `CORS_ORIGINS`, incluye `http://localhost`, que es el origen de la app en desarrollo, y `https://localhost` para la versión publicable. Sin esa variable, la API ya los acepta.

Solo el build de `android:dev` permite tráfico http sin cifrar. La versión publicable rechaza una API http.

### Probar la API

Abre otra terminal en la raíz del repositorio. Si ya tienes un archivo `.env`, conserva esa configuración y omite la copia. En Bash, usa `cp .env.example .env` para el primer paso.

```powershell
Copy-Item .env.example .env
docker compose up -d
cd backend_navi
npm ci
npm run start:dev
```

- [Swagger](http://localhost:3000/api/docs) permite explorar y ejecutar las peticiones.
- [Estado de la API](http://localhost:3000/api/v1/health) permite comprobar que el servidor responde.
- [Mongo Express](http://localhost:8081) permite ver los datos guardados.

En una base nueva, el servidor carga datos de demostración. Para consultar las cargas del cliente en Swagger, usa `POST /auth/login` con `correo` igual a `contacto@garyindustries.com` y `password` igual a `naviport123`, los valores locales definidos en los [datos iniciales](backend_navi/src/database/seeder.service.ts). Copia `data.accessToken` en el botón **Authorize** y ejecuta `GET /cargas/mis-cargas`.

## Pruebas

Antes de abrir un PR, corre lo mismo que corre GitHub Actions en cada PR a `develop` y a `main` (`.github/workflows/calidad.yml`). Las pruebas E2E necesitan MongoDB y Redis levantados (`docker compose up -d mongodb redis`). Usan la base `naviport_e2e` y el índice 15 de Redis, que vacían al empezar y al terminar, así que tus datos de desarrollo no se tocan.

| Qué | Dónde | Comando |
| --- | --- | --- |
| Lint, unitarias y build | `backend_navi` | `npm run lint`, `npm test`, `npm run build` |
| Lint, unitarias y build | `frontend_navi` | `npm run lint`, `npm test -- --watch=false`, `npm run build` |
| E2E de la API: sesión, cargas, geo y push | `backend_navi` | `npm run test:e2e` |
| E2E de navegador, web y vista móvil | `frontend_navi` | `npm run e2e` |

`npm run e2e` levanta por su cuenta una API de prueba en el puerto 3100 y la app en el 4300; no usa el 3000 ni el 4200. En local usa el Chrome instalado; con `PW_CHANNEL=msedge` usa Edge. Si falla, `npm run e2e:reporte` abre el reporte con capturas y traza, y `npm run e2e:ui` permite ejecutar las pruebas paso a paso.

Cubren los cuatro roles: Cliente (web y móvil), Operador (móvil), Gerencia y Administración (web). La API limita `/auth/login` a 10 intentos por minuto y toda la suite comparte ese límite: hoy suma 7 entradas. Por eso Operador, Gerencia y Administración entran una sola vez y sus pasos van como `test.step` dentro de esa prueba. Si agregas un caso, súmalo como paso a la prueba del rol en lugar de abrir otra sesión.

## Demostración web de cinco minutos

Levanta MongoDB, Redis, NestJS y Angular con las instrucciones anteriores. En una terminal dentro de `backend_navi`, ejecuta `node test/seed-web-demo.cjs` para preparar una cotización pendiente y una aprobada para la cuenta local de Cliente. Si ya respondiste la cotización pendiente en un ensayo, crea otra desde el portal al comenzar.

| Perfil del navegador | Cuenta local |
| --- | --- |
| Cliente | `contacto@garyindustries.com` |
| Administrador | `admin@naviport.com` |
| Gerente | `gerente@naviport.com` |

La contraseña semilla de las tres cuentas locales es `naviport123`. Prepara un perfil de navegador por rol para pasar de uno a otro durante la demo. Usa estas cuentas únicamente en la instalación de práctica.

| Tiempo | Qué mostrar |
| --- | --- |
| 0:00–0:50 | Como Cliente en la app móvil, abre **Cotizaciones** y solicita dos contenedores refrigerados de Shanghái a Guayaquil. Muestra la solicitud pendiente. |
| 0:50–1:35 | Como Admin, abre **Cotizaciones**, aprueba la solicitud con precio manual y mensaje. Abre **Auditoría** y filtra por `DECIDIR_COTIZACION`. |
| 1:35–2:20 | Como Cliente, acepta la oferta y elige un resultado aprobado o rechazado para el pago simulado. Con resultado aprobado, descarga el comprobante académico. No se crea una carga ni se reserva un buque. |
| 2:20–3:25 | Como Admin, abre **Tableros**, crea uno con la plantilla Operación, ajusta una visualización y publícalo para Gerencia. Cambia al navegador de Gerente y abre **Mis tableros**. |
| 3:25–4:10 | En Gerencia, muestra **Alertas**, atiende una alerta activa y abre su historial. Si ya se atendió durante un ensayo, muestra su historial guardado. |
| 4:10–5:00 | En **Reportes**, aplica un rango que incluya la salida de un viaje visible, selecciona las secciones y abre la vista previa del PDF. |

Para ensayar las integraciones desde `backend_navi`, ejecuta `node --test test/web-demo.test.cjs`. Usa una base local de práctica. La prueba restaura borradores previos y retira el viaje temporal. Deja la cotización y sus registros históricos identificados como QA. Puedes indicar otras cuentas locales con `NAVIPORT_DEMO_ADMIN`, `NAVIPORT_DEMO_GERENTE`, `NAVIPORT_DEMO_CLIENTE` y `NAVIPORT_DEMO_PASSWORD`.

## Aportes de los últimos commits

El historial local de `develop` registra estos autores de Git. Los commits firmados con un alias se citan con ese nombre.

| Fecha | Autor y commit | Cambios |
| --- | --- | --- |
| 20 nov 2026 | Gary Barreiro · [`15a16cd`](https://github.com/JhonDCR/Naviport/commit/15a16cd) | Fusionó el PR #3 de interfaz en `develop`. El contenido resultante coincide con el commit `33c05a2`. |
| 18 nov 2026 | DeibisuK · [`33c05a2`](https://github.com/JhonDCR/Naviport/commit/33c05a2) | Implementó introducción, acceso y navegación. Añadió las pantallas de cliente (inicio, seguimiento, detalle y perfil), operador (inicio, escáner y perfil), gerente (resumen, flota y reportes) y administrador (resumen, buques, puertos, viajes y usuarios). Incorporó menús y encabezados reutilizables, estilos de Figma y datos de demostración. |
| 17 nov 2026 | Jhon Davis Cruz Ruiz · [`e8010c1`](https://github.com/JhonDCR/Naviport/commit/e8010c1) | Amplió la API con perfiles, turnos, gestión de usuarios, seguimiento, notificaciones, escaneos e incidentes con fotos, reportes e inventario de flota. Añadió el módulo de soporte, cuatro colecciones (notificaciones, tickets, turnos y auditoría), mejoras de Redis, datos iniciales, pruebas unitarias, una prueba de disponibilidad y un guion para verificar flujos con la API levantada. |
| 10 nov 2026 | Jhon Davis Cruz Ruiz · [`8e918ab`](https://github.com/JhonDCR/Naviport/commit/8e918ab) | Fusionó el PR #1 con la base del servidor. Los commits de DeibisuK [`ec3c364`](https://github.com/JhonDCR/Naviport/commit/ec3c364), [`67a57ab`](https://github.com/JhonDCR/Naviport/commit/67a57ab) y [`b47963b`](https://github.com/JhonDCR/Naviport/commit/b47963b) crearon la base de NestJS, Redis y ocho modelos de MongoDB, añadieron los seis primeros módulos de la API y corrigieron la compilación, respectivamente. |

## Más documentación

- [Arquitectura y datos](ARCHITECTURE.md) · [Flujo de los cuatro roles](docs/FLUJO_ROLES_DIAGRAMA.md) · [Cambios en MongoDB y Redis](docs/MONGODB_REDIS_CHANGELOG.md)
- [Contrato de la API](docs/API_CONTRACT.md) · [Sistema de diseño](docs/DESIGN_SYSTEM.md) · [Diseño en Figma](https://www.figma.com/design/vu7SLGvtwRZf1CMBkQt0sA/NaviPort?node-id=33-1073)
- Web: [Cliente](docs/web/CLIENTE-WEB.md) · [Gerente](docs/web/GERENTE-WEB.md) · [Administrador](docs/web/ADMINISTRADOR-WEB.md) · [Arquitectura general](docs/web/ARQUITECTURA-WEB.md)
- [Guía para contribuir](CONTRIBUTING.md)
