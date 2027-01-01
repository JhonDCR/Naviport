import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Viaje } from '../../database/schemas/viaje.schema';
import type { PosicionBuqueDto } from './dto/geo.dto';
import { PosicionHistorica, type FuenteHistorial } from './posicion-historica.schema';

/** Como mucho un punto por viaje cada minuto: la granularidad de la serie y lo que necesita una estela. */
export const INTERVALO_MINIMO_MS = 60_000;
export const LIMITE_HISTORIAL_POR_DEFECTO = 500;

export interface FiltroHistorial {
  desde?: string;
  hasta?: string;
  limite?: number;
}

export interface PuntoHistorial {
  lng: number;
  lat: number;
  rumbo?: number;
  velocidadNudos?: number;
  fuente: FuenteHistorial;
  registradaEn: string;
}

export interface HistorialViaje {
  viajeId: string;
  puntos: PuntoHistorial[];
  /** Estela lista para el mapa (GeoJSON, orden cronológico). `null` con menos de dos puntos. */
  linea: { type: 'LineString'; coordinates: [number, number][] } | null;
}

/**
 * Historial de posiciones (GEODATABASE.md §4.4). Lo alimenta `PUT /geo/flota/:viajeId/posicion`:
 * - guarda un punto en la serie temporal `posiciones` (máximo uno por minuto y viaje);
 * - si la posición viene de telemetría real y el viaje existe, la persiste además en `viajes.ultimaPosicion`.
 * Nunca hace fallar la escritura en Redis: un error aquí se registra y se sigue.
 */
@Injectable()
export class HistorialPosicionesService {
  private readonly logger = new Logger(HistorialPosicionesService.name);
  private readonly ultimaEscritura = new Map<string, number>();

  constructor(
    @InjectModel(PosicionHistorica.name) private readonly posiciones: Model<PosicionHistorica>,
    @InjectModel(Viaje.name) private readonly viajes: Model<Viaje>,
  ) {}

  /** Devuelve `true` si guardó el punto (o `false` si cayó dentro del intervalo mínimo o falló). */
  async registrar(viajeId: string, dto: PosicionBuqueDto, ahora = Date.now()): Promise<boolean> {
    const previa = this.ultimaEscritura.get(viajeId);
    if (previa !== undefined && ahora - previa < INTERVALO_MINIMO_MS) return false;
    this.ultimaEscritura.set(viajeId, ahora);

    const fuente: FuenteHistorial = dto.simulado ? 'simulador' : 'telemetria';
    const registradaEn = new Date(ahora);
    const ubicacion = { type: 'Point' as const, coordinates: [dto.lng, dto.lat] as [number, number] };
    try {
      await this.posiciones.create({
        viajeId,
        registradaEn,
        ubicacion,
        rumbo: dto.rumbo,
        velocidadNudos: dto.velocidadNudos,
        fuente,
      });
      if (fuente === 'telemetria' && isValidObjectId(viajeId)) {
        await this.viajes.updateOne(
          { _id: viajeId },
          { $set: { ultimaPosicion: { ...ubicacion, timestamp: registradaEn, rumbo: dto.rumbo, velocidad: dto.velocidadNudos, fuente } } },
        );
      }
      return true;
    } catch (error) {
      this.ultimaEscritura.delete(viajeId);
      this.logger.warn(`No se guardó el historial de ${viajeId}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  /** Puntos del viaje en orden cronológico; con `limite`, los más recientes. */
  async historial(viajeId: string, filtro: FiltroHistorial = {}): Promise<HistorialViaje> {
    const rango: Record<string, Date> = {};
    if (filtro.desde) rango['$gte'] = new Date(filtro.desde);
    if (filtro.hasta) rango['$lte'] = new Date(filtro.hasta);
    const consulta: Record<string, unknown> = { viajeId };
    if (Object.keys(rango).length) consulta['registradaEn'] = rango;

    const filas = await this.posiciones
      .find(consulta)
      .sort({ registradaEn: -1 })
      .limit(filtro.limite ?? LIMITE_HISTORIAL_POR_DEFECTO)
      .lean()
      .exec();

    const puntos = filas.reverse().map((fila): PuntoHistorial => ({
      lng: fila.ubicacion.coordinates[0],
      lat: fila.ubicacion.coordinates[1],
      rumbo: fila.rumbo,
      velocidadNudos: fila.velocidadNudos,
      fuente: fila.fuente,
      registradaEn: new Date(fila.registradaEn).toISOString(),
    }));
    return {
      viajeId,
      puntos,
      linea: puntos.length >= 2 ? { type: 'LineString', coordinates: puntos.map((p) => [p.lng, p.lat]) } : null,
    };
  }
}
