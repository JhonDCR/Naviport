import { computed, inject, Injectable, signal } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import { vacio } from './geo-estilo';
import { GeoLienzo } from './geo-lienzo';
import { distanciaKm, kmAMillas } from './geo-math';
import { entero } from './geo-textos';
import type { Coordenada } from './geo.models';

const maxPuntos = 30;

export const largoDe = (puntos: readonly Coordenada[]): number => puntos.slice(1).reduce((suma, punto, i) => suma + distanciaKm(puntos[i], punto), 0);

/** Herramienta «Medir»: distancia de uno o varios tramos. */
@Injectable()
export class GeoMedicion {
  private readonly lienzo = inject(GeoLienzo);
  readonly activa = signal(false);
  readonly puntos = signal<readonly Coordenada[]>([]);
  readonly texto = computed(() => {
    const km = largoDe(this.puntos());
    return this.puntos().length < 2 ? '' : `${entero.format(km)} km (${entero.format(kmAMillas(km))} millas náuticas)`;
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
    this.lienzo.dibujar('medicion', vacio);
  }

  /** La guía une el último punto con el puntero. */
  dibujar(puntero?: Coordenada): void {
    const puntos = this.puntos();
    if (!puntos.length && puntero) return;
    const rasgos: Feature<Geometry>[] = puntos.map(coord => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coord } }));
    const linea = puntero ? [...puntos, puntero] : [...puntos];
    if (linea.length > 1) rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: linea } });
    this.lienzo.dibujar('medicion', { type: 'FeatureCollection', features: rasgos });
  }
}
