/** Conversación de soporte: la misma lógica para el chat de la web y el de la app. */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export type TicketState = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';
export type TicketType = 'agente_aduanas' | 'supervisor' | 'fallo_app' | 'consulta_general';

export interface Mensaje {
  autor: 'usuario' | 'equipo';
  nombre: string;
  texto: string;
  fecha?: string;
}

/** Consulta de soporte tal como la da la API: la ven quien la escribió y el equipo que la atiende. */
export interface Ticket {
  _id: string;
  codigo: string;
  tipo: TicketType;
  asunto: string;
  mensaje: string;
  estado: TicketState;
  prioridad: string;
  rolUsuario?: string;
  codigoContenedor?: string;
  respuesta?: string;
  fechaRespuesta?: string;
  mensajes?: Mensaje[];
  createdAt?: string;
  usuarioId?: string | { nombre?: string; correo?: string };
}

export interface EstadoTicket { label: string; tone: 'danger' | 'pending' | 'success' | 'neutral' | 'info' }

export const estadosEquipo: Record<TicketState, EstadoTicket> = {
  abierto: { label: 'Abierta', tone: 'danger' },
  en_proceso: { label: 'En proceso', tone: 'pending' },
  resuelto: { label: 'Resuelta', tone: 'success' },
  cerrado: { label: 'Cerrada', tone: 'neutral' },
};

const estadosCliente: Record<TicketState, EstadoTicket> = {
  abierto: { label: 'Recibida', tone: 'pending' },
  en_proceso: { label: 'En revisión', tone: 'info' },
  resuelto: { label: 'Resuelta', tone: 'success' },
  cerrado: { label: 'Cerrada', tone: 'neutral' },
};

const tipos: readonly string[] = ['agente_aduanas', 'supervisor', 'fallo_app', 'consulta_general'] satisfies TicketType[];

export function isTicket(value: unknown): value is Ticket {
  return isRecord(value)
    && ['_id', 'codigo', 'asunto', 'mensaje', 'prioridad'].every(field => typeof value[field] === 'string')
    && tipos.includes(String(value['tipo']))
    && Object.hasOwn(estadosEquipo, String(value['estado']));
}

export function solicitante(ticket: Ticket): string {
  if (typeof ticket.usuarioId === 'string') return 'Usuario';
  return ticket.usuarioId?.nombre || ticket.usuarioId?.correo || 'Usuario';
}

export const iniciales = (nombre: string): string =>
  nombre.split(/\s+/).slice(0, 2).map(palabra => palabra.charAt(0).toLocaleUpperCase('es')).join('');

/** Toda la conversación en orden: la consulta, lo que siguió y, en las anteriores al chat, su única respuesta. */
export function conversacion(ticket: Ticket): Mensaje[] {
  const primera: Mensaje = { autor: 'usuario', nombre: solicitante(ticket), texto: ticket.mensaje, fecha: ticket.createdAt };
  if (ticket.mensajes?.length) return [primera, ...ticket.mensajes];
  return ticket.respuesta ? [primera, { autor: 'equipo', nombre: 'NaviPort', texto: ticket.respuesta, fecha: ticket.fechaRespuesta }] : [primera];
}

export const ultimo = (ticket: Ticket): Mensaje => conversacion(ticket).at(-1)!;

export const atendida = (ticket: Ticket): boolean => ticket.estado === 'resuelto' || ticket.estado === 'cerrado';

/** Para quien preguntó importa si ya le contestaron, no el trámite interno. */
export function estadoParaCliente(ticket: Ticket): EstadoTicket {
  return !atendida(ticket) && ultimo(ticket).autor === 'equipo' ? { label: 'Respondida', tone: 'success' } : estadosCliente[ticket.estado];
}
