import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { ApiError, SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { type Alert, type AlertContext, emptyContext, mergeAlerts } from './alerta';

type Rows = Record<string, unknown>[];
type Load = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; active: Rows; tracked: Rows; partial: boolean };

const text = (value: unknown, field: string): string =>
  isRecord(value) && typeof value[field] === 'string' ? value[field] : '';

/** Alertas de la operación: las usan el menú (contador), Inicio, la página de Alertas y el aviso emergente. */
@Injectable({ providedIn: 'root' })
export class AlertasStore {
  private readonly api = inject(SessionApi);
  private readonly session = inject(WebSessionService).session;
  private readonly token = computed(() => this.session()?.accessToken);
  private readonly state = linkedSignal<string | undefined, Load>({ source: this.token, computation: () => ({ kind: 'loading' }) });
  private readonly context = linkedSignal<string | undefined, AlertContext>({ source: this.token, computation: () => emptyContext });
  private request?: AbortController;

  readonly loading = signal(false);
  readonly status = computed(() => this.state().kind);
  /** Una de las dos consultas falló: la lista puede estar incompleta. */
  readonly partial = computed(() => { const state = this.state(); return state.kind === 'ready' && state.partial; });
  readonly alerts = computed<readonly Alert[]>(() => {
    const state = this.state();
    return state.kind === 'ready' ? mergeAlerts(state.active, state.tracked, this.context()) : [];
  });
  readonly open = computed(() => this.alerts().filter(alert => alert.state !== 'resuelta'));

  async load(): Promise<void> {
    const token = this.token();
    if (!token) return;
    this.request?.abort();
    const request = this.request = new AbortController();
    this.loading.set(true);
    const [active, tracked] = await Promise.allSettled([
      this.api.list('kpis/alertas-activas', request.signal), this.api.list('alertas-web', request.signal),
    ]);
    if (request.signal.aborted || this.token() !== token) return;
    this.loading.set(false);
    if (active.status === 'rejected' && tracked.status === 'rejected') {
      if (this.state().kind !== 'ready') this.state.set({ kind: 'error' });
      return;
    }
    const rows = (result: PromiseSettledResult<Rows>) => result.status === 'fulfilled' ? result.value : [];
    this.state.set({ kind: 'ready', active: rows(active), tracked: rows(tracked), partial: active.status !== tracked.status });
    if (this.alerts().length && this.context() === emptyContext) await this.loadContext(token);
  }

  /** Pasa una alerta nueva a «En atención». */
  attend(alert: Alert): Promise<void> {
    return this.change(() => this.api.call(`alertas-web/${alert.trackingId}/estado`, { method: 'PATCH', body: { estado: 'en_atencion' } }));
  }

  /** Cierra solo la alerta en atención; incidentes y viaje quedan como están. */
  resolve(alert: Alert): Promise<void> {
    return this.change(() => this.api.call(`alertas-web/${alert.trackingId}/estado`, { method: 'PATCH', body: { estado: 'resuelta' } }));
  }

  /** Cierra la alerta y lo que la causó (`effects`). */
  close(alert: Alert): Promise<void> {
    return this.change(() => this.api.call('kpis/alertas-activas/' + encodeURIComponent(alert.reference), { method: 'DELETE' }));
  }

  /** Aplica un cambio y vuelve a consultar; un 409 significa que otra sesión se adelantó. */
  private async change(send: () => Promise<unknown>): Promise<void> {
    try {
      await send();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        await this.load();
        throw new ApiError('La alerta cambió en otra sesión. Ya se actualizó la lista.', 409);
      }
      throw error;
    }
    await this.load();
  }

  /** Nombres de buques y rutas para redactar las alertas. Sin ellos se muestran los códigos. */
  private async loadContext(token: string): Promise<void> {
    const [trips, vessels] = await Promise.allSettled([this.api.list('viajes'), this.api.list('buques')]);
    if (this.token() !== token) return;
    const tripRows = trips.status === 'fulfilled' ? trips.value : [];
    const vesselRows = vessels.status === 'fulfilled' ? vessels.value : [];
    this.context.set({
      trips: new Map(tripRows.map(row => [text(row, 'codigo'), {
        vessel: text(row['buqueId'], 'nombre') || 'Buque por confirmar',
        route: `${text(row['origenId'], 'ciudad') || 'Origen por confirmar'} → ${text(row['destinoId'], 'ciudad') || 'Destino por confirmar'}`,
        record: row,
      }])),
      vessels: new Map(vesselRows.map(row => [text(row, 'imo'), text(row, 'nombre')])),
    });
  }
}
