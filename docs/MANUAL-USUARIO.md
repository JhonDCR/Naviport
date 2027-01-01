<!-- Generado por frontend_navi/scripts/generar-docs-contenido.mjs desde src/app/core/contenido/ayuda.ts. No editar a mano: cambia el .ts y vuelve a generar. -->

# Manual de usuario de NaviPort

Guía por rol. En la app, el mismo contenido está en **Perfil › Ayuda y legal › Manual de uso**, y cada pantalla principal tiene un botón **«?»** con su explicación corta. En la web, el «?» del Geovisor y de Reportes abre la ayuda y, desde ella, el manual.

- [Cliente](#manual-de-uso--cliente)
- [Operador](#manual-de-uso--operador)
- [Gerencia y Administración](#manual-de-uso--gerencia-y-administración)
- [Políticas y seguridad](#políticas-y-seguridad)

## Manual de uso · Cliente

Sigue tus importaciones de principio a fin. *App móvil (rol Cliente). También existe el portal web de cliente.*

### Primeros pasos

- Entra con tu correo y tu contraseña. Los clientes pueden crear su cuenta desde el inicio de sesión; las de operador las crea Administración.
- En cada pantalla, el botón «?» explica qué hace y sus pasos clave.
- Cambia el tema claro u oscuro, los avisos y la barra de navegación («Editar barra y navegación») desde Perfil.

### Seguir un envío

- Inicio muestra tus envíos en curso; Seguimiento, todos.
- En el detalle verás el mapa, la llegada estimada y la línea de tiempo.
- Activa los avisos en Perfil para enterarte de cada cambio de estado.

### Cotizar un flete

- En Cotizaciones toca «Solicitar cotización» y describe la carga.
- Si cierras el formulario a medias, la app te pregunta antes de descartarlo.
- Acepta el precio recibido y confirma el pago (simulado).

### Tu cuenta y tu sesión

- Cierra sesión desde Perfil; la app te pide confirmarlo.
- Cambiar la contraseña cierra tus otras sesiones abiertas.
- Si algo falla, escribe a un agente desde Perfil y sigue la respuesta en «Mis consultas».

### Pantallas

#### Tu inicio

Dice cuánto falta para tu próxima llegada y qué viene después.

1. Arriba está tu próxima llegada. Para elegir cuál va primero, ábrela y toca «Fijar». Debajo, el calendario marca los días con llegadas.
2. La campana abre tus alertas. Toca una para ir al envío, el precio o la respuesta de la que habla.
3. Desliza hacia abajo para actualizar los datos.

#### Envíos

Todos tus envíos, agrupados por estado.

1. Toca «En camino» o «Entregados» para cambiar de lista. Con más de cinco envíos aparecen el buscador y los filtros.
2. A la derecha está la fecha de llegada o cuántos días lleva tarde. La barra muestra cuánto del viaje va recorrido.
3. Toca un envío para abrir su detalle: buque, puertos e historial.

#### Detalle del envío

Dónde está el buque y qué ha pasado con tu carga.

1. En el mapa, la línea continua es lo recorrido y la punteada lo que falta.
2. Con los botones compartes el envío, guardas la llegada en tu calendario o preguntas por él. La llegada es una estimación.
3. Más abajo están el recorrido y «Prepara la llegada»: marca lo que ya hiciste y queda guardado en tu teléfono.

#### Cotizaciones

Pide un precio para tu ruta y acéptalo cuando llegue.

1. Toca «Pedir precio», escribe la ruta y los contenedores y, después, qué vas a enviar.
2. Lo que espera tu respuesta está en «Te toca a ti». Toca la tarjeta para ver los datos o «Aceptar» si el precio te sirve.
3. Luego «Pagar»: comprueba la ruta y el total y toca «Confirmar pago». Es un pago de prueba: no se cobra nada.

## Manual de uso · Operador

Registra la operación en puerto desde el teléfono. *App móvil (rol Operador).*

### Primeros pasos

- Entra con tu correo y tu contraseña. Los clientes pueden crear su cuenta desde el inicio de sesión; las de operador las crea Administración.
- En cada pantalla, el botón «?» explica qué hace y sus pasos clave.
- Cambia el tema claro u oscuro, los avisos y la barra de navegación («Editar barra y navegación») desde Perfil.

### Turno

- Inicia el turno en Inicio antes de escanear o reportar.
- Termínalo al salir; la app te pide confirmarlo.

### Inspeccionar un contenedor

- Abre el escáner y acepta el permiso de cámara (puedes omitirlo y escribir el código).
- Revisa el código leído y su % de confianza, elige el estado del precinto y guarda.
- Adjunta una foto solo si es evidencia útil; sin conexión, la inspección queda pendiente y se envía sola.

### Reportar un incidente

- Desde Inicio, «Reportar incidente»: contenedor, tipo, descripción y foto opcional.
- Cada incidente crea una alerta para gerencia; uno de gravedad alta marca además el viaje «Con retraso».

### Tu cuenta y tu sesión

- Cierra sesión desde Perfil; la app te pide confirmarlo.
- Cambiar la contraseña cierra tus otras sesiones abiertas.
- Si algo falla, escribe a un agente desde Perfil y sigue la respuesta en «Mis consultas».

### Pantallas

#### Tu turno

Desde aquí inicias el turno y ves el trabajo pendiente.

1. Inicia el turno antes de inspeccionar; termínalo al salir.
2. «Por revisar» muestra los contenedores que faltan; toca uno para empezar. «Registrar hito» e «Incidente» están bajo el botón de escanear.
3. Sin conexión, las inspecciones se envían solas al volver la red. «Compartir» pasa el resumen del turno a quien sigue.

#### Escáner

Lee el código del contenedor con la cámara y registra la inspección.

1. Lee el código con «Cámara», una foto de «Galería» o escríbelo en «Código». Todo se analiza en el teléfono.
2. Comprueba el código y di si el precinto coincide con el de la pantalla. La X lo descarta sin guardar para leer otro.
3. Elige cómo está. Si hay daño, toca la parte en el dibujo. Al guardar puedes reportar el incidente o seguir con el próximo.

## Manual de uso · Gerencia y Administración

Supervisa la operación y gestiona la plataforma desde la web. *Panel web (roles Gerente y Administrador).*

### Gerencia

- Panel: indicadores de puntualidad y toneladas (se refrescan cada 5 minutos).
- Alertas: viajes con retraso, mantenimientos vencidos e incidentes; atiéndelas desde su tarjeta.
- Geovisor: puedes marcar alertas y puntos de control; los puertos los gestiona Administración.

### Administración

- Flota: buques, puertos (con su UN/LOCODE), viajes y mantenimientos.
- Mover un puerto en el geovisor actualiza el puerto en Flota, y al revés.
- Usuarios: alta, cambio de rol y suspensión; suspender cierra sus sesiones al instante.

### Tu cuenta y tu sesión

- Cierra sesión desde Perfil; la app te pide confirmarlo.
- Cambiar la contraseña cierra tus otras sesiones abiertas.
- Si algo falla, escribe a un agente desde Perfil y sigue la respuesta en «Mis consultas».

### Pantallas

#### Mapa en vivo

Dónde está cada buque, cuándo llega y qué espera cada puerto.

1. Elige un buque para ver su llegada, el mar que le espera y su carga. Los que tienen algo por revisar aparecen primero.
2. Mueve la barra de abajo para ver dónde estaba la flota o dónde estará; «Volver a ahora» regresa al presente.
3. Con «Nueva zona» marcas un lugar del mapa y el sistema anota cuándo entra o sale un buque.

#### Reportes

Indicadores de la operación por periodo, listos para exportar.

1. Elige el periodo y los filtros en la barra superior.
2. Las cifras se calculan en el servidor y se refrescan cada 5 minutos.
3. «Exportar» lo descarga en PDF o Excel para compartirlo.

## Políticas y seguridad

Privacidad, términos de uso y seguridad de las sesiones: ver [POLITICAS.md](POLITICAS.md). Permisos del dispositivo (cámara y avisos): ver [MOVIL-PERMISOS.md](MOVIL-PERMISOS.md).
