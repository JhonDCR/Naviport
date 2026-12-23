import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { formatDateTime, plural } from '../ui/format';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../ui/web-toast.component';

type TicketState = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';
type TicketStateFilter = 'todos' | TicketState;
type ReplyState = Exclude<TicketState, 'abierto'>;
type TicketType = 'agente_aduanas' | 'supervisor' | 'fallo_app' | 'consulta_general';

interface Ticket {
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
  createdAt?: string;
  usuarioId?: string | { nombre?: string; correo?: string };
}

function isTicket(value: unknown): value is Ticket {
  const states: string[] = ['abierto', 'en_proceso', 'resuelto', 'cerrado'];
  const types: string[] = ['agente_aduanas', 'supervisor', 'fallo_app', 'consulta_general'];
  return isRecord(value)
    && typeof value['_id'] === 'string'
    && typeof value['codigo'] === 'string'
    && typeof value['tipo'] === 'string'
    && types.includes(value['tipo'])
    && typeof value['asunto'] === 'string'
    && typeof value['mensaje'] === 'string'
    && typeof value['estado'] === 'string'
    && states.includes(value['estado'])
    && typeof value['prioridad'] === 'string';
}

const filterLabels: Record<TicketState, string> = { abierto: 'Abiertas', en_proceso: 'En proceso', resuelto: 'Resueltas', cerrado: 'Cerradas' };
const states: Record<TicketState, { label: string; tone: string }> = {
  abierto: { label: 'Abierta', tone: 'danger' },
  en_proceso: { label: 'En proceso', tone: 'pending' },
  resuelto: { label: 'Resuelta', tone: 'success' },
  cerrado: { label: 'Cerrada', tone: 'neutral' },
};

const isDone = (ticket: Ticket): boolean => ticket.estado === 'resuelto' || ticket.estado === 'cerrado';

/** Solicitudes de soporte que atienden Administración y Gerencia. */
@Component({
  selector: 'app-support-inbox',
  imports: [IonIcon, WebSkeletonComponent, WebToastComponent],
  templateUrl: './support-inbox.page.html',
  styleUrl: './support-inbox.page.scss',
})
export class SupportInboxPage {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();

  readonly icons = { refreshOutline };
  readonly states = states;
  readonly stateOptions = Object.entries(states);
  readonly replyOptions: readonly ReplyState[] = ['en_proceso', 'resuelto', 'cerrado'];
  readonly types: Record<TicketType, string> = {
    agente_aduanas: 'Agente de aduanas', supervisor: 'Supervisor', fallo_app: 'Fallo de la app', consulta_general: 'Consulta general',
  };
  readonly date = formatDateTime;

  readonly tickets = signal<readonly Ticket[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly notice = new TimedNotice();
  readonly search = signal('');
  readonly stateFilter = signal<TicketStateFilter>('todos');
  readonly filteredTickets = computed(() => {
    const state = this.stateFilter();
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    return this.tickets().filter(ticket => (state === 'todos' || ticket.estado === state)
      && (!query || [ticket.codigo, ticket.asunto, this.requester(ticket), ticket.codigoContenedor].some(value => value?.toLocaleLowerCase('es-EC').includes(query))));
  });
  /** Pestañas de estado con su cantidad; solo aparecen los estados presentes. */
  readonly filterOptions = computed(() => {
    const tickets = this.tickets();
    const count = (state: TicketState) => tickets.filter(ticket => ticket.estado === state).length;
    return [
      { value: 'todos' as const, label: 'Todas', count: tickets.length },
      ...this.stateOptions.map(([value, state]) => ({ value: value as TicketState, label: filterLabels[value as TicketState], count: count(value as TicketState) }))
        .filter(option => option.count > 0),
    ];
  });
  readonly minReply = 5;
  readonly summary = computed(() => {
    const open = this.tickets().filter(ticket => !isDone(ticket)).length;
    return open ? plural(open, 'solicitud por atender', 'solicitudes por atender') : 'Todas las solicitudes están atendidas';
  });

  /** Solicitud cuyo formulario de respuesta está abierto. */
  readonly answering = signal('');
  readonly draft = signal('');
  readonly nextState = signal<ReplyState>('resuelto');
  readonly pending = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    void this.load();
  }

  requester(ticket: Ticket): string {
    if (typeof ticket.usuarioId === 'string') return ticket.usuarioId;
    return ticket.usuarioId?.nombre || ticket.usuarioId?.correo || ticket.rolUsuario || 'Usuario';
  }

  answer(ticket: Ticket): void {
    this.answering.set(ticket._id);
    this.draft.set('');
    this.nextState.set(ticket.estado === 'abierto' ? 'en_proceso' : 'resuelto');
    this.error.set('');
  }

  async reply(ticket: Ticket): Promise<void> {
    const respuesta = this.draft().trim();
    if (this.pending()) return;
    if (respuesta.length < 5) {
      this.error.set('La respuesta debe tener al menos 5 caracteres.');
      return;
    }
    this.pending.set(ticket._id);
    this.error.set('');
    try {
      const data = await this.api.call(`soporte/${encodeURIComponent(ticket._id)}/responder`, {
        method: 'PATCH', body: { respuesta, estado: this.nextState() }, signal: this.lifetime.signal,
      });
      if (!isTicket(data)) throw new Error('Respuesta no válida');
      this.tickets.update(tickets => tickets.map(item => item._id === data._id ? data : item));
      this.answering.set('');
      this.notice.show('Respuesta enviada.');
    } catch {
      if (!this.lifetime.signal.aborted) this.error.set('No pudimos enviar la respuesta. La solicitud no cambió.');
    } finally {
      this.pending.set('');
    }
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const { signal } = this.lifetime;
    try {
      const data: unknown[] = await this.api.list('soporte', signal);
      if (!data.every(isTicket)) throw new Error('Respuesta no válida');
      this.tickets.set(data.sort((a, b) => Number(isDone(a)) - Number(isDone(b))));
    } catch {
      if (!signal.aborted) this.error.set('No se pudieron consultar las solicitudes.');
    } finally {
      this.loading.set(false);
    }
  }
}
