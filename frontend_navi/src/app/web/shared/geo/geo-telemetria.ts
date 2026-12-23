import { inject, Injectable } from '@angular/core';
import { enMovimiento, fuenteDe, resumenBuque, type Buque } from './geo-buque';
import { GeoEstado } from './geo-estado';
import { etaHoras, kmAMillas } from './geo-math';
import { coordTexto, entero, fechaHora, fechaTexto, horasTexto } from './geo-textos';
import { geocercaCercana } from './geo.service';

/** Textos de un buque para la ficha lateral y la flotante: posición, hora de llegada, distancia y carga. */
@Injectable()
export class GeoTelemetria {
  private readonly estado = inject(GeoEstado);

  actualizada(buque: Buque): string {
    if (fuenteDe(buque) === 'simulador') return `${this.estado.relojSimulado()} (hora simulada)`;
    const { actualizada, fuente } = buque.viaje.posicion;
    if (actualizada) return fechaTexto(actualizada);
    if (fuente === 'horario') return 'Sin reportes: según la salida y la llegada previstas';
    return fuente === 'demo' ? 'Datos de demostración' : 'Sin reportes todavía';
  }

  detalle(buque: Buque) {
    const restante = Math.max(0, buque.totalKm - buque.recorridoKm);
    const velocidad = enMovimiento(buque) ? buque.viaje.velocidadNudos : 0;
    const horas = etaHoras(restante, velocidad);
    const cercana = geocercaCercana(this.estado.puntos(), buque.coord);
    const contenedores = this.estado.contenedores.get(buque.viaje.id) ?? [];
    return {
      ...resumenBuque(buque),
      viaje: buque.viaje,
      velocidad,
      rumbo: Math.round(buque.rumbo),
      coordenadas: coordTexto(buque.coord),
      actualizada: this.actualizada(buque),
      rutaEstimada: buque.viaje.rutaEstimada,
      restante: `${entero.format(restante)} km · ${entero.format(kmAMillas(restante))} mn`,
      eta: buque.estado === 'puerto' && restante < 1 ? 'En destino'
        : horas === null ? 'Sin estimar (detenido)' : `${fechaHora.format(this.estado.ahoraSimulado() + horas * 3_600_000)} · en ${horasTexto(horas)}`,
      desviado: buque.desvioLateral > 0,
      cercana: cercana ? `${cercana.punto.nombre} · ${entero.format(cercana.km)} km` : '—',
      contenedores,
      totalContenedores: Math.max(buque.viaje.contenedores, contenedores.length),
    };
  }
}
