import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { GeoEstado } from './geo-estado';
import { situacionEn, type Situacion } from './geo-situacion';
import { diaHoraTexto, duracion } from './geo-textos';
import type { ViajeMapa } from './geo.models';

const DIA = 86_400_000;
const diasAtras = 15;
const diasAdelanteMin = 3;
const diasAdelanteMax = 45;
const cuadroMs = 80;
/** Horas de viaje que pasan en cada segundo de reproducción. */
export const ritmos = { normal: 12, rapido: 48 } as const;
export type Ritmo = keyof typeof ritmos;

/** Línea de tiempo: mueve el mapa hacia atrás (lo que ya pasó) o hacia adelante (lo que se espera). */
@Injectable()
export class GeoTiempo {
  private readonly estado = inject(GeoEstado);
  private reloj?: ReturnType<typeof setInterval>;
  /** Momento elegido; `null` = ahora. */
  private readonly elegido = signal<number | null>(null);
  readonly reproduciendo = signal(false);
  readonly ritmo = signal<Ritmo>('normal');
  readonly enVivo = computed(() => this.elegido() === null);
  readonly momento = computed(() => this.elegido() ?? this.estado.ahora());

  readonly inicio = computed(() => {
    const ahora = this.estado.ahora();
    return Math.max(ahora - diasAtras * DIA, Math.min(ahora - DIA, ...this.estado.viajes().map(viaje => viaje.salida)));
  });
  readonly fin = computed(() => {
    const ahora = this.estado.ahora();
    const ultima = Math.max(ahora + diasAdelanteMin * DIA, ...this.estado.activos().map(viaje => (viaje.llegadaCalculada ?? viaje.llegadaPrevista) + DIA / 2));
    return Math.min(ahora + diasAdelanteMax * DIA, ultima);
  });
  /** Lugar de «ahora» en la barra, en porcentaje. */
  readonly marcaAhora = computed(() => this.enPorcentaje(this.estado.ahora()));
  readonly marcaMomento = computed(() => this.enPorcentaje(this.momento()));
  /** Llegadas que caen dentro de la barra. */
  readonly llegadas = computed(() => this.estado.activos().flatMap(viaje => {
    const momento = viaje.llegadaCalculada;
    return momento && momento < this.fin()
      ? [{ id: viaje.id, momento, lugar: this.enPorcentaje(momento), estado: viaje.estado, texto: `${viaje.buque.nombre} llega a ${viaje.destino.ciudad}, ${diaHoraTexto(momento)}` }]
      : [];
  }));
  readonly texto = computed(() => this.enVivo() ? 'Ahora' : diaHoraTexto(this.momento()));
  readonly distancia = computed(() => {
    const horas = (this.momento() - this.estado.ahora()) / 3_600_000;
    return this.enVivo() ? '' : horas < 0 ? `hace ${duracion(horas)}` : `en ${duracion(horas)}`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.reloj));
  }

  private enPorcentaje(t: number): number {
    return Math.min(100, Math.max(0, ((t - this.inicio()) / (this.fin() - this.inicio())) * 100));
  }

  situacion(viaje: ViajeMapa): Situacion {
    return situacionEn(viaje, this.momento(), this.estado.ahora());
  }

  ir(momento: number): void {
    // Cerca de «ahora» la barra se pega a él: acertar a mano es casi imposible.
    const iman = (this.fin() - this.inicio()) * 0.008;
    this.elegido.set(Math.abs(momento - this.estado.ahora()) < iman ? null : Math.min(this.fin(), Math.max(this.inicio(), momento)));
  }

  ahora(): void {
    this.pausar();
    this.elegido.set(null);
  }

  alternar(): void {
    if (this.reproduciendo()) {
      this.pausar();
      return;
    }
    // Al final de la barra, reproducir empieza otra vez desde ahora.
    if (this.momento() >= this.fin()) this.elegido.set(null);
    this.reproduciendo.set(true);
    this.reloj = setInterval(() => {
      const siguiente = this.momento() + ritmos[this.ritmo()] * 3_600_000 * (cuadroMs / 1000);
      this.elegido.set(Math.min(this.fin(), siguiente));
      if (siguiente >= this.fin()) this.pausar();
    }, cuadroMs);
  }

  pausar(): void {
    this.reproduciendo.set(false);
    clearInterval(this.reloj);
  }
}
