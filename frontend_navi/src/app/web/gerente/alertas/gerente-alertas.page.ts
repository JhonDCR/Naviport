import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { readWebData, webRequest } from '../../shared/api/web-api';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';

type State = 'nueva' | 'en_atencion' | 'resuelta';
interface Alert { _id: string; reference: string; state: State; updated: string; history: { state: State; at: string; by: string }[] }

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
    <p role="status">{{ notice() }}</p>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (loading()) {
      <app-web-skeleton label="Consultando alertas…" />
    } @else if (!alerts().length && error()) {
      <button type="button" (click)="reload()">Reintentar</button>
    } @else {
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
    .tools,.alert-row { display:flex; flex-wrap:wrap; align-items:center; gap:12px; }
    .alert-row div { flex:1; min-width: 160px; }
    .alert-row small { display:block; color:var(--g-muted); }
    .alerts { list-style:none; padding:0; display:grid; gap:10px; }
    .g-panel { padding:16px; }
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

  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('alertas-web', { token, signal });
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!Array.isArray(data)) throw new Error();
      if (!signal.aborted) this.alerts.set(data);
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar las alertas.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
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
