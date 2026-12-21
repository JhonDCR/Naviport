/**
 * Políticas de NaviPort: una sola fuente de texto para la app móvil (hoja desde Perfil e inicio de sesión)
 * y la web (/privacidad, /terminos, /seguridad). `docs/POLITICAS.md` es la versión para el equipo y debe
 * cambiar a la vez que este archivo.
 */

export type IdPolitica = 'privacidad' | 'terminos' | 'seguridad';

export interface SeccionPolitica {
  readonly id: string;
  readonly titulo: string;
  readonly parrafos?: readonly string[];
  readonly puntos?: readonly string[];
  /** Enlace a una fuente externa oficial (se abre fuera de la app). */
  readonly enlace?: { readonly texto: string; readonly url: string };
}

export interface Politica {
  readonly id: IdPolitica;
  readonly titulo: string;
  /** Una frase: para qué sirve el documento. */
  readonly entrada: string;
  /** Fecha de la versión vigente (AAAA-MM-DD). */
  readonly vigente: string;
  /** Tres ideas clave, para quien no va a leer todo. */
  readonly resumen: readonly { readonly titulo: string; readonly texto: string }[];
  readonly secciones: readonly SeccionPolitica[];
}

export const VERSION_POLITICAS = '2026-12-21';

const privacidad: Politica = {
  id: 'privacidad',
  titulo: 'Privacidad y datos',
  entrada: 'Qué datos usa NaviPort, para qué, dónde se guardan y cómo retirar cada permiso.',
  vigente: VERSION_POLITICAS,
  resumen: [
    { titulo: 'Lo justo para operar.', texto: 'Tu cuenta y los datos de tus embarques; nada para publicidad.' },
    { titulo: 'Sin GPS del teléfono.', texto: 'La posición que ves es la del buque, no la tuya.' },
    { titulo: 'Tú decides los permisos.', texto: 'Cámara y avisos se piden con explicación y se retiran desde Ajustes.' },
  ],
  secciones: [
    {
      id: 'datos-cuenta',
      titulo: 'Datos de tu cuenta',
      puntos: [
        'Nombre, correo, rol y, en clientes, los datos de la empresa (razón social, RUC y dirección).',
        'La contraseña se guarda solo como un resumen cifrado (bcrypt); nadie puede leerla, tampoco el equipo de NaviPort.',
      ],
    },
    {
      id: 'datos-operacion',
      titulo: 'Datos de operación',
      puntos: [
        'Embarques, cargas, cotizaciones, pagos simulados y tickets de soporte asociados a tu cuenta.',
        'En operadores: turnos, inspecciones y reportes de incidentes, con la hora y quién los registró.',
        'Un registro de auditoría (inicios y cierres de sesión, cambios de datos) para investigar usos indebidos.',
      ],
    },
    {
      id: 'ubicacion',
      titulo: 'Ubicación',
      parrafos: [
        'La app no solicita ni usa el GPS de tu teléfono. Las posiciones del mapa son de los buques y vienen de la telemetría del viaje o del simulador de la plataforma.',
        'La posición en vivo de cada buque se descarta a los 15 minutos sin reportes; la última posición queda en el viaje con su fecha y su origen.',
      ],
    },
    {
      id: 'camara',
      titulo: 'Cámara y fotos',
      puntos: [
        'Solo el escáner del operador usa la cámara, y solo después de explicarte para qué.',
        'La lectura del código del contenedor (OCR y QR) ocurre en el propio teléfono; el video no se envía.',
        'Una foto se sube únicamente si la adjuntas como evidencia de una inspección o incidente (máx. 5 MB).',
        'Sin cámara puedes escribir el código o elegir una imagen de la galería.',
      ],
    },
    {
      id: 'notificaciones',
      titulo: 'Notificaciones',
      parrafos: [
        'Los avisos informan cambios de estado de tus envíos o de tu turno. Se activan desde Perfil y el sistema te pide permiso la primera vez.',
      ],
    },
    {
      id: 'en-el-dispositivo',
      titulo: 'Qué queda en tu dispositivo',
      puntos: [
        'Móvil: tu sesión, el tema claro u oscuro y, sin conexión, las inspecciones pendientes de enviar.',
        'Web: la sesión vive solo en la pestaña abierta y se borra al cerrarla.',
        'Al cerrar sesión se borra la sesión del dispositivo y se revoca en el servidor.',
      ],
    },
    {
      id: 'retirar-permisos',
      titulo: 'Cómo retirar cada permiso',
      puntos: [
        'Avisos: desactívalos en Perfil, o en Ajustes del teléfono › Apps › NaviPort › Notificaciones.',
        'Cámara: Ajustes del teléfono › Apps › NaviPort › Permisos › Cámara › No permitir.',
        'La app sigue funcionando sin estos permisos; solo se pierde la función que dependía de ellos.',
      ],
    },
    {
      id: 'tus-derechos',
      titulo: 'Tus derechos',
      parrafos: [
        'Conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador puedes pedir acceso, corrección, eliminación u oposición al uso de tus datos, y una copia portable.',
        'Escríbenos desde Perfil › Escribir a un agente (en la web, desde Soporte); respondemos en «Mis tickets de soporte». Los registros de auditoría y de operación pueden conservarse aunque elimines la cuenta, para responder por lo que se hizo con ella.',
      ],
      enlace: {
        texto: 'Normativa ecuatoriana de protección de datos',
        url: 'https://www.spdp.gob.ec/docs/proteccion-de-datos-personales/general/normativa/',
      },
    },
  ],
};

const terminos: Politica = {
  id: 'terminos',
  titulo: 'Términos de uso',
  entrada: 'Las reglas para usar NaviPort según tu rol y lo que puedes esperar del servicio.',
  vigente: VERSION_POLITICAS,
  resumen: [
    { titulo: 'Una cuenta, una persona.', texto: 'No compartas tu acceso; lo que se hace con él queda a tu nombre.' },
    { titulo: 'Cada rol ve lo suyo.', texto: 'El servidor comprueba el rol en cada petición.' },
    { titulo: 'Las fechas son estimadas.', texto: 'Clima, puertos y aduanas pueden cambiar la llegada.' },
  ],
  secciones: [
    {
      id: 'servicio',
      titulo: 'El servicio',
      parrafos: [
        'NaviPort (OceanTrack) permite seguir importaciones marítimas desde Shanghái y Miami hacia Guayaquil, cotizar fletes y registrar la operación en puerto. Es un proyecto académico: los pagos de cotizaciones son simulados y no mueven dinero real.',
      ],
    },
    {
      id: 'roles',
      titulo: 'Qué puede hacer cada rol',
      puntos: [
        'Cliente: consulta sus embarques, pide y acepta cotizaciones, recibe avisos y abre tickets de soporte.',
        'Operador: inicia y termina su turno, escanea contenedores, registra inspecciones y reporta incidentes con evidencia.',
        'Gerente: consulta indicadores y reportes, atiende alertas operativas y marca alertas o puntos de control en el mapa.',
        'Administrador: gestiona flota, puertos, viajes, mantenimientos y usuarios, incluida la suspensión de cuentas.',
      ],
    },
    {
      id: 'uso-responsable',
      titulo: 'Uso responsable',
      puntos: [
        'Registra solo información real y verificable: una inspección o un incidente falso afecta a otras personas.',
        'No intentes acceder a datos de otros clientes ni a funciones de otro rol.',
        'No automatices peticiones masivas; el servidor limita los intentos para proteger a todos.',
      ],
    },
    {
      id: 'cuenta',
      titulo: 'Tu cuenta',
      parrafos: [
        'Eres responsable de lo que se haga con tu acceso. Un administrador puede suspender una cuenta ante un uso indebido; la suspensión cierra sus sesiones al momento.',
      ],
    },
    {
      id: 'limites',
      titulo: 'Límites del servicio',
      parrafos: [
        'Las fechas de llegada y posiciones son estimaciones. NaviPort no sustituye los documentos oficiales del transportista ni de la aduana (SENAE).',
      ],
    },
    {
      id: 'cambios',
      titulo: 'Cambios en estos términos',
      parrafos: ['Si cambian, se actualiza la fecha de vigencia que aparece al inicio de este documento.'],
    },
  ],
};

const seguridad: Politica = {
  id: 'seguridad',
  titulo: 'Seguridad y sesiones',
  entrada: 'Cómo protegemos tu acceso y qué puedes hacer tú para mantenerlo seguro.',
  vigente: VERSION_POLITICAS,
  resumen: [
    { titulo: 'Sesión con caducidad.', texto: 'El acceso vence a las 24 horas y se puede revocar al instante.' },
    { titulo: 'Cierre limpio.', texto: 'Cerrar sesión la borra del dispositivo y la anula en el servidor.' },
    { titulo: 'Intentos limitados.', texto: 'Demasiados intentos fallidos bloquean el acceso un minuto.' },
  ],
  secciones: [
    {
      id: 'como-funciona',
      titulo: 'Cómo funciona tu sesión',
      puntos: [
        'Al entrar recibes un token firmado que caduca a las 24 horas.',
        'Cada petición se comprueba contra la lista de sesiones activas del servidor: una sesión revocada deja de funcionar al instante, aunque el token no haya caducado.',
        'Puedes tener hasta 10 sesiones abiertas (por ejemplo, teléfono y navegador).',
      ],
    },
    {
      id: 'cierre',
      titulo: 'Cerrar sesión',
      puntos: [
        'Cerrar sesión revoca esa sesión en el servidor y borra los datos de sesión del dispositivo.',
        'Pasar de la web a la app móvil en el mismo equipo cierra las sesiones web de esa pestaña.',
        'Cambiar la contraseña cierra todas tus otras sesiones; solo sigue abierta la del dispositivo desde el que la cambiaste.',
        'Si un administrador suspende tu cuenta o cambia tu rol, tus sesiones se cierran al momento.',
      ],
    },
    {
      id: 'proteccion',
      titulo: 'Protección frente a abusos',
      puntos: [
        'Inicio de sesión: 5 intentos fallidos por cuenta y 10 por dirección de red cada minuto.',
        'Registro, cambio de contraseña, soporte y cotizaciones tienen límites propios.',
        'Toda la entrada se valida en el servidor (formatos, rangos y coordenadas) y se rechazan campos no esperados.',
      ],
    },
    {
      id: 'tu-parte',
      titulo: 'Tu parte',
      puntos: [
        'Usa una contraseña que no uses en otros sitios y no la compartas.',
        'Cierra sesión en equipos compartidos.',
        'Si crees que alguien conoce tu contraseña, cámbiala desde Perfil: así cierras sus sesiones.',
        'Avisa a soporte si ves actividad que no reconoces.',
      ],
    },
  ],
};

export const POLITICAS: Readonly<Record<IdPolitica, Politica>> = { privacidad, terminos, seguridad };

export const ORDEN_POLITICAS: readonly IdPolitica[] = ['privacidad', 'terminos', 'seguridad'];

/** Fecha de vigencia para mostrar («21 de diciembre de 2026»). */
export function fechaVigencia(iso: string): string {
  const [anio, mes, dia] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(anio, mes - 1, dia)));
}
