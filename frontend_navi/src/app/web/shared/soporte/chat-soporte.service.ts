import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import type { Ticket } from './conversacion';

/** Conversación abierta. Vive fuera de las páginas: la ventanita sigue ahí al cambiar de sección. */
@Injectable({ providedIn: 'root' })
export class ChatSoporte {
  private readonly session = inject(WebSessionService).session;
  /** La siguiente sesión no hereda la conversación de la anterior. */
  readonly ticket = linkedSignal<string | undefined, Ticket | null>({
    source: computed(() => this.session()?.accessToken), computation: () => null,
  });
  readonly minimizado = signal(false);

  abrir(ticket: Ticket): void {
    this.ticket.set(ticket);
    this.minimizado.set(false);
  }

  cerrar(): void {
    this.ticket.set(null);
  }
}
