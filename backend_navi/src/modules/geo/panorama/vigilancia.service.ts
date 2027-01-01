import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '../../../redis/redis.service';
import { GeoEvento, type TipoEventoGeo } from '../geo.schemas';
import { PanoramaService, type ViajePanorama } from './panorama.service';

const CADA_MS = 2 * 60_000;
const CACHE_CLAVE = 'geo:vigilancia';
/** Si el servidor estuvo apagado más que esto, se vuelve a empezar sin generar una avalancha de eventos viejos. */
const MEMORIA_SEGUNDOS = 6 * 3600;

interface Situacion { geocercas: Record<string, string>; desviado: boolean }
type Memoria = Record<string, Situacion>;
interface Novedad { tipo: TipoEventoGeo; detalle: string; viajeId: string; puntoId?: string; lng: number; lat: number }

const articulo: Record<string, string> = { puerto: 'el puerto', control: 'el punto de control', alerta: 'la zona de alerta', waypoint: 'el punto de paso' };

/** Qué cambió en un buque desde la última revisión. La primera vez solo se toma nota. */
export function novedades(viaje: ViajePanorama, antes: Situacion | undefined): { situacion: Situacion; eventos: Novedad[] } {
  const { posicion, buque } = viaje;
  const situacion: Situacion = {
    geocercas: Object.fromEntries(viaje.geocercas.map(({ id, nombre, tipo }) => [id, `${articulo[tipo] ?? 'la zona'} «${nombre}»`])),
    desviado: posicion.fueraDeRuta && !posicion.sinSenal,
  };
  if (!antes) return { situacion, eventos: [] };
  const base = { viajeId: viaje.id, lng: posicion.lng, lat: posicion.lat };
  const eventos: Novedad[] = [
    ...Object.entries(situacion.geocercas).filter(([id]) => !(id in antes.geocercas))
      .map(([puntoId, lugar]): Novedad => ({ ...base, puntoId, tipo: 'geocerca_entrada', detalle: `${buque.nombre} entró en ${lugar}` })),
    ...Object.entries(antes.geocercas).filter(([id]) => !(id in situacion.geocercas))
      .map(([puntoId, lugar]): Novedad => ({ ...base, puntoId, tipo: 'geocerca_salida', detalle: `${buque.nombre} salió ${`de ${lugar}`.replace(/^de el /, 'del ')}` })),
  ];
  if (situacion.desviado && !antes.desviado) {
    eventos.push({ ...base, tipo: 'desvio', detalle: `${buque.nombre} está a ${Math.round(posicion.desvioKm)} km de la ruta ${viaje.origen.ciudad} → ${viaje.destino.ciudad}` });
  }
  return { situacion, eventos };
}

/** Vigila la flota desde el servidor: registra entradas y salidas de geocercas y desvíos aunque nadie tenga el mapa abierto. */
@Injectable()
export class VigilanciaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VigilanciaService.name);
  private reloj?: NodeJS.Timeout;
  private enCurso?: Promise<void>;

  constructor(
    private readonly panorama: PanoramaService,
    private readonly redis: RedisService,
    @InjectModel(GeoEvento.name) private readonly eventos: Model<GeoEvento>,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.reloj = setInterval(() => void this.revisar(), CADA_MS);
    this.reloj.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.reloj);
  }

  /** Una revisión a la vez: si llega otra mientras tanto, espera a la misma. */
  revisar(): Promise<void> {
    return (this.enCurso ??= this.revisarFlota()
      .catch((error: unknown) => this.logger.warn(`No se pudo revisar la flota: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => { this.enCurso = undefined; }));
  }

  private async revisarFlota(): Promise<void> {
    const memoria = (await this.redis.obtenerCacheGeo<Memoria>(CACHE_CLAVE)) ?? {};
    const { viajes } = await this.panorama.calcular();
    const siguiente: Memoria = {};
    const nuevos: Novedad[] = [];
    for (const viaje of viajes) {
      if (viaje.estado === 'terminado' || viaje.estado === 'programado') continue;
      const { situacion, eventos } = novedades(viaje, memoria[viaje.id]);
      siguiente[viaje.id] = situacion;
      nuevos.push(...eventos);
    }
    if (nuevos.length) {
      await this.eventos.insertMany(nuevos.map(({ lng, lat, ...evento }) => ({
        ...evento, detalle: evento.detalle.slice(0, 200), usuarioId: 'sistema', usuarioNombre: 'NaviPort',
        ubicacion: { type: 'Point', coordinates: [(((lng + 180) % 360) + 360) % 360 - 180, lat] },
      })));
    }
    await this.redis.guardarCacheGeo(CACHE_CLAVE, siguiente, MEMORIA_SEGUNDOS);
  }
}
