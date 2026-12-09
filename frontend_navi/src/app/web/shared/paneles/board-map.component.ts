import { afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, NgZone, output, signal, viewChild, ViewEncapsulation } from '@angular/core';
import type { Map as LeafletMap } from 'leaflet';
import { tripRow, type Trip } from './board-data';

@Component({
  selector: 'app-board-map',
  template: `
    <div #map class="board-map" role="img" aria-label="Mapa de las últimas posiciones registradas de los buques"></div>
    @if (error()) {
      <p class="map-error" role="alert">
        {{ error() }}
        <button class="g-button g-button-secondary" type="button" (click)="retry()">Reintentar</button>
      </p>
    }
    <ul class="map-legend" aria-label="Estados de los buques">
      <li><span class="map-dot state-en_ruta"></span>En ruta</li>
      <li><span class="map-dot state-programado"></span>Programado</li>
      <li><span class="map-dot state-finalizado"></span>Finalizado</li>
      <li><span class="map-dot state-retrasado"></span>Retrasado</li>
    </ul>
    <small>Última posición registrada · © OpenStreetMap</small>
  `,
  styleUrl: './board-map.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class BoardMapComponent {
  readonly trips = input.required<readonly Trip[]>();
  readonly selectTrip = output<string>();
  private readonly element = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly destroy = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  private readonly retryRequest = signal(0);
  readonly error = signal('');
  private map?: LeafletMap;
  private resizeObserver?: ResizeObserver;
  private generation = 0;

  constructor() {
    this.destroy.onDestroy(() => {
      this.generation++;
      this.resizeObserver?.disconnect();
      this.map?.remove();
      this.map = undefined;
    });
    afterRenderEffect(() => {
      this.retryRequest();
      const trips = this.trips();
      const generation = ++this.generation;
      this.resizeObserver?.disconnect();
      this.map?.remove();
      this.map = undefined;
      this.error.set('');
      void import('leaflet').then(L => {
        if (generation !== this.generation) return;
        const element = this.element().nativeElement;
        const bounds = L.latLngBounds([]);
        const fit = (map: LeafletMap) => {
          map.invalidateSize({ pan: false });
          if (bounds.isValid()) map.fitBounds(bounds, { padding: [25, 25], maxZoom: 6, animate: false });
        };
        let pendingFit = 0;
        const resize = new ResizeObserver(() => this.zone.runOutsideAngular(() => {
          if (!element.clientWidth || !element.clientHeight) return;
          if (this.map) {
            const map = this.map;
            clearTimeout(pendingFit);
            pendingFit = window.setTimeout(() => { if (this.map === map) fit(map); }, 90);
            return;
          }
          try {
            const map = L.map(element, { scrollWheelZoom: false }).setView([0, -30], 2);
            this.map = map;
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
              attribution: '© OpenStreetMap', maxZoom: 18,
            }).addTo(map);
            const style = getComputedStyle(element);
            const colors: Record<Trip['estado'], string> = {
              en_ruta: style.getPropertyValue('--board-series-1').trim(),
              programado: style.getPropertyValue('--board-status-warning').trim(),
              finalizado: style.getPropertyValue('--board-status-success').trim(),
              retrasado: style.getPropertyValue('--board-status-danger').trim(),
            };
            for (const trip of trips) {
              const coordinates = trip.ultimaPosicion?.coordinates;
              if (!coordinates || coordinates.length !== 2 || !coordinates.every(Number.isFinite)) continue;
              const [lng, lat] = coordinates;
              if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
              const position: [number, number] = [lat, lng];
              const row = tripRow(trip);
              const tooltip = document.createElement('div');
              for (const text of [
                `${trip.codigo} · ${trip.buqueId?.nombre ?? 'Buque'}`,
                row.route,
                row.state,
                `Llegada estimada: ${this.formatArrival(trip.fechas?.llegadaEstimada)}`,
              ]) {
                const line = document.createElement('div');
                line.textContent = text;
                tooltip.append(line);
              }
              const marker = L.circleMarker(position, {
                radius: 5, color: colors[trip.estado], fillColor: colors[trip.estado], fillOpacity: 1, weight: 1,
              }).bindTooltip(tooltip, { direction: 'top', opacity: 1 }).addTo(map);
              marker.on('click', () => this.zone.run(() => this.selectTrip.emit(trip.codigo)));
              bounds.extend(position);
            }
            fit(map);
          } catch {
            resize.disconnect();
            this.map?.remove();
            this.map = undefined;
            this.zone.run(() => this.error.set('No se pudo mostrar el mapa. Intenta de nuevo.'));
          }
        }));
        this.resizeObserver = resize;
        resize.observe(element);
      }).catch(() => {
        if (generation === this.generation) {
          this.zone.run(() => this.error.set('No se pudo cargar el mapa. Intenta de nuevo.'));
        }
      });
    });
  }

  retry(): void {
    this.retryRequest.update(request => request + 1);
  }

  private formatArrival(value?: string): string {
    const timestamp = Date.parse(value ?? '');
    return Number.isFinite(timestamp)
      ? new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' }).format(timestamp)
      : 'Sin fecha';
  }
}
