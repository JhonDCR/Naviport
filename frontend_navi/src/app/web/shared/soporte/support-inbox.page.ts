import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { chevronForward, refreshOutline } from 'ionicons/icons';
import { SessionApi } from '../api/session-api';
import { plural, timeAgo } from '../ui/format';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { ChatSoporte } from './chat-soporte.service';
import { atendida, estadosEquipo, iniciales, isTicket, solicitante, ultimo, type Ticket, type TicketState } from './conversacion';

type TicketStateFilter = 'todos' | TicketState;

/** La lista se pone al día sola. */
const pollMs = 20_000;
const filterLabels: Record<TicketState, string> = { abierto: 'Abiertas', en_proceso: 'En proceso', resuelto: 'Resueltas', cerrado: 'Cerradas' };

/** Solicitudes de soporte que atienden Administración y Gerencia. Cada una se responde en la ventana de chat. */
@Component({
  selector: 'app-support-inbox',
  imports: [IonIcon, WebSkeletonComponent],
  templateUrl: './support-inbox.page.html',
  styleUrl: './support-inbox.page.scss',
})
export class SupportInboxPage {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();

  readonly chat = inject(ChatSoporte);
  readonly icons = { chevronForward, refreshOutline };
  readonly when = timeAgo;
  readonly done = atendida;
  readonly last = ultimo;
  readonly requester = solicitante;
  readonly initials = (ticket: Ticket): string => iniciales(solicitante(ticket));
  readonly roles: Record<string, string> = { cliente: '· Cliente', operador: '· Operador', gerente: '· Gerencia', admin: '· Administración' };
  readonly states = estadosEquipo;

  readonly tickets = signal<readonly Ticket[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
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
      ...Object.entries(filterLabels).map(([value, label]) => ({ value: value as TicketState, label, count: count(value as TicketState) }))
        .filter(option => option.count > 0),
    ];
  });
  readonly summary = computed(() => {
    const open = this.tickets().filter(ticket => !atendida(ticket)).length;
    return open ? plural(open, 'solicitud por atender', 'solicitudes por atender') : 'Todas las solicitudes están atendidas';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    void this.load();
    const timer = setInterval(() => { if (!document.hidden && !this.loading()) void this.load(true); }, pollMs);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // Lo que se escribe en el chat se ve al momento en la lista.
    effect(() => {
      const ticket = this.chat.ticket();
      if (ticket) untracked(() => this.tickets.update(tickets => tickets.map(item => item._id === ticket._id ? ticket : item)));
    });
  }

  /** En segundo plano conserva la lista si la consulta falla. */
  async load(quiet = false): Promise<void> {
    if (!quiet) {
      this.loading.set(true);
      this.error.set('');
    }
    const { signal } = this.lifetime;
    try {
      const data: unknown[] = await this.api.list('soporte', signal);
      if (!data.every(isTicket)) throw new Error('Respuesta no válida');
      const time = (ticket: Ticket) => Date.parse(ultimo(ticket).fecha ?? '') || 0;
      this.tickets.set(data.sort((a, b) => Number(atendida(a)) - Number(atendida(b)) || time(b) - time(a)));
    } catch {
      if (!signal.aborted && !quiet) this.error.set('No se pudieron consultar las solicitudes.');
    } finally {
      this.loading.set(false);
    }
  }
}
