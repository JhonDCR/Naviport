import { computed, inject, Injectable, signal } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import { Marker } from 'maplibre-gl';
import { tramosMedicion } from './geo-dibujo';
import { GeoLienzo } from './geo-lienzo';
import { kmAMillas } from './geo-math';
import { entero } from './geo-textos';
import type { Coordenada } from './geo.models';

const maxPuntos = 30;

/** Herramienta «Medir»: distancia de uno o varios tramos. */
@Injectable()
export class GeoMedicion {
  private readonly lienzo = inject(GeoLienzo);
  private etiquetas: Marker[] = [];
  readonly activa = signal(false);
  readonly puntos = signal<readonly Coordenada[]>([]);
  private readonly tramos = computed(() => tramosMedicion(this.puntos()));
  readonly texto = computed(() => {
    if (this.puntos().length < 2) return '';
    const km = this.tramos().totalKm;
    return `${entero.format(km)} km · ${entero.format(kmAMillas(km))} nm`;
  });

  agregar(coord: Coordenada): void {
    if (this.puntos().length >= maxPuntos) return;
    this.puntos.update(lista => [...lista, coord]);
    this.dibujar();
  }

  deshacer(): void {
    this.puntos.update(lista => lista.slice(0, -1));
    this.dibujar();
  }

  limpiar(): void {
    this.puntos.set([]);
    this.dibujar();
  }

  /** La guía une el último punto con el puntero. */
  moverPuntero(coord: Coordenada): void {
    if (this.puntos().length) this.dibujarLinea(coord);
  }

  private dibujar(): void {
    this.dibujarLinea();
    this.dibujarEtiquetas();
  }

  private dibujarLinea(puntero?: Coordenada): void {
    const puntos = this.puntos();
    const rasgos: Feature<Geometry, { guia: boolean }>[] = puntos.map(coord => ({ type: 'Feature', properties: { guia: false }, geometry: { type: 'Point', coordinates: coord } }));
    if (puntos.length > 1) rasgos.push({ type: 'Feature', properties: { guia: false }, geometry: { type: 'LineString', coordinates: [...puntos] } });
    if (puntero) rasgos.push({ type: 'Feature', properties: { guia: true }, geometry: { type: 'LineString', coordinates: [puntos[puntos.length - 1], puntero] } });
    this.lienzo.dibujar('medicion', { type: 'FeatureCollection', features: rasgos });
  }

  /** Distancia acumulada en cada vértice; en el último, el total. */
  private dibujarEtiquetas(): void {
    for (const etiqueta of this.etiquetas) etiqueta.remove();
    this.etiquetas = [];
    const mapa = this.lienzo.mapa;
    const puntos = this.puntos();
    if (!mapa || puntos.length < 2) return;
    const { acumuladoKm } = this.tramos();
    puntos.forEach((coord, indice) => {
      if (indice === 0) return;
      const ultimo = indice === puntos.length - 1;
      const etiqueta = document.createElement('div');
      etiqueta.className = ultimo ? 'geo-medida geo-medida-total' : 'geo-medida';
      etiqueta.textContent = ultimo ? this.texto() : `${entero.format(acumuladoKm[indice])} km`;
      this.etiquetas.push(new Marker({ element: etiqueta, anchor: 'bottom', offset: [0, -8] }).setLngLat(coord).addTo(mapa));
    });
  }
}
