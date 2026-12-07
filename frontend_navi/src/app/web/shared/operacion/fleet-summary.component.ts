import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { downloadFile } from '../ui/download-file';

interface FleetSummaryData {
  flotaTotal: number;
  enTransito: number;
  enPuerto: number;
  enRetraso: number;
  enMantenimiento: number;
  inactivos: number;
  capacidadNetaToneladas: number;
}

@Component({
  selector: 'app-fleet-summary',
  imports: [DecimalPipe],
  template: `
    <section class="g-panel fleet-summary" aria-label="Resumen de flota">
      <div class="fleet-summary-head">
        <div>
          <h2>Resumen de flota</h2>
          <p class="g-muted">Contadores agregados y capacidad operativa registrada.</p>
        </div>
        <div class="fleet-summary-actions">
          <button type="button" class="g-button g-button-secondary" [disabled]="loading()" (click)="reload()">
            Actualizar
          </button>
          <button type="button" class="g-button" [disabled]="exporting()" (click)="exportCsv()">
            {{ exporting() ? 'Exportando…' : 'Exportar flota CSV' }}
          </button>
        </div>
      </div>

      @if (error()) { <p class="fleet-error" role="alert">{{ error() }}</p> }
      @if (notice()) { <p class="fleet-notice" role="status">{{ notice() }}</p> }

      @if (summary(); as data) {
        <dl class="fleet-metrics">
          <div><dt>Flota total</dt><dd>{{ data.flotaTotal }}</dd></div>
          <div><dt>En tránsito</dt><dd>{{ data.enTransito }}</dd></div>
          <div><dt>En puerto</dt><dd>{{ data.enPuerto }}</dd></div>
          <div><dt>Con retraso</dt><dd>{{ data.enRetraso }}</dd></div>
          <div><dt>Mantenimiento</dt><dd>{{ data.enMantenimiento }}</dd></div>
          <div><dt>Capacidad neta</dt><dd>{{ data.capacidadNetaToneladas | number }} t</dd></div>
        </dl>
      }
    </section>
  `,
  styles: `
    :host { display: block; margin-bottom: 16px; color: var(--g-ink); }
    .fleet-summary { display: grid; gap: 14px; }
    .fleet-summary-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .fleet-summary-head h2 { margin: 0; font-size: 1.05rem; }
    .fleet-summary-head p { margin: 4px 0 0; }
    .fleet-summary-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .fleet-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin: 0; }
    .fleet-metrics div { padding: 10px 12px; border: 1px solid var(--g-line); border-radius: var(--web-control-radius); background: var(--g-bg); }
    .fleet-metrics dt { color: var(--g-muted); font-size: var(--web-label); font-weight: 600; }
    .fleet-metrics dd { margin: 4px 0 0; font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; }
    .fleet-error { margin: 0; color: var(--web-status-danger); font-size: var(--web-small); }
    .fleet-notice { margin: 0; color: var(--web-status-success); font-size: var(--web-small); }
  `,
})
export class FleetSummaryComponent {
  private readonly sessions = inject(WebSessionService);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly manualRefresh = signal(0);

  readonly refreshKey = input(0);
  readonly summary = signal<FleetSummaryData | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal('');
  readonly notice = signal('');

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const account = this.sessions.session();
      this.refreshKey();
      this.manualRefresh();
      if (!account || !['admin', 'gerente'].includes(account.usuario.rol)) {
        this.summary.set(null);
        return;
      }
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.load(account.accessToken, controller.signal);
    });
  }

  reload(): void {
    this.manualRefresh.update((value) => value + 1);
  }

  async exportCsv(): Promise<void> {
    const token = this.sessions.session()?.accessToken;
    if (!token || this.exporting()) return;
    this.exporting.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest('buques/exportar-csv', { token, signal: this.lifetime.signal });
      if (!response.ok) throw new Error('No pudimos exportar el directorio de flota.');
      const data = await readWebData(response);
      if (!isRecord(data) || typeof data['csvContent'] !== 'string') {
        throw new Error('La respuesta CSV de flota no es válida.');
      }
      const filename = typeof data['filename'] === 'string' && data['filename']
        ? data['filename']
        : 'naviport-flota-buques.csv';
      const mimeType = typeof data['mimeType'] === 'string' && data['mimeType']
        ? data['mimeType']
        : 'text/csv;charset=utf-8';
      downloadFile({
        blob: new Blob(['\uFEFF', data['csvContent']], { type: mimeType }),
        filename,
      });
      this.notice.set('CSV de flota descargado.');
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.error.set(err instanceof Error ? err.message : 'No pudimos exportar el CSV de flota.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.exporting.set(false);
    }
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await webRequest('buques/resumen-flota', { token, signal });
      if (signal.aborted) return;
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (isRecord(data) && typeof data['flotaTotal'] === 'number') {
        this.summary.set(data as unknown as FleetSummaryData);
      }
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar el resumen de flota.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }
}
