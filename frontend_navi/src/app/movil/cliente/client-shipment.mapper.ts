import { ShipmentMock, ShipmentTimelineEvent } from '../../shared/mock-data';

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

function dateLabel(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short' }).format(value)
    : 'Sin fecha';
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
      description: 'Consulta el detalle del embarque para ver sus próximas actualizaciones.',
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
      title: event.estado || 'Actualización del embarque',
      timestamp: date
        ? new Intl.DateTimeFormat('es-EC', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }).format(date)
        : 'Fecha no disponible',
      description: [event.ubicacion, event.descripcion].filter(Boolean).join(' · ')
        || 'Actualización registrada para este embarque.',
      state,
    };
  });
  const lastEvent = timeline[timeline.length - 1];
  if (!delivered && lastEvent && !timeline.some((event) => event.state === 'active')) {
    lastEvent.state = 'active';
  }
  return timeline;
}

export function mapApiShipment(shipment: ApiShipment): ShipmentMock {
  const voyage = shipment.viaje;
  const origin = splitPort(voyage?.origen);
  const destination = splitPort(voyage?.destino);
  const departure = parseDate(voyage?.salida ?? voyage?.fechas?.salida);
  const arrival = parseDate(voyage?.llegadaEstimada ?? voyage?.fechas?.llegadaEstimada);
  const lastEvent = shipment.eventos?.[shipment.eventos.length - 1];
  const rawStatus = `${voyage?.estado ?? ''} ${lastEvent?.estado ?? ''}`.toLowerCase();
  const status: ShipmentMock['status'] =
    rawStatus.includes('finaliz') || rawStatus.includes('entreg')
      ? 'ENTREGADO'
      : rawStatus.includes('retras') || rawStatus.includes('demor')
        ? 'RETRASADO'
        : rawStatus.includes('aduana')
          ? 'EN ADUANA'
          : rawStatus.includes('program') || rawStatus.includes('planific')
            ? 'PROGRAMADO'
            : 'EN RUTA';
  const progress = Math.max(0, Math.min(1, Number(voyage?.progreso ?? (status === 'ENTREGADO' ? 1 : 0))));
  const remainingDays = Math.max(0, Number(voyage?.diasRestantes ?? 0));
  const isDelayedPastEta =
    status === 'RETRASADO' &&
    (remainingDays === 0 || (arrival !== null && arrival.getTime() < Date.now()));
  const stageLabel = lastEvent?.estado
    || (status === 'ENTREGADO'
      ? 'Entrega completada'
      : status === 'RETRASADO'
        ? 'Con retraso'
        : status === 'PROGRAMADO'
          ? 'Programado'
          : status === 'EN ADUANA'
            ? 'En aduana'
            : 'En tránsito');

  return {
    id: shipment.id,
    code: shipment.codigoContenedor,
    vessel: voyage?.buque || 'Buque pendiente de asignación',
    status,
    originCity: origin.city,
    originTerminal: origin.terminal,
    originCode: origin.code,
    destinationCity: destination.city,
    destinationTerminal: destination.terminal,
    destinationCode: destination.code,
    progress,
    departureDate: dateLabel(departure),
    arrivalDate: dateLabel(arrival),
    etaText: status === 'ENTREGADO'
      ? `Entregado (${dateLabel(arrival)})`
      : isDelayedPastEta
        ? `Demorado (${dateLabel(arrival)})`
        : arrival
          ? `${remainingDays} días (${dateLabel(arrival)})`
          : 'Fecha por confirmar',
    etaSummary: status === 'ENTREGADO'
      ? 'Entrega completada'
      : isDelayedPastEta
        ? `Demorado (${dateLabel(arrival)})`
        : arrival
          ? `Arribo estimado: ${dateLabel(arrival)}`
          : 'Arribo por confirmar',
    stageLabel,
    containersCount: 1,
    weightTons: Number(shipment.pesoToneladas ?? 0),
    timeline: mapTimeline(shipment.eventos, stageLabel, status === 'ENTREGADO'),
  };
}
