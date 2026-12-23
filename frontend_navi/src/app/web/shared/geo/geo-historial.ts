import { inject, Injectable, signal } from '@angular/core';
import type { Feature } from 'geojson';
import { GeoEstado } from './geo-estado';
import { vacio } from './geo-estilo';
import { GeoLienzo } from './geo-lienzo';
import { alinear } from './geo-math';
import { GeoService, type PuntoHistorial } from './geo.service';

/** Cada cuánto se vuelve a pedir el historial del buque seleccionado mientras corre la simulación. */
const refrescoMs = 30_000;

/** Posiciones guardadas del buque seleccionado (serie temporal). */
@Injectable()
export class GeoHistorial {
  private readonly geo = inject(GeoService);
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private ultimo = 0;
  /** `undefined` mientras carga, `null` si no hay historial disponible. */
  readonly puntos = signal<readonly PuntoHistorial[] | null | undefined>(null);

  /** Pide las posiciones a la API; `silencioso` no borra lo ya dibujado. */
  async cargar(id: string, silencioso = false): Promise<void> {
    if (!silencioso) {
      this.puntos.set(this.estado.capas().historial ? undefined : null);
      this.dibujar();
    }
    if (!this.estado.capas().historial) return;
    this.ultimo = Date.now();
    const puntos = await this.geo.historial(id, this.estado.vida);
    if (this.estado.seleccion()?.id !== id) return;
    this.puntos.set(puntos);
    this.dibujar();
  }

  /** Botón «Actualizar» de la ficha y capa «Historial» recién encendida. */
  actualizar(): void {
    const id = this.estado.buqueActivo();
    if (id) void this.cargar(id);
  }

  /** Durante la simulación se renueva de vez en cuando, sin parpadeos. */
  refrescarSiToca(): void {
    const id = this.estado.buqueActivo();
    if (id && this.estado.capas().historial && Date.now() - this.ultimo > refrescoMs) void this.cargar(id, true);
  }

  limpiar(): void {
    this.puntos.set(null);
    this.dibujar();
  }

  /** Los puntos llegan en [-180, 180]: se llevan a la copia del mundo de la ruta (desenvuelta) para que no salten. */
  private dibujar(): void {
    const id = this.estado.buqueActivo();
    const ruta = id ? this.estado.buque(id)?.viaje.ruta : undefined;
    const puntos = this.puntos() ?? [];
    if (!ruta || !puntos.length) {
      this.lienzo.dibujar('historial', vacio);
      return;
    }
    const coords = puntos.map(punto => alinear(ruta, [punto.lng, punto.lat]));
    const rasgos: Feature[] = puntos.map((punto, indice) => ({
      type: 'Feature', properties: { fuente: punto.fuente, registradaEn: punto.registradaEn }, geometry: { type: 'Point', coordinates: coords[indice] },
    }));
    if (coords.length > 1) rasgos.unshift({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
    this.lienzo.dibujar('historial', { type: 'FeatureCollection', features: rasgos });
  }
}
