import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Marker } from 'maplibre-gl';
import { GeoEstado } from './geo-estado';
import { GeoLienzo } from './geo-lienzo';
import type { EventoGeo, FiltroEvento } from './geo.models';
import { GeoService } from './geo.service';

/** Pestaña «Registro»: lo que pasó en el mapa (zonas, entradas, salidas y desvíos) y dónde. */
@Injectable()
export class GeoRegistro {
  private readonly geo = inject(GeoService);
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private marca?: Marker;
  private temporizador?: ReturnType<typeof setTimeout>;
  readonly eventos = signal<readonly EventoGeo[] | null>(null);
  readonly filtro = signal<FiltroEvento>('todos');
  readonly error = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  async refrescar(): Promise<void> {
    const filtro = this.filtro();
    try {
      const eventos = await this.geo.eventos(filtro, this.estado.vida);
      // Si mientras tanto se cambió el filtro, esta respuesta ya no sirve.
      if (filtro !== this.filtro()) return;
      this.eventos.set(eventos);
      this.error.set(false);
    } catch {
      if (!this.estado.vida.aborted) this.error.set(true);
    }
  }

  filtrar(filtro: FiltroEvento): void {
    this.filtro.set(filtro);
    void this.refrescar();
  }

  /** Centra el mapa en el evento y marca el lugar unos segundos. */
  localizar(evento: EventoGeo): void {
    const mapa = this.lienzo.mapa;
    if (!mapa || evento.lat === null || evento.lng === null) return;
    this.lienzo.volar([evento.lng, evento.lat], 5);
    this.marca?.remove();
    clearTimeout(this.temporizador);
    const elemento = document.createElement('div');
    elemento.className = 'geo-marca-evento';
    this.marca = new Marker({ element: elemento }).setLngLat([evento.lng, evento.lat]).addTo(mapa);
    this.temporizador = setTimeout(() => this.marca?.remove(), 7000);
  }
}
