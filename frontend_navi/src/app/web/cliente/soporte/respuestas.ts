export interface Respuesta {
  tema: Tema;
  pregunta: string;
  texto: string;
  /** Pasos o definiciones, cuando una lista se lee mejor que un párrafo. */
  lista?: readonly { nombre: string; texto: string }[];
  enlace?: { texto: string; ruta: string; consulta?: Record<string, string> };
}

export const temas = [
  { value: 'envios', label: 'Mis envíos' },
  { value: 'documentos', label: 'Documentos y aduana' },
  { value: 'cotizaciones', label: 'Cotizaciones' },
  { value: 'cuenta', label: 'Mi cuenta' },
] as const;
export type Tema = (typeof temas)[number]['value'];

export const respuestas: readonly Respuesta[] = [
  {
    tema: 'envios', pregunta: '¿Dónde está mi contenedor?',
    texto: 'Abre el envío: verás el recorrido, la fecha prevista y cada movimiento registrado. La posición del buque se estima con las fechas de salida y llegada.',
    enlace: { texto: 'Ver mis envíos en curso', ruta: '/portal-cliente/envios', consulta: { estado: 'curso' } },
  },
  {
    tema: 'envios', pregunta: 'Mi envío aparece con retraso, ¿qué hago?',
    texto: 'No tienes que hacer nada para que siga su viaje. Cuando la naviera confirme la nueva fecha la verás en el envío. Si el retraso afecta una entrega, escríbenos con el contenedor y la fecha que necesitas.',
    enlace: { texto: 'Ver los envíos con retraso', ruta: '/portal-cliente/envios', consulta: { estado: 'retraso' } },
  },
  {
    tema: 'envios', pregunta: '¿Qué significa cada estado?', texto: 'Cada envío está siempre en uno de estos cuatro:',
    lista: [
      { nombre: 'Programado', texto: 'El viaje está confirmado y el buque aún no zarpa.' },
      { nombre: 'En ruta', texto: 'Tu contenedor va a bordo hacia su destino.' },
      { nombre: 'Con retraso', texto: 'Llegará después de la fecha prevista.' },
      { nombre: 'Entregado', texto: 'El viaje terminó.' },
    ],
  },
  {
    tema: 'envios', pregunta: '¿Cómo me entero de un cambio?',
    texto: 'La campana de la barra superior muestra cuántos avisos tienes sin leer. Se actualiza sola mientras tengas la página abierta.',
    enlace: { texto: 'Ver mis avisos', ruta: '/portal-cliente/notificaciones' },
  },
  {
    tema: 'documentos', pregunta: '¿Dónde descargo el manifiesto?',
    texto: 'Abre el envío y pulsa «Ver el manifiesto». Ahí aparece el estado en aduana y el botón para guardarlo en PDF.',
    enlace: { texto: 'Elegir un envío', ruta: '/portal-cliente/envios' },
  },
  {
    tema: 'documentos', pregunta: '¿Puedo pasar mi lista de envíos a Excel?',
    texto: 'Sí. En Envíos, «Descargar Excel» guarda la lista con los filtros que tengas puestos.',
    enlace: { texto: 'Ir a Envíos', ruta: '/portal-cliente/envios' },
  },
  {
    tema: 'cotizaciones', pregunta: '¿Cómo pido un precio?',
    texto: 'Indica la ruta, el tipo de contenedor, la cantidad, el peso y la mercancía. Revisamos la solicitud y te enviamos el precio con sus condiciones.',
    enlace: { texto: 'Solicitar una cotización', ruta: '/portal-cliente/cotizaciones', consulta: { nueva: '1' } },
  },
  {
    tema: 'cotizaciones', pregunta: '¿Qué pasa cuando acepto una cotización?',
    texto: 'Aceptas el precio y las condiciones. Todavía no se crea el envío ni se reserva el buque: nuestro equipo lo coordina contigo y, cuando esté listo, lo verás en Envíos.',
    enlace: { texto: 'Ver mis cotizaciones', ruta: '/portal-cliente/cotizaciones' },
  },
  {
    tema: 'cuenta', pregunta: '¿Cómo cambio mis datos o mi contraseña?',
    texto: 'Desde tu perfil, el ícono de la persona en la barra superior. Para cambiar la contraseña necesitas la actual.',
    enlace: { texto: 'Ir a mi perfil', ruta: '/portal-cliente/perfil' },
  },
];
