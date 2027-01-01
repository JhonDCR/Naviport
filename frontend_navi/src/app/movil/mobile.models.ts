export interface ShipmentTimelineEvent {
  title: string;
  timestamp: string;
  description: string;
  state: 'done' | 'active' | 'pending';
}

export interface MobileShipment {
  id: string;
  code: string;
  vessel: string;
  status: 'EN RUTA' | 'RETRASADO' | 'PROGRAMADO' | 'ENTREGADO' | 'EN ADUANA';
  originCity: string;
  originTerminal: string;
  originCode: string;
  destinationCity: string;
  destinationTerminal: string;
  destinationCode: string;
  progress: number;
  /** Última posición reportada del buque [lng, lat]; `null` si el viaje aún no la tiene. */
  position: [number, number] | null;
  /** La llegada prevista ya pasó y el viaje sigue abierto. */
  arrivalOverdue: boolean;
  departureDate: string;
  arrivalDate: string;
  etaText: string;
  etaSummary: string;
  stageLabel: string;
  /** Tramo actual en pocas palabras (p. ej. «En el mar» o «Desembarque en puerto»), sin repetir la etiqueta de estado. */
  legLabel: string;
  containersCount: number;
  /** Tipo de carga tal como llega («Seco»); vacío si falta. */
  cargoType: string;
  weightTons: number;
  timeline: ShipmentTimelineEvent[];
}

export interface MobileScanRecord {
  id: string;
  code: string;
  vessel: string;
  timeAgo: string;
  info: string;
  status: 'OK' | 'Sello' | 'Avería';
  confidence: number;
  image: string | null;
}

export interface MobileNotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  tone: 'info' | 'warning' | 'success';
}

export type TemaAlerta = 'retrasos' | 'envios' | 'cotizaciones' | 'consultas' | 'otros';

/** Alerta del Cliente: guarda la fecha para agruparla por día. */
export interface AlertaCliente {
  id: string;
  title: string;
  detail: string;
  date: Date | null;
  unread: boolean;
  /** Tema con el que se filtra; `otros` si el servidor no lo dice. */
  tema: TemaAlerta;
  /** Contenedor o registro del que habla, para abrirlo. */
  contenedor: string | null;
  referencia: string | null;
}
