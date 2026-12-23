import { inject, Injectable, signal } from '@angular/core';
import { construirCalor, type DatosCalorApi, type ModoCalor } from './geo-calor';
import { GeoEstado } from './geo-estado';
import { GeoLienzo } from './geo-lienzo';
import { GeoPruebaCarga } from './geo-prueba-carga';
import { GeoService } from './geo.service';

/** Mapa de calor de incidencias o de actividad (los pesos se calculan en `geo-calor.ts`). */
@Injectable()
export class GeoCapaCalor {
  private readonly geo = inject(GeoService);
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly prueba = inject(GeoPruebaCarga);
  private datos: DatosCalorApi | null = null;
  private cargado = false;
  private ultimo = 0;
  readonly modo = signal<ModoCalor>(this.estado.modo === 'admin' ? 'actividad' : 'incidencias');
  readonly info = signal<{ reales: number; respaldo: boolean } | null>(null);

  cambiarModo(modo: ModoCalor): void {
    this.modo.set(modo);
    this.dibujar();
  }

  /** Pide a la API los eventos agregados (una vez; se refresca con cada evento nuevo) y redibuja la capa. */
  async cargar(forzar = false): Promise<void> {
    if (!this.cargado || forzar) {
      this.cargado = true;
      this.datos = await this.geo.calor(this.estado.vida);
    }
    this.dibujar();
  }

  dibujar(): void {
    if (!this.estado.capas().calor) return;
    this.ultimo = Date.now();
    const capa = construirCalor(this.modo(), {
      api: this.datos,
      eventos: this.estado.eventos(),
      buques: this.estado.buques.map(buque => ({ coord: buque.coord, estado: buque.estado, ruta: buque.viaje.ruta })),
      puntos: this.estado.puntos(),
      catalogo: this.estado.catalogo(),
      virtuales: this.prueba.posiciones,
    });
    this.info.set({ reales: capa.reales, respaldo: capa.respaldo });
    this.lienzo.dibujar('calor', capa.datos);
  }

  /** Durante la simulación basta con redibujar cada dos segundos. */
  refrescarSiToca(): void {
    if (Date.now() - this.ultimo > 2000) this.dibujar();
  }
}
