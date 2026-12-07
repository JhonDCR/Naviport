import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';

type State = 'nueva' | 'en_atencion' | 'resuelta';
interface Alert { _id: string; reference: string; state: State; updated: string; history: { state: State; at: string; by: string }[] }
interface RedisActiveAlert { id: string; tipo: string; referencia: string }

@Component({
  selector: 'app-gerente-alertas',
  imports: [DatePipe, WebSkeletonComponent],
  template: `
    <header class="g-page-head"><h1>Alertas operativas</h1></header>
    <div class="tools">
      <label>Estado
        <select #selection (change)="filter.set(selection.value)">
          <option value="">Todos</option>
          @for (state of states; track state) { <option [value]="state">{{ labels[state] }}</option> }
        </select>
      </label>
      <button type="button" (click)="reload()">Actualizar</button>
    </div>
    @if (notice()) { <p class="alert-notice" role="status">{{ notice() }}</p> }
    @if (error()) { <p class="alert-error" role="alert">{{ error() }}</p> }
    @if (loading()) {
      <app-web-skeleton label="Consultando alertas…" />
    } @else if (!alerts().length && !redisAlerts().length && error()) {
      <button type="button" (click)="reload()">Reintentar</button>
    } @else {
      <section class="redis-section g-panel" aria-labelledby="redis-alerts-title">
        <header class="redis-head">
          <div>
            <h2 id="redis-alerts-title">Alertas activas en tiempo real (Redis)</h2>
            <p class="g-muted">{{ redisAlerts().length }} {{ redisAlerts().length === 1 ? 'alerta crítica activa' : 'alertas críticas activas' }}</p>
          </div>
        </header>
        @if (redisAlerts().length) {
          <ul class="alerts">
            @for (item of redisAlerts(); track item.id) {
              <li class="redis-item">
                <div>
                  <strong>{{ formatRedisAlert(item) }}</strong>
                  <small>{{ item.id }}</small>
                </div>
                <button type="button" [disabled]="!!pending()" (click)="dismissRedisAlert(item)">
                  {{ pending() === item.id ? 'Descartando…' : 'Descartar alerta' }}
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="g-muted">No hay alertas críticas activas en Redis.</p>
        }
      </section>

      <h2 class="section-heading">Historial de seguimiento web</h2>
      <ul class="alerts">
        @for (alert of filtered(); track alert._id) {
          <li class="g-panel">
            <header class="alert-row">
              <div><strong>{{ alert.reference.replaceAll('_', ' ').replace(':', ' · ') }}</strong>
              <small>{{ alert.updated | date:'dd/MM/yyyy HH:mm':'-0500' }}</small></div>
              <span class="badge" [attr.data-state]="alert.state">{{ labels[alert.state] }}</span>
              @if (alert.state !== 'resuelta') {
                <button type="button" [disabled]="!!pending()" (click)="transition(alert)">
                  {{ alert.state === 'nueva' ? 'Atender' : 'Resolver' }}
                </button>
              }
            </header>
            <details>
              <summary>Historial</summary>
              <ol>
                @for (entry of alert.history; track $index) {
                  <li>{{ labels[entry.state] }} · {{ entry.by }} · {{ entry.at | date:'dd/MM/yyyy HH:mm':'-0500' }}</li>
                }
              </ol>
            </details>
          </li>
        } @empty { <li class="g-panel">No hay alertas para este filtro.</li> }
      </ul>
    }
  `,
  styles: `
    .tools,.alert-row,.redis-item { display:flex; flex-wrap:wrap; align-items:center; gap:12px; }
    .alert-row div,.redis-item div { flex:1; min-width: 160px; }
    .alert-row small,.redis-item small { display:block; color:var(--g-muted); }
    .alerts { list-style:none; padding:0; margin:0; display:grid; gap:10px; }
    .g-panel { padding:16px; }
    .redis-section { margin:14px 0 18px; display:grid; gap:12px; }
    .redis-head h2,.section-heading { margin:0; font-size:1.05rem; }
    .redis-head p { margin:4px 0 0; }
    .section-heading { margin:0 0 10px; }
    .redis-item { padding:12px; border:1px solid var(--g-line); border-inline-start:3px solid var(--web-status-danger); border-radius:var(--web-control-radius); background:var(--g-bg); }
    .alert-notice { color:var(--web-status-success); font-size:var(--web-small); }
    .alert-error { color:var(--web-status-danger); font-size:var(--web-small); }
    button,select { min-height:40px; padding:6px 12px; border:1px solid var(--g-line); border-radius:8px; background:var(--g-white); color:var(--g-ink); font:inherit; }
    button,summary { cursor:pointer; }
    .badge { padding:3px 9px; border-radius:7px; background:var(--g-bg); font-size:.825rem; }
    .badge[data-state=nueva] { color:var(--web-warning-ink); }
    .badge[data-state=en_atencion] { color:var(--web-link); }
    details { margin-top:12px; color:var(--g-muted); font-size:.875rem; }
  `,
})
export class GerenteAlertasPage {
  private readonly session = inject(WebSessionService);
  private readonly destroy = inject(DestroyRef);
  private readonly mutation = new AbortController();
  private readonly refresh = signal(0);
  readonly alerts = signal<Alert[]>([]);
  readonly redisAlerts = signal<RedisActiveAlert[]>([]);
  readonly loading = signal(true);
  readonly filter = signal('');
  readonly pending = signal('');
  readonly error = signal('');
  readonly notice = signal('');
  readonly states: State[] = ['nueva', 'en_atencion', 'resuelta'];
  readonly labels: Record<State, string> = { nueva: 'Nueva', en_atencion: 'En atención', resuelta: 'Resuelta' };
  readonly filtered = computed(() => this.alerts().filter(alert => !this.filter() || alert.state === this.filter()));

  constructor() {
    this.destroy.onDestroy(() => this.mutation.abort());
    effect(onCleanup => {
      this.refresh();
      const account = this.session.session();
      if (account?.usuario.rol !== 'gerente') {
        this.alerts.set([]);
        this.redisAlerts.set([]);
        this.loading.set(false);
        return;
      }
      const request = new AbortController();
      this.loading.set(true);
      this.error.set('');
      void this.load(account.accessToken, request.signal);
      onCleanup(() => request.abort());
    });
  }

  reload(): void { this.refresh.update(value => value + 1); }

  formatRedisAlert(item: RedisActiveAlert): string {
    return `${item.tipo.replaceAll('_', ' ')} · ${item.referencia}`;
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const [webRes, redisRes] = await Promise.all([
        webRequest('alertas-web', { token, signal }),
        webRequest('kpis/alertas-activas', { token, signal }),
      ]);
      if (signal.aborted) return;
      if (!webRes.ok && !redisRes.ok) throw new Error();

      if (webRes.ok) {
        const data = await readWebData(webRes);
        if (Array.isArray(data)) this.alerts.set(data as Alert[]);
      }
      if (redisRes.ok) {
        const raw = await readWebData(redisRes);
        if (Array.isArray(raw)) {
          const parsed = raw.filter(isRecord).flatMap((entry) => {
            const id = typeof entry['id'] === 'string' ? entry['id'] : '';
            if (!id) return [];
            return [{
              id,
              tipo: typeof entry['tipo'] === 'string' ? entry['tipo'] : 'alerta',
              referencia: typeof entry['referencia'] === 'string' ? entry['referencia'] : id,
            }];
          });
          this.redisAlerts.set(parsed);
        }
      }
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar las alertas.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  async dismissRedisAlert(item: RedisActiveAlert): Promise<void> {
    const account = this.session.session();
    if (account?.usuario.rol !== 'gerente' || this.pending()) return;
    this.pending.set(item.id);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest('kpis/alertas-activas/' + encodeURIComponent(item.id), {
        token: account.accessToken,
        signal: this.mutation.signal,
        method: 'DELETE',
      });
      if (!response.ok) throw new Error();
      if (this.session.session()?.accessToken === account.accessToken) {
        this.redisAlerts.update((list) => list.filter((entry) => entry.id !== item.id));
        this.notice.set('Alerta crítica eliminada de Redis.');
      }
    } catch {
      if (!this.mutation.signal.aborted) this.error.set('No pudimos descartar la alerta activa.');
    } finally {
      this.pending.set('');
    }
  }

  async transition(alert: Alert): Promise<void> {
    const account = this.session.session();
    if (account?.usuario.rol !== 'gerente' || this.pending() || alert.state === 'resuelta') return;
    this.pending.set(alert._id);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest('alertas-web/' + encodeURIComponent(alert._id) + '/estado', {
        token: account.accessToken, signal: this.mutation.signal, method: 'PATCH',
        body: { estado: alert.state === 'nueva' ? 'en_atencion' : 'resuelta' },
      });
      if (response.status === 409) {
        this.notice.set('La alerta cambió en otra sesión. Se actualizó el listado.');
        this.reload();
        return;
      }
      if (!response.ok) throw new Error();
      const updated = await readWebData(response) as Alert;
      if (this.session.session()?.accessToken === account.accessToken) {
        this.alerts.update(alerts => alerts.map(item => item._id === updated._id ? updated : item));
        this.notice.set('Estado actualizado.');
      }
    } catch {
      if (!this.mutation.signal.aborted) this.error.set('No pudimos cambiar el estado de la alerta.');
    } finally {
      this.pending.set('');
    }
  }
}
