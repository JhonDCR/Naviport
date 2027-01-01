import type { SeccionPolitica } from './politicas';

/**
 * Ayuda contextual (botón «?») y manual de uso dentro de la app.
 * `docs/MANUAL-USUARIO.md` es la versión completa para el equipo; este archivo es la versión breve que
 * se muestra en pantalla y debe cambiar a la vez.
 */

export interface TemaAyuda {
  readonly titulo: string;
  /** Qué hace la pantalla, en una frase. */
  readonly resumen: string;
  /** De 2 a 3 pasos clave. */
  readonly pasos: readonly string[];
}

export const AYUDA = {
  'inicio-cliente': {
    titulo: 'Tu inicio',
    resumen: 'Dice cuánto falta para tu próxima llegada y qué viene después.',
    pasos: [
      'Arriba está tu próxima llegada. Para elegir cuál va primero, ábrela y toca «Fijar». Debajo, el calendario marca los días con llegadas.',
      'La campana abre tus alertas. Toca una para ir al envío, el precio o la respuesta de la que habla.',
      'Desliza hacia abajo para actualizar los datos.',
    ],
  },
  seguimiento: {
    titulo: 'Envíos',
    resumen: 'Todos tus envíos, agrupados por estado.',
    pasos: [
      'Toca «En camino» o «Entregados» para cambiar de lista. Con más de cinco envíos aparecen el buscador y los filtros.',
      'A la derecha está la fecha de llegada o cuántos días lleva tarde. La barra muestra cuánto del viaje va recorrido.',
      'Toca un envío para abrir su detalle: buque, puertos e historial.',
    ],
  },
  'detalle-envio': {
    titulo: 'Detalle del envío',
    resumen: 'Dónde está el buque y qué ha pasado con tu carga.',
    pasos: [
      'En el mapa, la línea continua es lo recorrido y la punteada lo que falta.',
      'Con los botones compartes el envío, guardas la llegada en tu calendario o preguntas por él. La llegada es una estimación.',
      'Más abajo están el recorrido y «Prepara la llegada»: marca lo que ya hiciste y queda guardado en tu teléfono.',
    ],
  },
  cotizaciones: {
    titulo: 'Cotizaciones',
    resumen: 'Pide un precio para tu ruta y acéptalo cuando llegue.',
    pasos: [
      'Toca «Pedir precio», escribe la ruta y los contenedores y, después, qué vas a enviar.',
      'Lo que espera tu respuesta está en «Te toca a ti». Toca la tarjeta para ver los datos o «Aceptar» si el precio te sirve.',
      'Luego «Pagar»: comprueba la ruta y el total y toca «Confirmar pago». Es un pago de prueba: no se cobra nada.',
    ],
  },
  'inicio-operador': {
    titulo: 'Tu turno',
    resumen: 'Desde aquí inicias el turno y ves el trabajo pendiente.',
    pasos: [
      'Inicia el turno antes de inspeccionar; termínalo al salir.',
      '«Por revisar» muestra los contenedores que faltan; toca uno para empezar. «Registrar hito» e «Incidente» están bajo el botón de escanear.',
      'Sin conexión, las inspecciones se envían solas al volver la red. «Compartir» pasa el resumen del turno a quien sigue.',
    ],
  },
  escaner: {
    titulo: 'Escáner',
    resumen: 'Lee el código del contenedor con la cámara y registra la inspección.',
    pasos: [
      'Lee el código con «Cámara», una foto de «Galería» o escríbelo en «Código». Todo se analiza en el teléfono.',
      'Comprueba el código y di si el precinto coincide con el de la pantalla. La X lo descarta sin guardar para leer otro.',
      'Elige cómo está. Si hay daño, toca la parte en el dibujo. Al guardar puedes reportar el incidente o seguir con el próximo.',
    ],
  },
  geovisor: {
    titulo: 'Mapa en vivo',
    resumen: 'Dónde está cada buque, cuándo llega y qué espera cada puerto.',
    pasos: [
      'Elige un buque para ver su llegada, el mar que le espera y su carga. Los que tienen algo por revisar aparecen primero.',
      'Mueve la barra de abajo para ver dónde estaba la flota o dónde estará; «Volver a ahora» regresa al presente.',
      'Con «Nueva zona» marcas un lugar del mapa y el sistema anota cuándo entra o sale un buque.',
    ],
  },
  reportes: {
    titulo: 'Reportes',
    resumen: 'Indicadores de la operación por periodo, listos para exportar.',
    pasos: [
      'Elige el periodo y los filtros en la barra superior.',
      'Las cifras se calculan en el servidor y se refrescan cada 5 minutos.',
      '«Exportar» lo descarga en PDF o Excel para compartirlo.',
    ],
  },
} as const satisfies Record<string, TemaAyuda>;

export type ClaveAyuda = keyof typeof AYUDA;

export type PublicoManual = 'cliente' | 'operador' | 'gestion';

export interface ManualDeUso {
  readonly publico: PublicoManual;
  readonly titulo: string;
  readonly entrada: string;
  readonly secciones: readonly SeccionPolitica[];
}

const primerosPasos: SeccionPolitica = {
  id: 'primeros-pasos',
  titulo: 'Primeros pasos',
  puntos: [
    'Entra con tu correo y tu contraseña. Los clientes pueden crear su cuenta desde el inicio de sesión; las de operador las crea Administración.',
    'En cada pantalla, el botón «?» explica qué hace y sus pasos clave.',
    'Cambia el tema claro u oscuro, los avisos y la barra de navegación («Editar barra y navegación») desde Perfil.',
  ],
};

const cuenta: SeccionPolitica = {
  id: 'cuenta',
  titulo: 'Tu cuenta y tu sesión',
  puntos: [
    'Cierra sesión desde Perfil; la app te pide confirmarlo.',
    'Cambiar la contraseña cierra tus otras sesiones abiertas.',
    'Si algo falla, escribe a un agente desde Perfil y sigue la respuesta en «Mis consultas».',
  ],
};

export const MANUAL: Readonly<Record<PublicoManual, ManualDeUso>> = {
  cliente: {
    publico: 'cliente',
    titulo: 'Manual de uso · Cliente',
    entrada: 'Sigue tus importaciones de principio a fin.',
    secciones: [
      primerosPasos,
      {
        id: 'seguir-envio',
        titulo: 'Seguir un envío',
        puntos: [
          'Inicio muestra tus envíos en curso; Seguimiento, todos.',
          'En el detalle verás el mapa, la llegada estimada y la línea de tiempo.',
          'Activa los avisos en Perfil para enterarte de cada cambio de estado.',
        ],
      },
      {
        id: 'cotizar',
        titulo: 'Cotizar un flete',
        puntos: [
          'En Cotizaciones toca «Solicitar cotización» y describe la carga.',
          'Si cierras el formulario a medias, la app te pregunta antes de descartarlo.',
          'Acepta el precio recibido y confirma el pago (simulado).',
        ],
      },
      cuenta,
    ],
  },
  operador: {
    publico: 'operador',
    titulo: 'Manual de uso · Operador',
    entrada: 'Registra la operación en puerto desde el teléfono.',
    secciones: [
      primerosPasos,
      {
        id: 'turno',
        titulo: 'Turno',
        puntos: [
          'Inicia el turno en Inicio antes de escanear o reportar.',
          'Termínalo al salir; la app te pide confirmarlo.',
        ],
      },
      {
        id: 'inspeccion',
        titulo: 'Inspeccionar un contenedor',
        puntos: [
          'Abre el escáner y acepta el permiso de cámara (puedes omitirlo y escribir el código).',
          'Revisa el código leído y su % de confianza, elige el estado del precinto y guarda.',
          'Adjunta una foto solo si es evidencia útil; sin conexión, la inspección queda pendiente y se envía sola.',
        ],
      },
      {
        id: 'incidente',
        titulo: 'Reportar un incidente',
        puntos: [
          'Desde Inicio, «Reportar incidente»: contenedor, tipo, descripción y foto opcional.',
          'Cada incidente crea una alerta para gerencia; uno de gravedad alta marca además el viaje «Con retraso».',
        ],
      },
      cuenta,
    ],
  },
  gestion: {
    publico: 'gestion',
    titulo: 'Manual de uso · Gerencia y Administración',
    entrada: 'Supervisa la operación y gestiona la plataforma desde la web.',
    secciones: [
      {
        id: 'gerencia',
        titulo: 'Gerencia',
        puntos: [
          'Panel: indicadores de puntualidad y toneladas (se refrescan cada 5 minutos).',
          'Alertas: viajes con retraso, mantenimientos vencidos e incidentes; atiéndelas desde su tarjeta.',
          'Geovisor: puedes marcar alertas y puntos de control; los puertos los gestiona Administración.',
        ],
      },
      {
        id: 'administracion',
        titulo: 'Administración',
        puntos: [
          'Flota: buques, puertos (con su UN/LOCODE), viajes y mantenimientos.',
          'Mover un puerto en el geovisor actualiza el puerto en Flota, y al revés.',
          'Usuarios: alta, cambio de rol y suspensión; suspender cierra sus sesiones al instante.',
        ],
      },
      cuenta,
    ],
  },
};
