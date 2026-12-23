import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  avanzarFlota, flotaVirtualGeoJson, generarFlotaVirtual, nivelesCarga, precalcularRuta, type BuqueVirtual, type NivelCarga, type RutaPrecalculada,
} from './geo-carga';
import { GeoEstado } from './geo-estado';
import { vacio } from './geo-estilo';
import { GeoLienzo } from './geo-lienzo';
import { rutasReferencia, type Coordenada } from './geo.models';

/** Prueba de rendimiento: cientos o miles de buques virtuales, generados en memoria, sobre las rutas de la flota real. */
@Injectable()
export class GeoPruebaCarga {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private flota: BuqueVirtual[] = [];
  private rutas: RutaPrecalculada[] = [];
  private cuadro = 0;
  /** Dónde está cada buque virtual: también alimenta el mapa de calor. */
  posiciones: Coordenada[] = [];
  readonly nivel = signal<NivelCarga>('normal');
  readonly fps = signal(0);
  readonly total = computed(() => nivelesCarga[this.nivel()].buques);

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.cuadro));
  }

  get enMarcha(): boolean {
    return this.flota.length > 0;
  }

  empezar(nivel: Exclude<NivelCarga, 'normal'>): void {
    this.nivel.set(nivel);
    this.rutas = this.corredores();
    this.flota = generarFlotaVirtual(nivelesCarga[nivel].buques, this.rutas);
    this.dibujar();
    this.medirFps();
  }

  terminar(): void {
    this.nivel.set('normal');
    this.flota = [];
    this.posiciones = [];
    this.lienzo.dibujar('flota-virtual', vacio);
    cancelAnimationFrame(this.cuadro);
    this.fps.set(0);
  }

  reiniciar(): void {
    if (!this.enMarcha) return;
    this.flota = generarFlotaVirtual(this.flota.length, this.rutas);
    this.dibujar();
  }

  avanzar(horas: number): void {
    avanzarFlota(this.flota, this.rutas, horas);
    this.dibujar();
  }

  /** Corredores de la flota real y rutas de referencia, sin repetir. */
  private corredores(): RutaPrecalculada[] {
    const unicas = new Map<string, readonly Coordenada[]>();
    for (const ruta of [...this.estado.buques.map(buque => buque.viaje.ruta), ...Object.values(rutasReferencia).map(referencia => referencia.puntos)]) {
      unicas.set(`${ruta[0]}|${ruta[ruta.length - 1]}|${ruta.length}`, ruta);
    }
    return [...unicas.values()].map(precalcularRuta);
  }

  private dibujar(): void {
    if (!this.enMarcha) return;
    const datos = flotaVirtualGeoJson(this.flota, this.rutas);
    this.posiciones = datos.features.map(rasgo => rasgo.geometry.coordinates as Coordenada);
    this.lienzo.dibujar('flota-virtual', datos);
  }

  /** Cuadros por segundo del navegador mientras dura la prueba: evidencia de que no se satura. */
  private medirFps(): void {
    cancelAnimationFrame(this.cuadro);
    let cuadros = 0;
    let desde = performance.now();
    const contar = (ahora: number) => {
      cuadros++;
      if (ahora - desde >= 1000) {
        this.fps.set(Math.round((cuadros * 1000) / (ahora - desde)));
        cuadros = 0;
        desde = ahora;
      }
      if (this.nivel() !== 'normal') this.cuadro = requestAnimationFrame(contar);
    };
    this.cuadro = requestAnimationFrame(contar);
  }
}
