<!-- Generado por frontend_navi/scripts/generar-docs-contenido.mjs desde src/app/core/contenido/politicas.ts. No editar a mano: cambia el .ts y vuelve a generar. -->

# Políticas de NaviPort

Textos vigentes que ve el usuario. En la app móvil: **Perfil › Ayuda y legal** y el pie del inicio de sesión. En la web: `/privacidad`, `/terminos` y `/seguridad` (enlazadas en el pie de página).

- [Privacidad y datos](#privacidad-y-datos)
- [Términos de uso](#términos-de-uso)
- [Seguridad y sesiones](#seguridad-y-sesiones)

## Privacidad y datos

*Vigente desde el 21 de diciembre de 2026.* Qué datos usa NaviPort, para qué, dónde se guardan y cómo retirar cada permiso.

**En resumen**

- **Lo justo para operar.** Tu cuenta y los datos de tus embarques; nada para publicidad.
- **Sin GPS del teléfono.** La posición que ves es la del buque, no la tuya.
- **Tú decides los permisos.** Cámara y avisos se piden con explicación y se retiran desde Ajustes.

### Datos de tu cuenta

- Nombre, correo, rol y, en clientes, los datos de la empresa (razón social, RUC y dirección).
- La contraseña se guarda solo como un resumen cifrado (bcrypt); nadie puede leerla, tampoco el equipo de NaviPort.

### Datos de operación

- Embarques, cargas, cotizaciones, pagos simulados y tickets de soporte asociados a tu cuenta.
- En operadores: turnos, inspecciones y reportes de incidentes, con la hora y quién los registró.
- Un registro de auditoría (inicios y cierres de sesión, cambios de datos) para investigar usos indebidos.

### Ubicación

La app no solicita ni usa el GPS de tu teléfono. Las posiciones del mapa son de los buques y vienen de la telemetría del viaje o del simulador de la plataforma.

La posición en vivo de cada buque se descarta a los 15 minutos sin reportes; la última posición queda en el viaje con su fecha y su origen.

### Cámara y fotos

- Solo el escáner del operador usa la cámara, y solo después de explicarte para qué.
- La lectura del código del contenedor (OCR y QR) ocurre en el propio teléfono; el video no se envía.
- Una foto se sube únicamente si la adjuntas como evidencia de una inspección o incidente (máx. 5 MB).
- Sin cámara puedes escribir el código o elegir una imagen de la galería.

### Notificaciones

Los avisos informan cambios de estado de tus envíos o de tu turno. Se activan desde Perfil y el sistema te pide permiso la primera vez.

### Qué queda en tu dispositivo

- Móvil: tu sesión, el tema claro u oscuro y, sin conexión, las inspecciones pendientes de enviar.
- Web: la sesión vive solo en la pestaña abierta y se borra al cerrarla.
- Al cerrar sesión se borra la sesión del dispositivo y se revoca en el servidor.

### Cómo retirar cada permiso

- Avisos: desactívalos en Perfil, o en Ajustes del teléfono › Apps › NaviPort › Notificaciones.
- Cámara: Ajustes del teléfono › Apps › NaviPort › Permisos › Cámara › No permitir.
- La app sigue funcionando sin estos permisos; solo se pierde la función que dependía de ellos.

### Tus derechos

Conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador puedes pedir acceso, corrección, eliminación u oposición al uso de tus datos, y una copia portable.

Escríbenos desde Perfil › Escribir a un agente (en la web, desde Soporte); respondemos en «Mis tickets de soporte». Los registros de auditoría y de operación pueden conservarse aunque elimines la cuenta, para responder por lo que se hizo con ella.

[Normativa ecuatoriana de protección de datos](https://www.spdp.gob.ec/docs/proteccion-de-datos-personales/general/normativa/)

## Términos de uso

*Vigente desde el 21 de diciembre de 2026.* Las reglas para usar NaviPort según tu rol y lo que puedes esperar del servicio.

**En resumen**

- **Una cuenta, una persona.** No compartas tu acceso; lo que se hace con él queda a tu nombre.
- **Cada rol ve lo suyo.** El servidor comprueba el rol en cada petición.
- **Las fechas son estimadas.** Clima, puertos y aduanas pueden cambiar la llegada.

### El servicio

NaviPort (OceanTrack) permite seguir importaciones marítimas desde Shanghái y Miami hacia Guayaquil, cotizar fletes y registrar la operación en puerto. Es un proyecto académico: los pagos de cotizaciones son simulados y no mueven dinero real.

### Qué puede hacer cada rol

- Cliente: consulta sus embarques, pide y acepta cotizaciones, recibe avisos y abre tickets de soporte.
- Operador: inicia y termina su turno, escanea contenedores, registra inspecciones y reporta incidentes con evidencia.
- Gerente: consulta indicadores y reportes, atiende alertas operativas y marca alertas o puntos de control en el mapa.
- Administrador: gestiona flota, puertos, viajes, mantenimientos y usuarios, incluida la suspensión de cuentas.

### Uso responsable

- Registra solo información real y verificable: una inspección o un incidente falso afecta a otras personas.
- No intentes acceder a datos de otros clientes ni a funciones de otro rol.
- No automatices peticiones masivas; el servidor limita los intentos para proteger a todos.

### Tu cuenta

Eres responsable de lo que se haga con tu acceso. Un administrador puede suspender una cuenta ante un uso indebido; la suspensión cierra sus sesiones al momento.

### Límites del servicio

Las fechas de llegada y posiciones son estimaciones. NaviPort no sustituye los documentos oficiales del transportista ni de la aduana (SENAE).

### Cambios en estos términos

Si cambian, se actualiza la fecha de vigencia que aparece al inicio de este documento.

## Seguridad y sesiones

*Vigente desde el 21 de diciembre de 2026.* Cómo protegemos tu acceso y qué puedes hacer tú para mantenerlo seguro.

**En resumen**

- **Sesión con caducidad.** El acceso vence a las 24 horas y se puede revocar al instante.
- **Cierre limpio.** Cerrar sesión la borra del dispositivo y la anula en el servidor.
- **Intentos limitados.** Demasiados intentos fallidos bloquean el acceso un minuto.

### Cómo funciona tu sesión

- Al entrar recibes un token firmado que caduca a las 24 horas.
- Cada petición se comprueba contra la lista de sesiones activas del servidor: una sesión revocada deja de funcionar al instante, aunque el token no haya caducado.
- Puedes tener hasta 10 sesiones abiertas (por ejemplo, teléfono y navegador).

### Cerrar sesión

- Cerrar sesión revoca esa sesión en el servidor y borra los datos de sesión del dispositivo.
- Pasar de la web a la app móvil en el mismo equipo cierra las sesiones web de esa pestaña.
- Cambiar la contraseña cierra todas tus otras sesiones; solo sigue abierta la del dispositivo desde el que la cambiaste.
- Si un administrador suspende tu cuenta o cambia tu rol, tus sesiones se cierran al momento.

### Protección frente a abusos

- Inicio de sesión: 5 intentos fallidos por cuenta y 10 por dirección de red cada minuto.
- Registro, cambio de contraseña, soporte y cotizaciones tienen límites propios.
- Toda la entrada se valida en el servidor (formatos, rangos y coordenadas) y se rechazan campos no esperados.

### Tu parte

- Usa una contraseña que no uses en otros sitios y no la compartas.
- Cierra sesión en equipos compartidos.
- Si crees que alguien conoce tu contraseña, cámbiala desde Perfil: así cierras sus sesiones.
- Avisa a soporte si ves actividad que no reconoces.

## Para el equipo

- Cada afirmación de estos textos corresponde a algo que el sistema hace hoy (caducidad del JWT, límites de intentos, revocación al cambiar la contraseña, OCR en el dispositivo, sin GPS). Si cambias ese comportamiento, cambia el texto en `politicas.ts` y vuelve a generar este archivo.
- Al cambiar una política, actualiza `VERSION_POLITICAS` en `politicas.ts`: la fecha se muestra al usuario.
