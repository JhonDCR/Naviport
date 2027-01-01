import { codigoVisible, sinDemo } from '../demo.pipe';
import { dia, diasHasta, enDias, fechaBreve, miles } from '../llegada';
import { MobileShipment } from '../mobile.models';
import { puerto } from '../puertos';

/** Cálculos de presentación de los paneles de Cliente: no piden ni cambian datos. */

/** «Shanghái a Guayaquil», con el nombre que usa la app para cada puerto. */
export function rutaDeEnvio(envio: MobileShipment): string {
  if (envio.originCity === 'Por confirmar' && envio.destinationCity === 'Por confirmar') return 'Ruta por confirmar';
  return `${puerto(envio.originCity, envio.originCode).nombre} a ${puerto(envio.destinationCity, envio.destinationCode).nombre}`;
}

/** Lo que falta para la llegada, en grande, y la frase que lo explica. */
export function titularEnvio(envio: MobileShipment, ahora = new Date()): { titular: string; detalle: string } {
  const fecha = fechaBreve(envio.arrivalDate, ahora);
  const faltan = diasHasta(envio, ahora);
  if (envio.status === 'ENTREGADO') return { titular: 'Entregado', detalle: faltan === null ? '' : `Llegó el ${fecha}` };
  if (faltan === null) return { titular: 'Llegada por confirmar', detalle: 'La naviera aún no fija la fecha' };
  if (faltan < 0) return { titular: `${enDias(-faltan)} de retraso`, detalle: `Se esperaba el ${fecha}` };
  return { titular: faltan === 0 ? 'Llega hoy' : `Llega en ${enDias(faltan)}`, detalle: `Fecha prevista: ${fecha}` };
}

/** Lo que va a la derecha de una fila: los días que faltan o que lleva tarde y, debajo, la fecha. */
export function llegadaEnFila(envio: MobileShipment, ahora = new Date()): { cifra: string; nota: string; tarde: boolean } {
  const faltan = diasHasta(envio, ahora);
  if (faltan === null) return { cifra: '', nota: 'Sin fecha aún', tarde: false };
  const fecha = fechaBreve(envio.arrivalDate, ahora);
  if (envio.status === 'ENTREGADO') return { cifra: fecha.split(' ').slice(0, 2).join(' '), nota: fecha.split(' ')[2] ?? 'llegó', tarde: false };
  if (faltan < 0) return { cifra: enDias(-faltan), nota: 'de retraso', tarde: true };
  return { cifra: faltan === 0 ? 'Hoy' : enDias(faltan), nota: fecha, tarde: false };
}

/** Grupos de Envíos, de lo más urgente a lo que aún no zarpa, y dentro de cada uno primero lo más atrasado. */
const GRUPOS: Array<[MobileShipment['status'], string, string]> = [
  ['RETRASADO', 'Con retraso', 'es-retraso'],
  ['EN RUTA', 'En ruta', 'es-mar'],
  ['EN ADUANA', 'En aduana', 'es-aduana'],
  ['PROGRAMADO', 'Programados', 'es-previsto'],
];

export interface GrupoPorEstado {
  estado: MobileShipment['status'];
  titulo: string;
  clase: string;
  envios: MobileShipment[];
}

export function gruposPorEstado(envios: readonly MobileShipment[]): GrupoPorEstado[] {
  return GRUPOS.map(([estado, titulo, clase]) => ({
    estado, titulo, clase,
    envios: envios.filter(({ status }) => status === estado)
      .sort((a, b) => (dia(a.arrivalDate) ?? Infinity) - (dia(b.arrivalDate) ?? Infinity) || 0),
  })).filter((grupo) => grupo.envios.length > 0);
}

/** Lo que Inicio necesita saber de una cotización. */
export interface CotizacionPendiente {
  _id: string;
  origen: string;
  destino: string;
  estado: string;
  montoUSD?: number;
  aceptadaEn?: string;
  pagoSimulado?: { estado: string };
}

export interface Tarea {
  id: string;
  icono: string;
  titulo: string;
  detalle: string;
  urgente: boolean;
  /** Envío que abre; sin él, la tarea lleva a Cotizaciones. */
  envioId?: string;
}

const MAX_TAREAS = 3;

/** Retrasos primero y después las cotizaciones que esperan al cliente. El envío destacado ya se ve arriba. */
export function tareasDelCliente(cotizaciones: readonly CotizacionPendiente[], envios: readonly MobileShipment[], destacado?: string, ahora = new Date()): Tarea[] {
  const retrasos = envios
    .filter(({ id, status }) => status === 'RETRASADO' && id !== destacado)
    .map((envio): Tarea => {
      const { titular, detalle } = titularEnvio(envio, ahora);
      return { id: `e-${envio.id}`, icono: 'time-outline', titulo: `${codigoVisible(envio.code)}: ${titular}`, detalle: detalle || rutaDeEnvio(envio), urgente: true, envioId: envio.id };
    });
  const precios = cotizaciones
    .filter(({ estado, pagoSimulado }) => estado === 'aprobada' && pagoSimulado?.estado !== 'aprobado')
    .map((cotizacion): Tarea => ({
      id: `c-${cotizacion._id}`,
      icono: 'pricetag-outline',
      titulo: cotizacion.aceptadaEn ? 'Pagar cotización' : 'Aceptar cotización',
      detalle: `${sinDemo(cotizacion.origen)} a ${sinDemo(cotizacion.destino)}${cotizacion.montoUSD === undefined ? '' : `, USD ${miles(cotizacion.montoUSD)}`}`,
      urgente: false,
    }));
  return [...retrasos, ...precios].slice(0, MAX_TAREAS);
}
