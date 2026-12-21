import type { Feature, FeatureCollection, Point } from 'geojson';
import { largoKm, posicionEn } from './geo-math';
import type { Coordenada, EstadoMapa, GeoPunto, PuertoCatalogo, TipoEventoGeo } from './geo.models';

/** Incidencias: cruces de geocerca, desvíos y buques con problemas. Actividad: flota, rutas y puertos. */
export type ModoCalor = 'incidencias' | 'actividad';

export interface PuntoCalor { lat: number; lng: number; peso: number }

/** Respuesta de `GET /geo/calor`. */
export interface DatosCalorApi { eventos: PuntoCalor[]; flota: PuntoCalor[]; totalEventos: number }

/** Con menos eventos reales que este mínimo, el modo Incidencias se completa con las zonas de alerta y control. */
export const minimoEventosReales = 8;

/** Peso de cada evento: igual que en la API (`GeoService.calor`). */
export const pesoEvento: Partial<Record<TipoEventoGeo, number>> = { desvio: 3, geocerca_entrada: 2, geocerca_salida: 1 };
const pesoEstado: Partial<Record<EstadoMapa, number>> = { desviado: 3, demorado: 2 };
/** Separación entre muestras de una ruta: marca el corredor sin tapar los puertos. */
const pasoRutaKm = 250;

export interface EntradaCalor {
  /** Datos agregados por la API; `null` sin conexión. */
  api: DatosCalorApi | null;
  /** Eventos ya cargados en el panel: respaldo sin conexión. */
  eventos: readonly { tipo: TipoEventoGeo; lat: number | null; lng: number | null }[];
  buques: readonly { coord: Coordenada; estado: EstadoMapa; ruta: readonly Coordenada[] }[];
  puntos: readonly GeoPunto[];
  catalogo: readonly PuertoCatalogo[];
  /** Posiciones de la simulación de carga (opcional): cuentan como actividad, no como incidencias. */
  virtuales?: readonly Coordenada[];
}

export interface CapaCalor {
  datos: FeatureCollection<Point, { peso: number }>;
  /** Registros reales detrás de la capa (eventos o posiciones). */
  reales: number;
  /** Se añadieron zonas de referencia porque había pocos eventos reales. */
  respaldo: boolean;
}

const punto = (coord: Coordenada, peso: number): Feature<Point, { peso: number }> =>
  ({ type: 'Feature', properties: { peso }, geometry: { type: 'Point', coordinates: coord } });

export function construirCalor(modo: ModoCalor, entrada: EntradaCalor): CapaCalor {
  const rasgos: Feature<Point, { peso: number }>[] = [];
  let reales = 0;
  let respaldo = false;

  if (modo === 'incidencias') {
    if (entrada.api) {
      for (const celda of entrada.api.eventos) rasgos.push(punto([celda.lng, celda.lat], celda.peso));
      reales = entrada.api.totalEventos;
    } else {
      for (const evento of entrada.eventos) {
        const peso = pesoEvento[evento.tipo];
        if (!peso || evento.lat === null || evento.lng === null) continue;
        rasgos.push(punto([evento.lng, evento.lat], peso));
        reales++;
      }
    }
    // El estado actual de la flota también es una incidencia real: dónde están hoy los demorados y desviados.
    for (const buque of entrada.buques) {
      const peso = pesoEstado[buque.estado];
      if (peso) rasgos.push(punto(buque.coord, peso));
    }
    if (reales < minimoEventosReales) {
      respaldo = true;
      for (const zona of entrada.puntos) {
        if (zona.tipo === 'alerta') rasgos.push(punto([zona.lng, zona.lat], 2.5));
        else if (zona.tipo === 'control') rasgos.push(punto([zona.lng, zona.lat], 1.5));
      }
    }
  } else {
    for (const buque of entrada.buques) {
      rasgos.push(punto(buque.coord, 2));
      const total = largoKm(buque.ruta);
      for (let km = 0; km <= total; km += pasoRutaKm) rasgos.push(punto(posicionEn(buque.ruta, km).coord, 0.35));
    }
    for (const posicion of entrada.api?.flota ?? []) rasgos.push(punto([posicion.lng, posicion.lat], posicion.peso));
    for (const puerto of entrada.catalogo) rasgos.push(punto([puerto.lng, puerto.lat], 1));
    for (const zona of entrada.puntos) if (zona.tipo === 'puerto') rasgos.push(punto([zona.lng, zona.lat], 2));
    for (const coord of entrada.virtuales ?? []) rasgos.push(punto(coord, 0.6));
    reales = entrada.buques.length + (entrada.api?.flota.length ?? 0);
  }

  return { datos: { type: 'FeatureCollection', features: rasgos }, reales, respaldo };
}
