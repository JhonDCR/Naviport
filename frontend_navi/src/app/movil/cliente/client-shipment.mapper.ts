import { fechaCorta, fechaYHora } from '../../shared/fecha-corta.pipe';
import { leerCoordenada } from '../../shared/geo/coordenadas';
import { siguientePaso } from '../../shared/siguiente-paso';
import { MobileShipment, ShipmentTimelineEvent } from '../mobile.models';

type ShipmentStatus = MobileShipment['status'];

/** Nombre legible y explicación corta de cada estado, para que el cliente sepa qué significa sin tecnicismos. */
export const SHIPMENT_STATUS_INFO: Record<ShipmentStatus, { label: string; hint: string; badge: string }> = {
  'EN RUTA': { label: 'En ruta', hint: 'El buque ya zarpó y navega hacia el puerto de destino.', badge: 'badge-ruta' },
  PROGRAMADO: { label: 'Programado', hint: 'Tu carga tiene espacio reservado; el buque todavía no zarpa.', badge: 'badge-puerto' },
  RETRASADO: { label: 'Con retraso', hint: 'El viaje va con retraso respecto a la fecha prevista.', badge: 'badge-retraso' },
  'EN ADUANA': { label: 'En aduana', hint: 'El contenedor está en revisión aduanera en el puerto.', badge: 'badge-aduana' },
  ENTREGADO: { label: 'Entregado', hint: 'La carga llegó a destino y el envío está cerrado.', badge: 'badge-ok' },
};

export const SHIPMENT_STATUS_ORDER: ShipmentStatus[] = ['EN RUTA', 'PROGRAMADO', 'RETRASADO', 'EN ADUANA', 'ENTREGADO'];

export interface ApiShipment {
  id: string;
  codigoContenedor: string;
  tipo?: string;
  pesoToneladas?: number;
  viaje?: {
    codigo?: string;
    buque?: string;
    origen?: string;
    destino?: string;
    salida?: string | Date | null;
    llegadaEstimada?: string | Date | null;
    fechas?: {
      salida?: string | Date | null;
      llegadaEstimada?: string | Date | null;
    };
    estado?: string;
    diasRestantes?: number;
    progreso?: number;
    ultimaPosicion?: { coordinates?: number[] } | null;
  } | null;
  eventos?: Array<{
    estado?: string;
    fecha?: string | Date;
    ubicacion?: string;
    descripcion?: string | null;
    completado?: boolean;
  }>;
}

function parseDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** «23 dic 2026», el mismo formato que la web. */
function dateLabel(value: Date | null): string {
  return value ? fechaCorta(value) : 'Sin fecha';
}

/**
 * Avance del viaje. La lista (`/cargas/mis-cargas`) ya lo trae; el detalle (`/cargas/:id`) no, así que se calcula con
 * la misma regla del backend: fracción del tiempo previsto transcurrida, con tope de 95 % hasta que el viaje finaliza.
 */
function voyageProgress(
  reported: number | undefined,
  delivered: boolean,
  departure: Date | null,
  arrival: Date | null,
  now: number,
): number {
  if (delivered) return 1;
  if (typeof reported === 'number' && Number.isFinite(reported)) return Math.max(0, Math.min(1, reported));
  if (!departure || !arrival || arrival.getTime() <= departure.getTime()) return 0;
  const elapsed = (now - departure.getTime()) / (arrival.getTime() - departure.getTime());
  return Number(Math.max(0, Math.min(0.95, elapsed)).toFixed(2));
}

/** Última posición reportada del buque, validada (WGS84, [lng, lat]); `null` si falta o está fuera de rango. */
function lastPosition(voyage: ApiShipment['viaje']): [number, number] | null {
  return leerCoordenada(voyage?.ultimaPosicion);
}

function splitPort(value?: string): { city: string; terminal: string; code: string } {
  if (!value || value === 'N/A') {
    return { city: 'Por confirmar', terminal: 'Puerto pendiente', code: '---' };
  }
  const match = value.match(/^([^()]+?)(?:\s*\(([^-()]+)(?:-\s*([^()]+))?\))?$/);
  const city = match?.[1]?.trim() ?? value;
  const terminal = match?.[2]?.trim() ?? city;
  const country = match?.[3]?.trim() ?? '';
  const countryCodes: Record<string, string> = {
    China: 'CHN',
    Ecuador: 'ECU',
    'Estados Unidos': 'USA',
    USA: 'USA',
  };
  return {
    city,
    terminal,
    code: countryCodes[country] ?? (country.slice(0, 3).toUpperCase() || '---'),
  };
}

function mapTimeline(
  events: ApiShipment['eventos'],
  stageLabel: string,
  delivered: boolean,
): ShipmentTimelineEvent[] {
  if (!events?.length) {
    return [{
      title: stageLabel,
      timestamp: 'Estado actual',
      description: 'Consulta el detalle del envío para ver sus próximas actualizaciones.',
      state: 'active',
    }];
  }

  let activeAssigned = false;
  const timeline = events.map((event) => {
    const date = parseDate(event.fecha);
    const completed = event.completado !== false;
    let state: ShipmentTimelineEvent['state'] = 'pending';
    if (completed) {
      state = 'done';
    } else if (!activeAssigned) {
      state = 'active';
      activeAssigned = true;
    }
    return {
      title: event.estado || 'Actualización del envío',
      timestamp: date ? fechaYHora(date) : 'Fecha no disponible',
      description: [event.ubicacion, event.descripcion].filter(Boolean).join(' · ')
        || 'Actualización registrada para este envío.',
      state,
    };
  });
  const lastEvent = timeline[timeline.length - 1];
  if (!delivered && lastEvent && !timeline.some((event) => event.state === 'active')) {
    lastEvent.state = 'active';
  }
  return timeline;
}

export function mapApiShipment(shipment: ApiShipment, now = Date.now()): MobileShipment {
  const voyage = shipment.viaje;
  const origin = splitPort(voyage?.origen);
  const destination = splitPort(voyage?.destino);
  const departure = parseDate(voyage?.salida ?? voyage?.fechas?.salida);
  const arrival = parseDate(voyage?.llegadaEstimada ?? voyage?.fechas?.llegadaEstimada);
  const lastEvent = shipment.eventos?.[shipment.eventos.length - 1];
  const rawStatus = `${voyage?.estado ?? ''} ${lastEvent?.estado ?? ''}`.toLowerCase();
  const status: MobileShipment['status'] =
    rawStatus.includes('finaliz') || rawStatus.includes('entreg')
      ? 'ENTREGADO'
      : rawStatus.includes('retras') || rawStatus.includes('demor')
        ? 'RETRASADO'
        : rawStatus.includes('aduana')
          ? 'EN ADUANA'
          : rawStatus.includes('program') || rawStatus.includes('planific')
            ? 'PROGRAMADO'
            : 'EN RUTA';
  // Un envío programado aún no zarpa: mostrar la barra llena por el tiempo transcurrido sería engañoso.
  const progress = status === 'PROGRAMADO'
    ? 0
    : voyageProgress(voyage?.progreso, status === 'ENTREGADO', departure, arrival, now);
  const remainingDays = Math.max(0, Number(voyage?.diasRestantes ?? 0));
  const isDelayedPastEta =
    status === 'RETRASADO' &&
    (remainingDays === 0 || (arrival !== null && arrival.getTime() < now));
  // La fecha prevista ya pasó, pero el viaje no se ha cerrado: «0 días» sería engañoso.
  const arrivalOverdue = status !== 'ENTREGADO' && !isDelayedPastEta && arrival !== null && arrival.getTime() < now;
  const stageLabel = lastEvent?.estado
    || (status === 'ENTREGADO'
      ? 'Entrega completada'
      : status === 'RETRASADO'
        ? 'Con retraso'
        : status === 'PROGRAMADO'
          ? 'Programado'
          : status === 'EN ADUANA'
            ? 'En aduana'
            : 'En ruta');
  const vessel = voyage?.buque || 'Buque pendiente de asignación';
  // El tramo actual no repite la etiqueta de estado: si el último hito es «En ruta», se dice dónde va.
  const hito = lastEvent?.estado?.trim() ?? '';
  const hitoPropio = hito !== '' && !/^(en ruta|con retraso|retrasado|programado)$/i.test(hito);
  const legLabel = status === 'ENTREGADO'
    ? 'Entrega completada'
    : hitoPropio
      ? hito
      : status === 'PROGRAMADO'
        ? `Zarpa el ${dateLabel(departure)}`
        : status === 'EN ADUANA'
          ? 'En aduana'
          : 'En el mar';

  return {
    id: shipment.id,
    code: shipment.codigoContenedor,
    vessel,
    status,
    originCity: origin.city,
    originTerminal: origin.terminal,
    originCode: origin.code,
    destinationCity: destination.city,
    destinationTerminal: destination.terminal,
    destinationCode: destination.code,
    progress,
    position: lastPosition(voyage),
    arrivalOverdue,
    departureDate: dateLabel(departure),
    arrivalDate: dateLabel(arrival),
    etaText: status === 'ENTREGADO'
      ? `Entregado el ${dateLabel(arrival)}`
      : isDelayedPastEta
        ? `Con retraso · se esperaba el ${dateLabel(arrival)}`
        : arrivalOverdue
          ? `Llegada ${dateLabel(arrival)} · por confirmar`
          : arrival
            ? remainingDays === 0
              ? `Llega hoy · ${dateLabel(arrival)}`
              : `Llega en ${remainingDays} ${remainingDays === 1 ? 'día' : 'días'} · ${dateLabel(arrival)}`
            : 'Llegada por confirmar',
    etaSummary: status === 'ENTREGADO'
      ? 'Entrega completada'
      : isDelayedPastEta
        ? `Con retraso (${dateLabel(arrival)})`
        : arrivalOverdue
          ? `Por confirmar (prevista el ${dateLabel(arrival)})`
          : arrival
            ? dateLabel(arrival)
            : 'Por confirmar',
    stageLabel,
    legLabel,
    containersCount: 1,
    weightTons: Number(shipment.pesoToneladas ?? 0),
    timeline: withNextStep(mapTimeline(shipment.eventos, stageLabel, status === 'ENTREGADO'), shipment, {
      estado: voyage?.estado ?? '',
      origen: origin.city === 'Por confirmar' ? null : origin.city,
      destino: destination.city === 'Por confirmar' ? null : destination.city,
      salida: departure?.getTime() ?? null, llegada: arrival?.getTime() ?? null,
    }),
  };
}

/** Si todo lo registrado ya ocurrió y el viaje sigue, el historial termina con lo que falta (igual que la web). */
function withNextStep(
  timeline: ShipmentTimelineEvent[],
  shipment: ApiShipment,
  voyage: Parameters<typeof siguientePaso>[0],
): ShipmentTimelineEvent[] {
  if (!shipment.eventos?.length || shipment.eventos.some((event) => event.completado === false)) return timeline;
  const step = siguientePaso(voyage);
  if (!step) return timeline;
  return [...timeline, {
    title: step.titulo,
    timestamp: step.fecha === null ? 'Por confirmar' : `Previsto · ${fechaCorta(step.fecha)}`,
    description: step.detalle,
    state: 'pending',
  }];
}
