import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { webRequest } from '../../shared/api/web-api';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../../shared/paneles/board-date-filter.component';
import { BoardWidgetComponent } from '../../shared/paneles/board-widget.component';
import type { Trip } from '../../shared/paneles/board-data';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { BoardEditorComponent } from './board-editor.component';
import { ensureExample } from '../../shared/paneles/board-publication';

const PANEL_MESSAGES = {
  loadFailed: 'No se pudieron cargar los viajes. Intenta actualizar de nuevo.',
  forbidden: 'Tu cuenta no tiene permiso para consultar los viajes.',
  invalidResponse: 'La respuesta de viajes no tiene el formato esperado.',
  expiredSession: '/servicios?acceso=login',
} as const;

const tripStates: Trip['estado'][] = ['en_ruta', 'programado', 'finalizado', 'retrasado'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTripList(value: unknown): value is Trip[] {
  return Array.isArray(value) && value.every((item) =>
    isRecord(item)
    && typeof item['codigo'] === 'string'
    && tripStates.some((state) => state === item['estado']),
  );
}

@Component({
  selector: 'app-constructor-paneles',
  templateUrl: './constructor-paneles.page.html',
  styleUrl: './constructor-paneles.page.scss',
  imports: [BoardDateFilterComponent, BoardEditorComponent, BoardWidgetComponent, WebSkeletonComponent],
})
export class ConstructorPanelesPage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly reloadRequest = signal(0);

  readonly account = computed(() => {
    const account = this.sessions.session();
    return account?.usuario.rol === 'admin' ? account : null;
  });
  readonly trips = signal<Trip[]>([]);
  readonly dateRange = signal<BoardDateRange>({ from: '', to: '' });
  readonly invalidDateRange = computed(() => invalidBoardRange(this.dateRange()));
  readonly loading = signal(true);
  readonly error = signal('');

  constructor() {
    effect((onCleanup) => {
      this.reloadRequest();
      const account = this.account();
      this.trips.set([]);
      this.error.set('');
      if (!account) {
        this.loading.set(false);
        return;
      }

      const controller = new AbortController();
      ensureExample(account.usuario.id ? 'id:' + account.usuario.id : account.usuario.correo);
      this.loading.set(true);
      void this.loadTrips(account.accessToken, controller.signal).finally(() => {
        if (!controller.signal.aborted) this.loading.set(false);
      });
      onCleanup(() => controller.abort());
    });
  }

  reload(): void {
    this.reloadRequest.update((request) => request + 1);
  }

  private async loadTrips(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('viajes', { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        if (this.sessions.expire(token)) void this.router.navigateByUrl(PANEL_MESSAGES.expiredSession);
        return;
      }
      if (response.status === 403) {
        this.error.set(PANEL_MESSAGES.forbidden);
        return;
      }
      if (!response.ok) {
        this.error.set(PANEL_MESSAGES.loadFailed);
        return;
      }
      const payload: unknown = await response.json();
      if (signal.aborted) return;
      const trips = isRecord(payload) ? payload['data'] : undefined;
      if (!isTripList(trips)) {
        this.error.set(PANEL_MESSAGES.invalidResponse);
        return;
      }
      this.trips.set(trips);
    } catch {
      if (!signal.aborted) this.error.set(PANEL_MESSAGES.loadFailed);
    }
  }
}
