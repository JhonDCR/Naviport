import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { LngLatBounds, Map as MapaGl, Marker, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import { type Coordenada, largoKm, posicionEn, recorridoDesdePosicion, tramos } from '../../../shared/geo/rutas-maritimas';

/** Chevron blanco para teñir con `icon-color` (imagen SDF): marca el sentido del tramo pendiente. */
function flechaSentido(): ImageData | null {
  const lienzo = document.createElement('canvas');
  lienzo.width = 40;
  lienzo.height = 40;
  const ctx = lienzo.getContext('2d');
  if (!ctx) return null;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(14, 10);
  ctx.lineTo(26, 20);
  ctx.lineTo(14, 30);
  ctx.stroke();
  return ctx.getImageData(0, 0, 40, 40);
}

/** Base gris neutra en modo oscuro (sin tinte azul) y callejero desaturado en claro. */
function fondoDelMapa(oscuro: boolean): StyleSpecification['sources'][string] {
  return oscuro
    ? { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: '© Esri' }
    : { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap' };
}

/**
 * Mapa de la ruta del embarque en la cabecera del detalle: tramo navegado, tramo pendiente con flechas de sentido y
 * buque orientado por su rumbo. Una etiqueta indica si la posición fue reportada o se estima por el avance del viaje.
 * En pantallas táctiles usa gestos cooperativos (dos dedos para mover el mapa) para no robar el desplazamiento de la página.
 * Si el dispositivo no puede dibujarlo (sin WebGL), emite `unavailable` y el detalle vuelve a la ilustración.
 */
@Component({
  selector: 'app-ruta-mapa',
  template: `
    <div #mapa class="ruta-mapa" role="img" [attr.aria-label]="'Ruta del buque ' + vessel() + ' de ' + origin() + ' a ' + destination()"></div>
    <span class="ruta-fuente" [class.estimada]="!position()">{{ position() ? 'Última posición reportada' : 'Posición estimada por el avance' }}</span>
  `,
  styles: `
    :host { position: absolute; inset: 0; display: block; }
    .ruta-mapa { position: absolute; inset: 0; background: #dfe9f1; }
    :host-context(.navi-dark) .ruta-mapa { background: #1b1b1b; }
    .ruta-fuente {
      position: absolute; left: 12px; bottom: 40px; z-index: 1; padding: 3px 10px; border-radius: 12px;
      background: rgb(255 255 255 / 92%); color: #418e4a; font: 600 11px/1.4 Poppins, sans-serif; box-shadow: 0 1px 4px rgb(17 24 39 / 18%);
      pointer-events: none;
    }
    .ruta-fuente.estimada { color: #6b7280; }
    :host-context(.navi-dark) .ruta-fuente { background: rgb(23 23 23 / 92%); color: #7bc488; box-shadow: 0 0 0 1px rgb(255 255 255 / 10%); }
    :host-context(.navi-dark) .ruta-fuente.estimada { color: #a3a3a3; }
    :host ::ng-deep .ruta-buque { width: 18px; height: 34px; filter: drop-shadow(0 1px 2px rgb(17 24 39 / 45%)); }
    :host ::ng-deep .ruta-buque svg { display: block; width: 100%; height: 100%; }
    :host ::ng-deep .ruta-puerto { width: 10px; height: 10px; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 1px 3px rgb(17 24 39 / 35%); }
    :host ::ng-deep .maplibregl-ctrl-attrib { font-size: 9px; }
    /* La hoja del detalle se monta ~28 px sobre el mapa: la atribución sube para no quedar cortada. */
    :host ::ng-deep .maplibregl-ctrl-bottom-right { bottom: 30px; }
    :host-context(.navi-dark) ::ng-deep .maplibregl-ctrl-attrib { background: rgb(23 23 23 / 85%); color: #a3a3a3; }
    :host-context(.navi-dark) ::ng-deep .maplibregl-ctrl-attrib-button { filter: invert(1); }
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
    const dark = document.documentElement.classList.contains('navi-dark');
    const pending = dark ? '#d4d4d4' : '#334155';
    try {
      setWorkerUrl(new URL('assets/maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
      this.map = new MapaGl({
        container: this.element().nativeElement,
        style: {
          version: 8,
          sources: {
            base: fondoDelMapa(dark),
            navegado: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: recorrido } } },
            pendiente: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: proyectado } } },
          },
          layers: [
            { id: 'fondo', type: 'background', paint: { 'background-color': dark ? '#1b1b1b' : '#dfe9f1' } },
            { id: 'base', type: 'raster', source: 'base', paint: dark ? {} : { 'raster-saturation': -0.7, 'raster-brightness-min': 0.06 } },
            // Pendiente: trazo discontinuo con flechas; recorrido: azul sólido con borde, para que se distingan sobre el mapa gris.
            { id: 'pendiente', type: 'line', source: 'pendiente', layout: { 'line-cap': 'round' }, paint: { 'line-color': pending, 'line-width': 3, 'line-dasharray': [1.5, 2] } },
            {
              id: 'pendiente-flechas', type: 'symbol', source: 'pendiente',
              layout: { 'symbol-placement': 'line', 'symbol-spacing': 90, 'icon-image': 'flecha', 'icon-size': 0.6, 'icon-allow-overlap': true, 'icon-rotation-alignment': 'map' },
              paint: { 'icon-color': pending },
            },
            { id: 'navegado-borde', type: 'line', source: 'navegado', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#0a0a0a' : '#ffffff', 'line-width': 7, 'line-opacity': 0.9 } },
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
    const arrow = flechaSentido();
    if (arrow) this.map.addImage('flecha', arrow, { pixelRatio: 2, sdf: true });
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
