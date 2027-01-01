import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../../redis/redis.service';
import { PanoramaService, type ViajePanorama } from './panorama.service';
import { medirRuta, nudosAKmh, posicionEn, type Coordenada } from './ruta-maritima';

const CACHE_CLAVE = 'geo:clima';
const CACHE_SEGUNDOS = 30 * 60;
/** Tras un fallo se espera un poco antes de volver a preguntar. */
const CACHE_FALLO_SEGUNDOS = 120;
const ESPERA_MS = 8_000;
const DIAS_PRONOSTICO = 7;
const MAX_PUNTOS = 60;

export type EstadoMar = 'tranquilo' | 'moderado' | 'agitado' | 'peligroso';

export interface PuntoClima {
  viajeId: string;
  lng: number;
  lat: number;
  /** Hora a la que el buque pasará por aquí. */
  hora: string;
  olasM: number;
  olasDesde: number | null;
  vientoNudos: number;
  vientoDesde: number | null;
  estado: EstadoMar;
}

export interface Clima {
  disponible: boolean;
  generado: string;
  fuente: string;
  puntos: PuntoClima[];
}

/** Umbrales inspirados en la escala Douglas (olas) y Beaufort (viento). Manda el peor de los dos. */
export function estadoDelMar(olasM: number, vientoNudos: number): EstadoMar {
  if (olasM >= 4 || vientoNudos >= 34) return 'peligroso';
  if (olasM >= 2.5 || vientoNudos >= 22) return 'agitado';
  return olasM >= 1.25 || vientoNudos >= 11 ? 'moderado' : 'tranquilo';
}

interface Muestra { viajeId: string; coord: Coordenada; hora: number }
interface Serie { hourly?: Record<string, unknown[]> }

/** Por dónde pasará cada buque en los próximos días: su posición de ahora y una muestra por día de navegación. */
export function muestrasDeRuta(viaje: ViajePanorama, ahora: number): Muestra[] {
  if (viaje.estado !== 'navegando' && viaje.estado !== 'retrasado') return [];
  const ruta = { nombre: viaje.ruta.nombre, ...medirRuta(viaje.ruta.puntos) };
  const kmPorDia = nudosAKmh(viaje.nudos) * 24;
  if (kmPorDia <= 0) return [];
  const muestras: Muestra[] = [{ viajeId: viaje.id, coord: [viaje.posicion.lng, viaje.posicion.lat], hora: ahora }];
  for (let dia = 1; dia < DIAS_PRONOSTICO; dia++) {
    const km = viaje.recorridoKm + kmPorDia * dia;
    // Pegado al puerto no hay dato de mar abierto.
    if (km > ruta.km - 60) break;
    muestras.push({ viajeId: viaje.id, coord: posicionEn(ruta, km).coord, hora: ahora + dia * 86_400_000 });
  }
  return muestras;
}

/** Olas y viento que encontrará cada buque, con el pronóstico libre de Open-Meteo (uso no comercial, con atribución). */
@Injectable()
export class ClimaService {
  private readonly logger = new Logger(ClimaService.name);

  constructor(
    private readonly panorama: PanoramaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async obtener(): Promise<Clima> {
    const guardado = await this.redis.obtenerCacheGeo<Clima>(CACHE_CLAVE);
    if (guardado) return guardado;
    const clima = await this.consultar();
    await this.redis.guardarCacheGeo(CACHE_CLAVE, clima, clima.disponible ? CACHE_SEGUNDOS : CACHE_FALLO_SEGUNDOS);
    return clima;
  }

  private async consultar(ahora = Date.now()): Promise<Clima> {
    const base = { generado: new Date(ahora).toISOString(), fuente: 'Open-Meteo.com' };
    const { viajes } = await this.panorama.obtener();
    const muestras = viajes.flatMap((viaje) => muestrasDeRuta(viaje, ahora)).slice(0, MAX_PUNTOS);
    if (!muestras.length) return { ...base, disponible: true, puntos: [] };
    try {
      const comunes = {
        latitude: muestras.map(({ coord }) => coord[1].toFixed(2)).join(','),
        longitude: muestras.map(({ coord }) => ((((coord[0] + 180) % 360) + 360) % 360 - 180).toFixed(2)).join(','),
        forecast_days: String(DIAS_PRONOSTICO), timezone: 'GMT', timeformat: 'unixtime',
      };
      const [mar, aire] = await Promise.all([
        this.pedir(this.config.get('CLIMA_MAR_URL') ?? 'https://marine-api.open-meteo.com/v1/marine', { ...comunes, hourly: 'wave_height,wave_direction' }),
        this.pedir(this.config.get('CLIMA_AIRE_URL') ?? 'https://api.open-meteo.com/v1/forecast', { ...comunes, hourly: 'wind_speed_10m,wind_direction_10m', wind_speed_unit: 'kn' }),
      ]);
      return {
        ...base, disponible: true,
        puntos: muestras.flatMap(({ viajeId, coord, hora }, i) => {
          const olasM = enLaHora(mar[i], 'wave_height', hora);
          const vientoNudos = enLaHora(aire[i], 'wind_speed_10m', hora);
          // Sin olas no es mar abierto (canal o costa): mejor ningún dato que uno inventado.
          if (olasM === null || vientoNudos === null) return [];
          return [{
            viajeId, lng: coord[0], lat: coord[1], hora: new Date(hora).toISOString(), olasM: Number(olasM.toFixed(1)), olasDesde: enLaHora(mar[i], 'wave_direction', hora),
            vientoNudos: Math.round(vientoNudos), vientoDesde: enLaHora(aire[i], 'wind_direction_10m', hora), estado: estadoDelMar(olasM, vientoNudos),
          }];
        }),
      };
    } catch (error) {
      this.logger.warn(`Pronóstico no disponible: ${error instanceof Error ? error.message : String(error)}`);
      return { ...base, disponible: false, puntos: [] };
    }
  }

  private async pedir(url: string, parametros: Record<string, string>): Promise<Serie[]> {
    const respuesta = await fetch(`${url}?${new URLSearchParams(parametros)}`, { signal: AbortSignal.timeout(ESPERA_MS) });
    if (!respuesta.ok) throw new Error(`respuesta ${respuesta.status}`);
    const datos = (await respuesta.json()) as Serie | Serie[];
    // Con una sola coordenada llega un objeto; con varias, una lista en el mismo orden.
    return Array.isArray(datos) ? datos : [datos];
  }
}

/** Valor de la hora del pronóstico más cercana. */
function enLaHora(serie: Serie | undefined, variable: string, hora: number): number | null {
  const tiempos = serie?.hourly?.['time'];
  const valores = serie?.hourly?.[variable];
  if (!Array.isArray(tiempos) || !Array.isArray(valores) || !tiempos.length) return null;
  const indice = Math.min(tiempos.length - 1, Math.max(0, Math.round((hora / 1000 - Number(tiempos[0])) / 3600)));
  const valor = valores[indice];
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}
