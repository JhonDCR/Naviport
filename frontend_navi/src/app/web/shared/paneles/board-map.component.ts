import { afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, viewChild, ViewEncapsulation } from '@angular/core';
import type { Map as LeafletMap } from 'leaflet';
import type { Trip } from './board-data';

@Component({
  selector: 'app-board-map',
  template: '<div #map class="board-map" aria-label="Posición registrada de los buques"></div><small>Última posición registrada · © OpenStreetMap</small>',
  styleUrl: './board-map.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class BoardMapComponent {
  readonly trips = input.required<readonly Trip[]>();
  private readonly element = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly destroy = inject(DestroyRef);
  private map?: LeafletMap;
  private generation = 0;
  constructor() {
    this.destroy.onDestroy(() => { this.generation++; this.map?.remove(); });
    afterRenderEffect(() => {
      const trips = this.trips();
      const generation = ++this.generation;
      void import('leaflet').then(L => {
        if (generation !== this.generation) return;
        this.map?.remove();
        const map = L.map(this.element().nativeElement, { scrollWheelZoom: false }).setView([0, -30], 2);
        this.map = map;
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap', maxZoom: 18,
        }).addTo(map);
        const bounds = L.latLngBounds([]);
        for (const trip of trips) {
          const coordinates = trip.ultimaPosicion?.coordinates;
          if (!coordinates || coordinates.length !== 2 || !coordinates.every(Number.isFinite)) continue;
          const [lng, lat] = coordinates;
          if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
          const position: [number, number] = [lat, lng];
          const label = document.createElement('span');
          label.textContent = `${trip.codigo} · ${trip.buqueId?.nombre ?? 'Buque'}`;
          L.circleMarker(position, { radius: 7, color: '#005cff', fillOpacity: 0.8 }).bindPopup(label).addTo(map);
          bounds.extend(position);
        }
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [25, 25], maxZoom: 6 });
      });
    });
  }
}
