import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Puerto, PuertoDocument } from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';
import { GeoPunto } from './geo.schemas';

/** Clave de caché del catálogo de puntos (la misma que usa GeoService). */
export const CACHE_PUNTOS_GEO = 'geo:puntos';

/**
 * Migración P1: UN/LOCODE de los puertos de la operación, por ciudad. Solo se asigna a un puerto que no tiene
 * código y si ningún otro puerto lo usa ya; es idempotente y no toca puertos de otras ciudades.
 */
export const UNLOCODE_POR_CIUDAD: Readonly<Record<string, string>> = {
  shanghai: 'CNSHA',
  miami: 'USMIA',
  guayaquil: 'ECGYE',
};

/** Radio de geocerca por defecto al publicar en el mapa un puerto que todavía no tenía punto. */
const RADIO_PUERTO_KM = 25;

type PuertoConCodigo = Pick<Puerto, 'nombre' | 'ubicacion'> & {
  codigo?: string | null;
};

/**
 * Una sola fuente de verdad para los puertos.
 *
 * - `puertos` es la verdad: identidad, nombre y coordenadas. Los viajes lo referencian por `_id`.
 * - `geo_puntos` (tipo `puerto`) es la capa del mapa: geocerca, notas, imagen y zona.
 * - Se enlazan por el código UN/LOCODE (`codigo`). Las coordenadas se mantienen iguales en ambos
 *   sentidos: editar el puerto en Flota mueve su punto en el mapa, y mover el punto en el geovisor
 *   actualiza el puerto. Un puerto sin `codigo` no se enlaza (compatibilidad con datos antiguos).
 *
 * Todo es best-effort: un fallo de sincronización se registra y no rompe la operación principal.
 */
@Injectable()
export class PuertosGeoService {
  private readonly logger = new Logger(PuertosGeoService.name);

  constructor(
    @InjectModel(Puerto.name) private readonly puertos: Model<PuertoDocument>,
    @InjectModel(GeoPunto.name) private readonly puntos: Model<GeoPunto>,
    private readonly redis: RedisService,
  ) {}

  /** Al arrancar: completa los UN/LOCODE conocidos, publica en el mapa cada puerto con código y alinea coordenadas. */
  async sincronizarTodos(): Promise<number> {
    await this.migrarCodigosConocidos();
    const conCodigo = await this.puertos
      .find({ codigo: { $type: 'string' } })
      .lean()
      .exec();
    let cambios = 0;
    for (const puerto of conCodigo) {
      if (await this.publicarPuerto(puerto)) cambios += 1;
    }
    if (cambios) await this.redis.invalidarCacheGeo(CACHE_PUNTOS_GEO);
    return cambios;
  }

  /** Asigna el UN/LOCODE a los puertos de la operación creados antes de que existiera el campo. */
  async migrarCodigosConocidos(): Promise<number> {
    const sinCodigo = await this.puertos
      .find({ codigo: { $exists: false } })
      .lean()
      .exec();
    let asignados = 0;
    for (const puerto of sinCodigo) {
      const codigo =
        UNLOCODE_POR_CIUDAD[puerto.ciudad?.trim().toLowerCase() ?? ''];
      if (!codigo || (await this.puertos.exists({ codigo }).exec())) continue;
      await this.puertos
        .updateOne(
          { _id: puerto._id, codigo: { $exists: false } },
          { $set: { codigo } },
        )
        .exec();
      asignados += 1;
    }
    if (asignados)
      this.logger.log(
        `UN/LOCODE asignado a ${asignados} puerto(s) existente(s).`,
      );
    return asignados;
  }

  /** Tras crear o editar un puerto en Flota. */
  async alGuardarPuerto(puerto: PuertoConCodigo): Promise<void> {
    try {
      if (await this.publicarPuerto(puerto))
        await this.redis.invalidarCacheGeo(CACHE_PUNTOS_GEO);
    } catch (error: unknown) {
      this.avisar('publicar el puerto en el mapa', error);
    }
  }

  /** Tras mover en el geovisor un punto de tipo `puerto`: lleva la coordenada al puerto enlazado. */
  async alMoverPuntoDePuerto(
    codigo: string | null | undefined,
    coordinates: [number, number],
  ): Promise<void> {
    if (!codigo) return;
    try {
      await this.puertos
        .updateOne(
          { codigo },
          { $set: { ubicacion: { type: 'Point', coordinates } } },
          { runValidators: true },
        )
        .exec();
    } catch (error: unknown) {
      this.avisar(`actualizar el puerto ${codigo}`, error);
    }
  }

  /** Crea el punto del puerto o alinea su coordenada. `true` si cambió algo. */
  private async publicarPuerto(puerto: PuertoConCodigo): Promise<boolean> {
    const codigo = puerto.codigo ?? undefined;
    if (!codigo) return false;
    const coordinates = puerto.ubicacion.coordinates;
    const existente = await this.puntos
      .findOne({ codigo, tipo: 'puerto' })
      .lean()
      .exec();
    if (!existente) {
      await this.puntos.create({
        nombre: puerto.nombre,
        codigo,
        tipo: 'puerto',
        ubicacion: { type: 'Point', coordinates },
        radioKm: RADIO_PUERTO_KM,
        creadoPor: 'sistema',
      });
      return true;
    }
    const [lng, lat] = existente.ubicacion.coordinates;
    if (lng === coordinates[0] && lat === coordinates[1]) return false;
    await this.puntos
      .updateOne(
        { _id: existente._id },
        {
          $set: {
            ubicacion: { type: 'Point', coordinates },
            actualizadoPor: 'sistema',
          },
        },
      )
      .exec();
    return true;
  }

  private avisar(accion: string, error: unknown): void {
    this.logger.warn(
      `No se pudo ${accion}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
