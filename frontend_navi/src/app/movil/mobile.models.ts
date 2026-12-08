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
  departureDate: string;
  arrivalDate: string;
  etaText: string;
  etaSummary: string;
  stageLabel: string;
  containersCount: number;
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
