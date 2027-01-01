import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { csvTabla } from '../documentos/csv';
import { generadoEl, tablaExcel } from '../documentos/tabla-excel';
import { downloadFile } from '../ui/download-file';
import { ConteoDirective } from '../ui/conteo.directive';
import { fileDay, formatNumber, formatTonnes } from '../ui/format';

interface FleetSummaryData {
  flotaTotal: number;
  enTransito: number;
  enPuerto: number;
  enRetraso: number;
  enMantenimiento: number;
  inactivos: number;
  capacidadNetaToneladas: number;
}

/** Situación de la flota en una franja de indicadores. */
@Component({
  selector: 'app-fleet-summary',
  imports: [ConteoDirective],
  template: `
    @if (error()) { <p class="g-alert" role="alert">{{ error() }}</p> }
    @if (summary() || !error()) {
      @let fleet = summary();
      <dl class="g-panel g-figures" aria-label="Resumen de flota" [attr.aria-busy]="!fleet">
        <div><dt>Buques</dt><dd><strong [appConteo]="fleet?.flotaTotal" [formato]="number"></strong><span>{{ fleet ? tonnes(fleet.capacidadNetaToneladas) + ' de capacidad' : 'Consultando…' }}</span></dd></div>
        <div><dt>En ruta</dt><dd><strong [appConteo]="fleet?.enTransito" [formato]="number"></strong></dd></div>
        <div><dt>En puerto</dt><dd><strong [appConteo]="fleet?.enPuerto" [formato]="number"></strong></dd></div>
        <div><dt>Con retraso</dt><dd><strong [appConteo]="fleet?.enRetraso" [formato]="number"></strong></dd></div>
        <div><dt>En mantenimiento</dt><dd><strong [appConteo]="fleet?.enMantenimiento" [formato]="number"></strong>@if (fleet?.inactivos) { <span>{{ number(fleet?.inactivos) }} fuera de servicio</span> }</dd></div>
      </dl>
    }
  `,
  styles: ':host { display: block; --figures: 5; }',
})
export class FleetSummaryComponent {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  /** Al cambiar, se vuelve a consultar. */
  readonly refreshKey = input(0);
  readonly number = (value?: number): string => value === undefined ? '—' : formatNumber(value);
  readonly tonnes = formatTonnes;
  readonly summary = signal<FleetSummaryData | null>(null);
  readonly exporting = signal(false);
  readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(() => {
      this.refreshKey();
      void this.load();
    });
  }

  /** Flota en Excel con encabezado; el servicio la entrega como CSV. */
  async exportExcel(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.error.set('');
    try {
      const data = await this.api.call('buques/exportar-csv', { signal: this.lifetime.signal });
      if (!isRecord(data) || typeof data['csvContent'] !== 'string') throw new Error('CSV no válido');
      const { headers, rows } = csvTabla(data['csvContent']);
      const fleet = this.summary();
      downloadFile(await tablaExcel({
        name: 'Flota',
        title: 'Flota de buques',
        context: [
          ['Generado', generadoEl()],
          ['Buques', fleet ? `${formatNumber(fleet.flotaTotal)} · ${formatTonnes(fleet.capacidadNetaToneladas)} de capacidad` : formatNumber(rows.length)],
        ],
        headers,
        rows,
        filename: `naviport-flota-${fileDay()}.xlsx`,
      }));
    } catch {
      if (!this.lifetime.signal.aborted) this.error.set('No pudimos exportar la flota.');
    } finally {
      this.exporting.set(false);
    }
  }

  private async load(): Promise<void> {
    const { signal } = this.lifetime;
    try {
      const data = await this.api.call('buques/resumen-flota', { signal });
      if (!isRecord(data) || typeof data['flotaTotal'] !== 'number') throw new Error('Resumen no válido');
      this.summary.set(data as unknown as FleetSummaryData);
      this.error.set('');
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar el resumen de flota.');
    }
  }
}
