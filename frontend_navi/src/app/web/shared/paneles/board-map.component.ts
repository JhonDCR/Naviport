import { afterRenderEffect, Component, computed, effect, ElementRef, inject, input, linkedSignal, NgZone, output, signal, untracked, viewChild, ViewEncapsulation } from '@angular/core';
import type { CircleMarker, LatLngBounds, Map as LeafletMap, TileLayer } from 'leaflet';
import { tripRow, type Trip } from './board-data';
import { mapStyleLabels, type MapStyle } from './board-layout';

type Leaflet = typeof import('leaflet');
const osm = { url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap', maxZoom: 18 };
/** Capas públicas sin clave. «Gris» es OpenStreetMap con filtro (ver la hoja de estilos). */
const tileSources: Record<MapStyle, { url: string; attribution: string; maxZoom: number }> = {
  gray: osm,
  standard: osm,
  dark: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', attribution: '© Esri', maxZoom: 16 },
  topo: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap · © OpenTopoMap', maxZoom: 17 },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri, Maxar, Earthstar Geographics', maxZoom: 18,
  },
};

@Component({
  selector: 'app-board-map',
  template: `
    <div class="map-frame">
      <div #map class="board-map" role="img" aria-label="Mapa de las últimas posiciones registradas de los buques"></div>
      @if (!located().length) { <p class="map-empty" role="status">Ningún buque con posición para este filtro.</p> }
      <select #layerInput class="map-layer" aria-label="Tipo de mapa" title="Tipo de mapa" (change)="selectLayer(layerInput.value)">
        @for (item of layers; track item.key) { <option [value]="item.key" [selected]="item.key === layer()">{{ item.label }}</option> }
      </select>
    </div>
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
      <li><span class="map-dot state-retrasado"></span>Con retraso</li>
    </ul>
    <small>Última posición registrada</small>
  `,
  styleUrl: './board-map.component.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '[attr.data-layer]': 'layer()' },
})
export class BoardMapComponent {
  readonly trips = input.required<readonly Trip[]>();
  /** Capa inicial guardada en el widget; quien lo ve puede cambiarla sin tocar el tablero. */
  readonly mapStyle = input<MapStyle>('gray');
  readonly layer = linkedSignal(() => this.mapStyle());
  readonly layers = (Object.keys(mapStyleLabels) as MapStyle[]).map(key => ({ key, label: mapStyleLabels[key] }));
  /** Viaje elegido: su punto se resalta y los demás se atenúan. */
  readonly active = input<string | null>(null);
  readonly selectTrip = output<string>();
  private readonly element = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly zone = inject(NgZone);
  private readonly retryRequest = signal(0);
  readonly error = signal('');
  /** Viajes con una posición válida: lo único que cambia en el mapa al filtrar. */
  readonly located = computed(() => this.trips().flatMap(trip => {
    const [lng, lat] = trip.ultimaPosicion?.coordinates ?? [NaN, NaN];
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      ? [{ trip, position: [lat, lng] as [number, number] }] : [];
  }));
  private readonly map = signal<LeafletMap | null>(null);
  private leaflet?: Leaflet;
  private tiles?: TileLayer;
  private readonly markers = new Map<string, CircleMarker>();
  private bounds?: LatLngBounds;

  constructor() {
    afterRenderEffect(onCleanup => {
      this.retryRequest();
      const element = this.element().nativeElement;
      let active = true;
      let resize: ResizeObserver | undefined;
      let pendingFit = 0;
      onCleanup(() => {
        active = false;
        clearTimeout(pendingFit);
        resize?.disconnect();
        this.markers.clear();
        untracked(this.map)?.remove();
        this.map.set(null);
      });
      void import('leaflet').then(modulo => {
        if (!active) return;
        // Leaflet es CommonJS: según el empaquetado, sus funciones llegan sueltas o dentro de `default`.
        const L = 'map' in modulo ? modulo : (modulo as { default: Leaflet }).default;
        this.leaflet = L;
        resize = new ResizeObserver(() => this.zone.runOutsideAngular(() => {
          if (!element.clientWidth || !element.clientHeight) return;
          if (this.map()) {
            clearTimeout(pendingFit);
            pendingFit = window.setTimeout(() => this.fit(), 90);
            return;
          }
          try {
            this.map.set(L.map(element, { scrollWheelZoom: false }).setView([0, -30], 2));
          } catch {
            resize?.disconnect();
            this.zone.run(() => this.error.set('No pudimos mostrar el mapa. Inténtalo de nuevo.'));
          }
        }));
        resize.observe(element);
      }).catch(() => {
        if (active) this.zone.run(() => this.error.set('No pudimos cargar el mapa. Inténtalo de nuevo.'));
      });
    });
    // Cambia solo la capa de fondo: los marcadores, la leyenda y el encuadre se conservan.
    effect(() => {
      const [map, layer] = [this.map(), this.layer()];
      if (!map || !this.leaflet) return;
      this.tiles?.remove();
      this.tiles = this.tileLayer(this.leaflet, layer).addTo(map);
    });
    // Al filtrar entran y salen puntos; el mapa sigue siendo el mismo.
    effect(() => {
      const [map, located] = [this.map(), this.located()];
      if (map) this.zone.runOutsideAngular(() => this.placeMarkers(map, located));
    });
    effect(() => {
      this.map();
      this.located();
      this.paintMarkers(this.active());
    });
  }

  private placeMarkers(map: LeafletMap, located: readonly { trip: Trip; position: [number, number] }[]): void {
    const L = this.leaflet;
    if (!L) return;
    for (const marker of this.markers.values()) marker.remove();
    this.markers.clear();
    const style = getComputedStyle(this.element().nativeElement);
    const colors: Record<Trip['estado'], string> = {
      en_ruta: style.getPropertyValue('--board-series-1').trim(),
      programado: style.getPropertyValue('--board-status-warning').trim(),
      finalizado: style.getPropertyValue('--board-status-success').trim(),
      retrasado: style.getPropertyValue('--board-status-danger').trim(),
    };
    for (const { trip, position } of located) {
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
      this.markers.set(trip.codigo, marker);
    }
    const first = !this.bounds;
    if (!located.length) return;
    this.bounds = L.latLngBounds(located.map(item => item.position));
    // Solo se reencuadra si algún punto quedaría fuera: al filtrar, la vista no se mueve.
    if (first || !map.getBounds().contains(this.bounds)) this.fit();
  }

  private fit(): void {
    const map = this.map();
    map?.invalidateSize({ pan: false });
    if (this.bounds) map?.fitBounds(this.bounds, { padding: [25, 25], maxZoom: 6, animate: false });
  }

  /** El punto elegido crece con su borde; el cambio lo suaviza la transición de la hoja de estilos. */
  private paintMarkers(active: string | null): void {
    for (const [code, marker] of this.markers) {
      const opacity = active === null || active === code ? 1 : .3;
      marker.setStyle({ opacity, fillOpacity: opacity, weight: active === code ? 8 : 1 });
      if (active === code) marker.bringToFront();
    }
  }

  selectLayer(value: string): void {
    const layer = this.layers.find(item => item.key === value)?.key;
    if (layer) this.layer.set(layer);
  }

  private tileLayer(L: Leaflet, layer: MapStyle): TileLayer {
    const { url, ...options } = tileSources[layer];
    return L.tileLayer(url, options);
  }

  retry(): void {
    this.error.set('');
    this.retryRequest.update(request => request + 1);
  }

  private formatArrival(value?: string): string {
    const timestamp = Date.parse(value ?? '');
    return Number.isFinite(timestamp)
      ? new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' }).format(timestamp)
      : 'Sin fecha';
  }
}
