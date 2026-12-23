import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { avanzar, crearBuque, enMovimiento, geocercasEn, llego, ubicar, type Buque } from './geo-buque';
import { GeoAvisos } from './geo-avisos';
import { GeoCapaCalor } from './geo-capa-calor';
import { GeoCapaFlota } from './geo-capa-flota';
import type { NivelCarga } from './geo-carga';
import { GeoEstado } from './geo-estado';
import { GeoHistorial } from './geo-historial';
import { GeoLienzo } from './geo-lienzo';
import { desvioKm } from './geo-math';
import { GeoPruebaCarga } from './geo-prueba-carga';
import { GeoRegistro } from './geo-registro';
import { entero } from './geo-textos';
import { etiquetasTipo } from './geo.models';
import { GeoService } from './geo.service';

export type Velocidad = 1 | 5 | 20;

const pasoMs = 200;
const reporteMs = 2500;
/** Separación (km) con la que «Simular desvío» aparta el buque de su ruta. */
const desvioSimuladoKm = 85;

/** Mueve la flota: reporta posiciones a la API (Redis), detecta cruces de geocerca y desvíos, y lleva la hora simulada. */
@Injectable()
export class GeoSimulador {
  private readonly geo = inject(GeoService);
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly flota = inject(GeoCapaFlota);
  private readonly calor = inject(GeoCapaCalor);
  private readonly historial = inject(GeoHistorial);
  private readonly registro = inject(GeoRegistro);
  private readonly avisos = inject(GeoAvisos);
  readonly prueba = inject(GeoPruebaCarga);
  private intervalo?: ReturnType<typeof setInterval>;
  readonly reproduciendo = signal(false);
  readonly velocidad = signal<Velocidad>(1);
  readonly reloj = this.estado.relojSimulado;
  /** El mapa acompaña al buque seleccionado. */
  readonly seguir = signal(true);
  /** La simulación movió la flota (o genera buques virtuales): las posiciones en pantalla ya no son las reportadas. */
  readonly activa = computed(() => this.reproduciendo() || this.estado.horasSimuladas() > 0 || this.prueba.nivel() !== 'normal');

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.intervalo));
  }

  alternar(): void {
    if (this.reproduciendo()) {
      this.pausar();
      return;
    }
    this.reproduciendo.set(true);
    this.intervalo = setInterval(() => this.paso(), pasoMs);
  }

  private pausar(): void {
    this.reproduciendo.set(false);
    clearInterval(this.intervalo);
  }

  reiniciar(): void {
    this.pausar();
    this.estado.horasSimuladas.set(0);
    this.estado.buques = this.estado.buques.map(buque => crearBuque(buque.viaje, this.estado.puntos()));
    this.avisos.avisar('Simulación reiniciada', 'Los buques vuelven a su última posición reportada.', 'info');
    this.prueba.reiniciar();
    this.mostrarCambios();
  }

  cambiarCarga(nivel: NivelCarga): void {
    if (nivel === 'normal') {
      this.prueba.terminar();
      this.calor.dibujar();
      return;
    }
    this.prueba.empezar(nivel);
    if (!this.reproduciendo()) this.alternar();
  }

  private paso(): void {
    const horas = (pasoMs / 1000) * this.velocidad();
    this.estado.horasSimuladas.update(valor => valor + horas);
    for (const buque of this.estado.buques) {
      if (enMovimiento(buque)) this.moverBuque(buque, horas);
    }
    if (this.prueba.enMarcha) this.prueba.avanzar(horas);
    else if (!this.estado.buques.some(enMovimiento)) this.pausar();
    this.mostrarCambios();
    this.calor.refrescarSiToca();
    this.seguirSeleccionado();
    this.historial.refrescarSiToca();
  }

  private moverBuque(buque: Buque, horas: number): void {
    avanzar(buque, horas);
    if (!enMovimiento(buque)) {
      this.avisos.avisar(`${buque.viaje.buque} llegó a destino`, `${buque.viaje.destino} · ${this.reloj()}`, 'info');
    }
    this.revisarGeocercas(buque);
    const ahora = Date.now();
    if (ahora - buque.ultimoReporte < reporteMs) return;
    buque.ultimoReporte = ahora;
    void this.geo.reportarPosicion(buque.viaje.id, {
      lat: buque.coord[1], lng: buque.coord[0], rumbo: buque.rumbo, velocidadNudos: buque.viaje.velocidadNudos,
      avance: Math.min(1, buque.recorridoKm / (buque.totalKm || 1)),
    });
  }

  private seguirSeleccionado(): void {
    const mapa = this.lienzo.mapa;
    const id = this.estado.buqueActivo();
    const buque = id && this.seguir() ? this.estado.buque(id) : undefined;
    if (buque && mapa && !mapa.isMoving()) mapa.easeTo({ center: buque.coord, duration: pasoMs, easing: t => t });
  }

  /** Compara las geocercas de antes y después del paso: cada cruce genera aviso y evento en la API. */
  private revisarGeocercas(buque: Buque): void {
    const dentro = geocercasEn(this.estado.puntos(), buque.coord);
    for (const punto of this.estado.puntos()) {
      const entra = dentro.has(punto.id) && !buque.geocercas.has(punto.id);
      const sale = !dentro.has(punto.id) && buque.geocercas.has(punto.id);
      if (!entra && !sale) continue;
      const detalle = `${buque.viaje.buque} ${entra ? 'entró en' : 'salió de'} ${etiquetasTipo[punto.tipo].toLowerCase()} «${punto.nombre}»`;
      this.avisos.avisar(entra ? 'Entrada a geocerca' : 'Salida de geocerca', detalle, punto.tipo === 'alerta' && entra ? 'alerta' : 'info');
      void this.registro.registrar({
        tipo: entra ? 'geocerca_entrada' : 'geocerca_salida', detalle, puntoId: punto.id, viajeId: buque.viaje.id,
        lat: buque.coord[1], lng: buque.coord[0],
      });
    }
    buque.geocercas = dentro;
  }

  /** Aparta el buque de su ruta (o lo devuelve): permite mostrar la detección de desvíos. */
  alternarDesvio(id: string): void {
    const buque = this.estado.buque(id);
    if (!buque || llego(buque)) return;
    buque.desvioLateral = buque.desvioLateral ? 0 : desvioSimuladoKm;
    ubicar(buque);
    if (buque.estado === 'desviado') {
      const detalle = `${buque.viaje.buque} se apartó ${entero.format(desvioKm(buque.viaje.ruta, buque.coord))} km de la ruta ${buque.viaje.origen} → ${buque.viaje.destino}`;
      this.avisos.avisar('Desvío de ruta', detalle, 'alerta');
      void this.registro.registrar({ tipo: 'desvio', detalle, viajeId: buque.viaje.id, lat: buque.coord[1], lng: buque.coord[0] });
    } else {
      this.avisos.avisar('Rumbo corregido', `${buque.viaje.buque} volvió a su ruta.`, 'info');
    }
    this.mostrarCambios();
  }

  private mostrarCambios(): void {
    this.estado.flotaCambio();
    this.flota.dibujar();
  }
}
