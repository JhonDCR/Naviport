import { MobileShipment } from '../mobile.models';
import { SHIPMENT_STATUS_INFO, SHIPMENT_STATUS_ORDER } from './client-shipment.mapper';

/** Clase de la marca de estado (`.c-estado`), la misma en todas las pantallas del Cliente. */
export const ESTADO_CLASE: Record<MobileShipment['status'], string> = {
  'EN RUTA': 'es-mar',
  PROGRAMADO: 'es-previsto',
  RETRASADO: 'es-retraso',
  'EN ADUANA': 'es-aduana',
  ENTREGADO: 'es-ok',
};

const SIN_FECHA = 'Sin fecha';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const NOMBRES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** La fecha prevista ya no vale: pasó sin que el viaje llegara, o nunca se fijó. */
export function sinFechaVigente(shipment: MobileShipment): boolean {
  if (shipment.status === 'ENTREGADO') return false;
  return shipment.arrivalOverdue || shipment.arrivalDate === SIN_FECHA || shipment.etaText.startsWith('Con retraso');
}

/** Titular de un envío: lo que falta en pocas palabras y, debajo, la frase con la fecha y el destino. */
export function titularLlegada(shipment: MobileShipment): { cifra: string; frase: string } {
  const { arrivalDate: fecha, destinationCity: destino } = shipment;
  const lugar = destino === 'Por confirmar' ? '' : ` a ${destino}`;
  if (shipment.status === 'ENTREGADO') {
    return { cifra: 'Entregado', frase: fecha === SIN_FECHA ? '' : `Llegó${lugar} el ${fecha}` };
  }
  if (sinFechaVigente(shipment)) {
    return {
      cifra: 'Sin nueva fecha',
      frase: fecha === SIN_FECHA ? 'La naviera aún no confirma la llegada' : `Se esperaba${lugar ? ` en ${destino}` : ''} el ${fecha}`,
    };
  }
  const dias = /^Llega en (\d+ días?)/.exec(shipment.etaText)?.[1];
  return { cifra: dias ?? 'Hoy', frase: `Llega${lugar} el ${fecha}` };
}

/** «23 dic 2026» en partes, para la columna de fechas de la agenda. */
export function diaDeLlegada(shipment: MobileShipment): { dia: string; mes: string; orden: number; grupo: string } | null {
  const [dia, mes, anio] = shipment.arrivalDate.split(' ');
  const indice = MESES.indexOf(mes?.slice(0, 3));
  if (indice < 0 || !anio) return null;
  return { dia, mes, orden: Number(anio) * 10_000 + indice * 100 + Number(dia), grupo: `${NOMBRES[indice]} ${anio}` };
}

export interface GrupoDeEnvios {
  titulo: string;
  envios: MobileShipment[];
}

/**
 * Agenda de llegadas. Primero lo que espera una fecha nueva, de lo más atrasado a lo más reciente; después, por mes: los envíos en curso del más
 * próximo al más lejano y los entregados del más reciente al más antiguo.
 */
export function agendaDeLlegadas(shipments: readonly MobileShipment[]): GrupoDeEnvios[] {
  const orden = (item: MobileShipment) => diaDeLlegada(item)?.orden ?? Number.MAX_SAFE_INTEGER;
  const pendientes = shipments.filter((item) => sinFechaVigente(item)).sort((a, b) => orden(a) - orden(b));
  const fechados = shipments
    .filter((item) => !sinFechaVigente(item))
    .map((item) => ({ item, llegada: diaDeLlegada(item) }))
    .sort((a, b) => {
      const diferencia = (a.llegada?.orden ?? 0) - (b.llegada?.orden ?? 0);
      return a.item.status === 'ENTREGADO' ? -diferencia : diferencia;
    });
  const grupos: GrupoDeEnvios[] = pendientes.length ? [{ titulo: 'Esperan nueva fecha', envios: pendientes }] : [];
  for (const { item, llegada } of fechados) {
    const titulo = llegada?.grupo ?? 'Sin fecha registrada';
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.titulo === titulo) ultimo.envios.push(item);
    else grupos.push({ titulo, envios: [item] });
  }
  return grupos;
}

/** Cuántos envíos hay en cada estado, en el orden de siempre y solo los que tienen alguno (gráfica de Inicio). */
export function repartoPorEstado(shipments: readonly MobileShipment[]): Array<{ nombre: string; clase: string; total: number }> {
  return SHIPMENT_STATUS_ORDER.map((status) => ({
    nombre: SHIPMENT_STATUS_INFO[status].label,
    clase: ESTADO_CLASE[status],
    total: shipments.filter((item) => item.status === status).length,
  })).filter(({ total }) => total > 0);
}

/** «Shanghai – Guayaquil»; sin puertos asignados, «Ruta por confirmar» una sola vez. */
export function routeText(shipment: MobileShipment): string {
  return shipment.originCity === 'Por confirmar' && shipment.destinationCity === 'Por confirmar'
    ? 'Ruta por confirmar'
    : `${shipment.originCity} – ${shipment.destinationCity}`;
}

/** Lo que oye un lector de pantalla al llegar al envío: lo mismo que se ve, en una frase. */
export function shipmentSummary(shipment: MobileShipment): string {
  return `Envío ${shipment.code}, ${SHIPMENT_STATUS_INFO[shipment.status].label}, de ${shipment.originCity} a ${shipment.destinationCity}. ${shipment.etaText}. Ver envío`;
}
