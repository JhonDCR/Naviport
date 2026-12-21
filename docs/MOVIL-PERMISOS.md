# Permisos del dispositivo (móvil)

Código: `frontend_navi/src/app/core/permisos/` y `shared/components/permiso-sheet/`.

## Contrato

- Dos permisos: `camara` y `notificaciones`. Estados: `concedido`, `por-preguntar`, `denegado`, `no-disponible`.
- **Consultar nunca pregunta.** Solo `PermisosService.solicitar` abre el diálogo del sistema, y la UI llama a
  `PermisoPromptService.asegurar(permiso)`, que antes muestra una hoja que explica el motivo.
- **Nunca bloquea la app.** `asegurar` devuelve `false` si el usuario dice «Ahora no», cierra con la `X` o no hay hardware;
  quien llama sigue con su alternativa (cámara → escribir el código a mano; avisos → el interruptor queda apagado).
- Si el sistema ya no puede preguntar (`denegado`), la hoja pasa a las instrucciones de ajustes (según sea
  nativo o navegador) y ofrece «Ya lo activé», que vuelve a consultar sin mostrar el diálogo.

## Dónde se usa

| Permiso | Disparador | Alternativa si no se concede |
| --- | --- | --- |
| Cámara | «Activar cámara» en el escáner (`ScanCamaraPage.startLiveCamera`) | «Escribir código» / galería |
| Notificaciones | Interruptor de avisos en Perfil (Cliente y Operador) | El interruptor vuelve a apagado; no se guarda la preferencia |

La hoja (`<app-permiso-sheet />`) se monta una vez en `ClienteShellComponent` y `OperadorShellComponent`.

## Nativo

- `@capacitor/camera` (permiso `CAMERA`) y `@capacitor/local-notifications` (aporta `POST_NOTIFICATIONS`, Android 13+).
  Tras añadir el plugin hay que correr `npx cap sync android`.
- En el navegador se usan `getUserMedia` / `Notification`; el plugin de notificaciones se carga bajo demanda solo en nativo.

## Push remoto (FCM): qué está listo y qué falta

Listo en el backend (`backend_navi/src/modules/push/`):

- `POST /notificaciones-push/dispositivos` `{ token, plataforma: 'android' | 'ios' | 'web' }` registra el equipo en la
  cuenta (un token pertenece a un solo equipo; máx. 5 por cuenta). `DELETE /notificaciones-push/dispositivos`
  `{ token }` lo da de baja: la app debe llamarlo **antes** de cerrar sesión. `GET /notificaciones-push/estado`
  devuelve proveedor, preferencia y dispositivos (sin tokens).
- Cada notificación nueva (`notificaciones`) se envía como push a su usuario o rol, solo a cuentas activas con
  `preferencias.notificacionesPush`. `datos` lleva `tipo`, `notificacionId` y, si hay, `codigoContenedor` y
  `referenciaId` para abrir la pantalla correcta.
- El proveedor por defecto está **desactivado** (no envía). Los tokens que el proveedor rechace se borran solos.

Falta (requiere proyecto de Firebase y Android físico):

1. Backend: implementar `ProveedorPush` con la API HTTP v1 de FCM y una cuenta de servicio en variables de entorno, y
   registrarlo con `PROVEEDOR_PUSH` en `push.module.ts`.
2. App: `@capacitor/push-notifications`, `google-services.json` en `android/app/`, pedir permiso, enviar el token tras
   el login y darlo de baja al salir; abrir el detalle al tocar la notificación (`datos.codigoContenedor`).

## Estados bloqueados y avisos

- Omitir un permiso («Ahora no», `X`) no es un error: no sale ningún aviso emergente; la guía fija bajo el visor
  del escáner cambia a «Sin cámara: escribe el código o elige una foto de la galería.» (`cameraSkipped`).
- Un control cuyo permiso está denegado o sin soporte se muestra **deshabilitado** con el motivo de una línea
  (`motivoDeBloqueo`), p. ej. el interruptor de avisos en Perfil. No se deja seleccionable ni dispara un flujo engañoso.

## Otros cambios de esta ronda

- **Reportes web** (`web/shared/reportes/`): periodo y fechas en una sola barra de filtros, cifras con
  `font-variant-numeric: tabular-nums`, textos de cabecera más cortos.
- **Mapa de detalle móvil** (`ruta-mapa.component.ts`): el tramo recorrido es azul sólido con borde blanco y el
  pendiente un trazo oscuro discontinuo. Sin geometría para el par de puertos, la ilustración lleva una nota
  honesta («Aún no hay ruta en el mapa para este par de puertos»); la geometría de otros pares depende del backend
  (ver `GEODATABASE.md`).

## Tema claro/oscuro (`core/tema.ts`)

Regla única para móvil y web, para que nunca se abra una pantalla oscura sin pedirlo:

1. Manda la elección de este dispositivo (`localStorage['naviport_dark_mode']`).
2. Si el dispositivo nunca eligió, la preferencia de la cuenta (`preferencias.modoOscuro`) lo siembra **una vez, al
   iniciar sesión y antes de la primera pantalla** (`sembrarTemaDeCuenta`, espera máx. 1,5 s). Cargar Perfil ya no
   cambia el tema.
3. Sin ninguna de las dos, claro. El panel web ya no sigue el tema del sistema operativo.

El interruptor de Perfil guarda en el dispositivo y en la cuenta.

## Acceso de prueba (solo desarrollo)

La contraseña y las cuentas de «Entrar como …» viven en `src/environments/acceso-demo.ts`; el build de
producción lo sustituye por `acceso-demo.prod.ts` (`ACCESO_DEMO = null`, ver `fileReplacements` en `angular.json`).
En producción no se muestra la fila de acceso rápido y ni la contraseña ni los correos llegan al bundle.

## Confirmaciones y microcopia

- **Acciones sensibles** (`core/confirmacion.service.ts` + `<app-confirm-sheet />`, una por shell): hoja compacta con
  `X`, una pregunta, máximo una línea de contexto y dos botones, la salida segura («Mantener sesión», «Seguir en
  turno», «Seguir editando») y la acción con su verbo. La `X`, el fondo y el gesto equivalen a la salida segura.
  Se usa en cerrar sesión (Cliente y Operador), terminar turno y descartar una cotización o un reporte de
  incidente con datos escritos. Para el gesto y el fondo se usa `canDismiss` de `ion-modal`.
- **Web:** el diálogo de salida dice «¿Cerrar sesión?», con una línea de contexto y los botones «Mantener sesión» y «Cerrar sesión».
- **Esperas:** el botón dice lo que está pasando («Validando acceso…», «Aceptando precio…», «Confirmando pago…»,
  «Sincronizando posición del buque…»); nunca «Error» mientras solo se procesa.
- **Saludo:** según la hora y sin género (`core/saludo.ts`): «Buenas tardes» sobre el nombre de la empresa
  (Cliente) o «Buenas tardes, Javier» (Operador).
