import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { LngLatBounds, Map as MapaGl, Marker, setWorkerUrl } from 'maplibre-gl';
import { type Coordenada, largoKm, posicionEn, recorridoDesdePosicion, tramos } from '../../../shared/geo/rutas-maritimas';

/**
 * Mapa de la ruta del embarque en la cabecera del detalle: tramo navegado, tramo pendiente y buque orientado por su rumbo.
 * En pantallas táctiles usa gestos cooperativos (dos dedos para mover el mapa) para no robar el desplazamiento de la página.
 * Si el dispositivo no puede dibujarlo (sin WebGL), emite `unavailable` y el detalle vuelve a la ilustración.
 */
@Component({
  selector: 'app-ruta-mapa',
  template: `<div #mapa class="ruta-mapa" role="img" [attr.aria-label]="'Ruta del buque ' + vessel() + ' de ' + origin() + ' a ' + destination()"></div>`,
  styles: `
    :host { position: absolute; inset: 0; display: block; }
    .ruta-mapa { position: absolute; inset: 0; background: #dfe9f1; }
    :host ::ng-deep .ruta-buque { width: 18px; height: 34px; filter: drop-shadow(0 1px 2px rgb(17 24 39 / 45%)); }
    :host ::ng-deep .ruta-buque svg { display: block; width: 100%; height: 100%; }
    :host ::ng-deep .ruta-puerto { width: 10px; height: 10px; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 1px 3px rgb(17 24 39 / 35%); }
    :host ::ng-deep .maplibregl-ctrl-attrib { font-size: 9px; }
  `,
})
export class RutaMapaComponent {
  readonly route = input.required<readonly Coordenada[]>();
  readonly progress = input(0);
  readonly position = input<[number, number] | null>(null);
  readonly vessel = input('');
  readonly origin = input('');
  readonly destination = input('');
  readonly unavailable = output<void>();
  private readonly element = viewChild.required<ElementRef<HTMLElement>>('mapa');
  private map?: MapaGl;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.map?.remove();
      this.map = undefined;
    });
    afterNextRender(() => this.draw());
  }

  private draw(): void {
    const route = [...this.route()];
    const total = largoKm(route);
    // La última posición reportada manda; si no hay, se ubica según el avance del viaje.
    const reported = this.position();
    const travelled = reported ? recorridoDesdePosicion(route, reported) : total * this.progress();
    const { recorrido, proyectado } = tramos(route, travelled);
    const ship = posicionEn(route, travelled);
    try {
      setWorkerUrl(new URL('assets/maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
      this.map = new MapaGl({
        container: this.element().nativeElement,
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
              attribution: '© OpenStreetMap',
            },
            navegado: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: recorrido } } },
            pendiente: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: proyectado } } },
          },
          layers: [
            { id: 'fondo', type: 'background', paint: { 'background-color': '#dfe9f1' } },
            { id: 'base', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.7, 'raster-brightness-min': 0.06 } },
            // Pendiente: trazo oscuro discontinuo; recorrido: azul sólido con borde blanco, para que se distingan sobre el mapa gris.
            { id: 'pendiente', type: 'line', source: 'pendiente', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#334155', 'line-width': 3, 'line-dasharray': [1.5, 2] } },
            { id: 'navegado-borde', type: 'line', source: 'navegado', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 } },
            { id: 'navegado', type: 'line', source: 'navegado', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#005cff', 'line-width': 3.5 } },
          ],
        },
        bounds: route.reduce((bounds, point) => bounds.extend(point), new LngLatBounds(route[0], route[0])),
        fitBoundsOptions: { padding: { top: 76, bottom: 44, left: 28, right: 28 } },
        attributionControl: { compact: true },
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
    } catch {
      this.unavailable.emit();
      return;
    }
    const port = (color: string) => Object.assign(document.createElement('span'), { className: 'ruta-puerto', style: `background:${color}` });
    new Marker({ element: port('#005cff') }).setLngLat(route[0]).addTo(this.map);
    new Marker({ element: port('#6b7280') }).setLngLat(route[route.length - 1]).addTo(this.map);
    const boat = document.createElement('span');
    boat.className = 'ruta-buque';
    boat.innerHTML = '<svg viewBox="0 0 24 48" aria-hidden="true"><path d="M12 1.5c4.6 4.4 7 10 7 16.5v24.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V18C5 11.5 7.4 5.9 12 1.5Z" fill="#005cff" stroke="#fff" stroke-width="1.6"/>'
      + '<rect x="7.6" y="15" width="8.8" height="5.4" rx=".8" fill="#ffb703"/><rect x="7.6" y="21.6" width="8.8" height="5.4" rx=".8" fill="#ffb703"/><rect x="7.2" y="36.2" width="9.6" height="4.6" rx="1" fill="#fff"/></svg>';
    new Marker({ element: boat, rotationAlignment: 'map' }).setLngLat(ship.coord).setRotation(ship.rumbo).addTo(this.map);
  }
}
