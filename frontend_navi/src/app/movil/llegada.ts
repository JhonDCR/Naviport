import { fechaCorta } from '../shared/fecha-corta.pipe';
import { diaDeLlegada } from './cliente/envio-textos';
import { MobileShipment } from './mobile.models';

/** Fechas de llegada y cifras tal como se escriben en los paneles de Cliente y de Operador. */

const DIA = 86_400_000;

/** Lo único que hace falta de un envío para hablar de su llegada. */
export type Llegada = Pick<MobileShipment, 'arrivalDate' | 'status'>;

/** Día de calendario de «2 dic 2026», para restar fechas sin horas. */
export function dia(texto: string): number | null {
  const partes = diaDeLlegada({ arrivalDate: texto } as MobileShipment);
  return partes && Date.UTC(Math.floor(partes.orden / 10_000), Math.floor((partes.orden % 10_000) / 100), partes.orden % 100) / DIA;
}

/** Días de calendario que faltan (negativo si ya pasó la fecha); `null` sin fecha. */
export function diasHasta(envio: Pick<Llegada, 'arrivalDate'>, ahora: Date): number | null {
  const llegada = dia(envio.arrivalDate);
  const hoy = dia(fechaCorta(ahora));
  return llegada === null || hoy === null ? null : llegada - hoy;
}

/** «2 dic», o «2 ene 2027» si no es de este año. */
export function fechaBreve(fecha: string, ahora = new Date()): string {
  const anio = ` ${fechaCorta(ahora).split(' ')[2]}`;
  return fecha.endsWith(anio) ? fecha.slice(0, -anio.length) : fecha;
}

/** «12,840» y «24.5», como el resto de la app. */
export const miles = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export const enDias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

/** La llegada en pocas palabras: «20 días tarde», «Llega hoy», «Llega el 3 ene». */
export function fraseLlegada(envio: Llegada, ahora = new Date()): string {
  if (envio.status === 'ENTREGADO') return 'Entregado';
  const faltan = diasHasta(envio, ahora);
  if (faltan === null) return 'Llegada por confirmar';
  if (faltan < 0) return `${enDias(-faltan)} tarde`;
  return faltan === 0 ? 'Llega hoy' : `Llega el ${fechaBreve(envio.arrivalDate, ahora)}`;
}
