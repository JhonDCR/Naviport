import { inject, Injectable, signal } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import type { MapMouseEvent } from 'maplibre-gl';
import { cerrarAnillo, problemaPoligono } from './geo-dibujo';
import { vacio } from './geo-estilo';
import { GeoLienzo } from './geo-lienzo';
import { distanciaKm, poligonoGeocerca } from './geo-math';
import { entero } from './geo-textos';
import type { Coordenada } from './geo.models';

/** Formas de crear una zona: un punto (el radio se pone en el formulario), un círculo arrastrado o un contorno libre. */
export const formasZona = { punto: 'Punto', circulo: 'Círculo', contorno: 'Contorno' } as const;
export type FormaZona = keyof typeof formasZona;
export type ZonaTrazada = { centro: Coordenada; radioKm: number } | { anillo: Coordenada[] };

/** Distancia en píxeles para cerrar el contorno al pulsar sobre su primera esquina. */
const radioCierrePx = 12;
const radioMinimoKm = 1;

/** Herramienta «Nueva zona». Al terminar entrega la figura y la pantalla abre el formulario. */
@Injectable()
export class GeoTrazo {
  private readonly lienzo = inject(GeoLienzo);
  readonly forma = signal<FormaZona | null>(null);
  readonly vertices = signal<readonly Coordenada[]>([]);
  readonly radioKm = signal(0);
  readonly error = signal('');
  alTerminar: (zona: ZonaTrazada) => void = () => undefined;

  elegir(forma: FormaZona): void {
    this.cancelar();
    this.forma.set(forma);
    // El doble clic cierra el contorno: mientras se dibuja uno, no acerca el mapa.
    if (forma === 'contorno') this.lienzo.mapa?.doubleClickZoom.disable();
    else this.lienzo.mapa?.doubleClickZoom.enable();
  }

  salir(): void {
    this.cancelar();
    this.forma.set(null);
    this.lienzo.mapa?.doubleClickZoom.enable();
  }

  cancelar(): void {
    this.vertices.set([]);
    this.radioKm.set(0);
    this.error.set('');
    this.lienzo.mapa?.dragPan.enable();
    this.lienzo.dibujar('dibujo', vacio);
  }

  /** Círculo: se pulsa en el centro, se arrastra para darle tamaño y al soltar queda listo. */
  pulsar(evento: MapMouseEvent): void {
    if (this.forma() !== 'circulo' || evento.originalEvent.button !== 0) return;
    this.vertices.set([[evento.lngLat.lng, evento.lngLat.lat]]);
    this.lienzo.mapa?.dragPan.disable();
  }

  soltar(): void {
    const [centro] = this.vertices();
    if (this.forma() !== 'circulo' || !centro) return;
    const radioKm = Math.round(this.radioKm());
    this.cancelar();
    if (radioKm >= radioMinimoKm) this.alTerminar({ centro, radioKm });
    else this.error.set('Mantén pulsado y arrastra para darle tamaño al círculo.');
  }

  mover(coord: Coordenada): void {
    const vertices = this.vertices();
    if (!vertices.length) return;
    if (this.forma() === 'circulo') {
      this.radioKm.set(distanciaKm(vertices[0], coord));
      if (this.radioKm() >= radioMinimoKm) this.lienzo.dibujar('dibujo', poligonoGeocerca(vertices[0], this.radioKm()));
    } else {
      this.dibujarContorno(coord);
    }
  }

  clic(coord: Coordenada): void {
    if (this.forma() === 'punto') {
      this.alTerminar({ centro: coord, radioKm: 0 });
    } else if (this.forma() === 'contorno') {
      const vertices = this.vertices();
      if (vertices.length >= 3 && this.cerca(vertices[0], coord)) this.cerrar();
      // Los clics del doble clic caen sobre la última esquina: no se repite.
      else if (!vertices.length || !this.cerca(vertices[vertices.length - 1], coord)) {
        this.vertices.set([...vertices, coord]);
        this.error.set('');
        this.dibujarContorno();
      }
    }
  }

  deshacer(): void {
    this.vertices.update(lista => lista.slice(0, -1));
    this.error.set('');
    this.dibujarContorno();
  }

  cerrar(): void {
    const vertices = this.vertices();
    const problema = problemaPoligono(vertices);
    this.error.set(problema);
    if (problema) return;
    this.cancelar();
    this.alTerminar({ anillo: cerrarAnillo(vertices) });
  }

  textoRadio(): string {
    return this.radioKm() >= radioMinimoKm ? `${entero.format(this.radioKm())} km de radio` : '';
  }

  private cerca(a: Coordenada, b: Coordenada): boolean {
    const mapa = this.lienzo.mapa;
    if (!mapa) return false;
    const [uno, otro] = [mapa.project(a), mapa.project(b)];
    return Math.hypot(uno.x - otro.x, uno.y - otro.y) <= radioCierrePx;
  }

  private dibujarContorno(puntero?: Coordenada): void {
    const vertices = this.vertices();
    const linea = puntero ? [...vertices, puntero] : [...vertices];
    const rasgos: Feature<Geometry>[] = vertices.map(coord => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coord } }));
    if (linea.length > 1) rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: linea } });
    if (linea.length > 2) rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [cerrarAnillo(linea)] } });
    this.lienzo.dibujar('dibujo', { type: 'FeatureCollection', features: rasgos });
  }
}
