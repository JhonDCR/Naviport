import {
  nudosAKmh, pasarPor, posicionEn, type Coordenada, type RutaMaritima,
} from './ruta-maritima';

/** Pasado este tiempo sin reportes, el buque se deja donde se vio por última vez: adivinar más sería inventar. */
export const SIN_SENAL_MS = 48 * 3_600_000;
/** Un buque no se da por llegado hasta que alguien registra la llegada. */
const AVANCE_MAXIMO = 0.985;
/** Diferencia con lo previsto a partir de la cual una llegada deja de ir «a tiempo». */
const MARGEN_HORAS = 6;
const TARDE_HORAS = 24;

export type OrigenPosicion = 'reportada' | 'calculada' | 'horario' | 'puerto';
export type Riesgo = 'a_tiempo' | 'ajustado' | 'tarde';

export interface EntradaViaje {
  estado: string;
  ruta: RutaMaritima;
  salida: number;
  llegadaPrevista: number;
  llegadaReal: number | null;
  nudos: number;
  /** Última posición reportada y su hora; `hora` nula si se guardó sin fecha. */
  reporte: { coord: Coordenada; hora: number | null } | null;
}

export interface Seguimiento {
  /** Ruta que pasa por la última posición reportada. */
  ruta: RutaMaritima;
  coord: Coordenada;
  rumbo: number;
  /** Kilómetros desde el puerto de salida, sobre la ruta. */
  recorridoKm: number;
  restanteKm: number;
  avance: number;
  nudos: number;
  origen: OrigenPosicion;
  /** Hora del último reporte real. */
  reportada: number | null;
  sinSenal: boolean;
  /** Separación entre lo reportado y la ruta. */
  desvioKm: number;
  llegadaCalculada: number | null;
  /** Positivas: llega después de lo previsto. */
  diferenciaHoras: number | null;
  riesgo: Riesgo | null;
}

/** Velocidad del viaje: la registrada o, si falta, la que haría falta para cumplir las fechas. */
function velocidadDe({ nudos, ruta, salida, llegadaPrevista }: EntradaViaje): number {
  if (nudos > 0) return nudos;
  const horas = (llegadaPrevista - salida) / 3_600_000;
  const planeada = horas > 0 ? ruta.km / horas / nudosAKmh(1) : 0;
  return planeada >= 5 && planeada <= 25 ? planeada : 14;
}

export function riesgoDe(diferenciaHoras: number): Riesgo {
  return diferenciaHoras > TARDE_HORAS ? 'tarde' : diferenciaHoras > MARGEN_HORAS ? 'ajustado' : 'a_tiempo';
}

/** Dónde está el buque ahora y cuándo llegará, con lo que se sabe de él. */
export function seguir(viaje: EntradaViaje, ahora = Date.now()): Seguimiento {
  const paso = viaje.reporte && viaje.estado !== 'programado' && viaje.estado !== 'finalizado' ? pasarPor(viaje.ruta, viaje.reporte.coord) : null;
  const ruta = paso?.ruta ?? viaje.ruta;
  const nudos = velocidadDe(viaje);
  const kmPorMs = nudosAKmh(nudos) / 3_600_000;
  const armar = (km: number, origen: OrigenPosicion, extra: Partial<Seguimiento> = {}): Seguimiento => {
    const { coord, rumbo } = posicionEn(ruta, km);
    const restanteKm = Math.max(0, ruta.km - km);
    return {
      ruta, coord, rumbo, recorridoKm: km, restanteKm, avance: ruta.km ? km / ruta.km : 0, nudos, origen,
      reportada: viaje.reporte?.hora ?? null, sinSenal: false, desvioKm: 0, llegadaCalculada: null, diferenciaHoras: null, riesgo: null, ...extra,
    };
  };

  if (viaje.estado === 'finalizado') {
    const llegada = viaje.llegadaReal ?? viaje.llegadaPrevista;
    return armar(ruta.km, 'puerto', { nudos: 0, llegadaCalculada: llegada, diferenciaHoras: (llegada - viaje.llegadaPrevista) / 3_600_000 });
  }
  if (viaje.estado === 'programado') {
    // Si la salida ya pasó y sigue en puerto, todo el viaje se corre.
    const zarpa = Math.max(viaje.salida, ahora);
    return conLlegada(armar(0, 'puerto', { nudos: 0 }), zarpa + ruta.km / kmPorMs, viaje.llegadaPrevista);
  }

  const tope = ruta.km * AVANCE_MAXIMO;
  if (viaje.reporte && paso) {
    const { km, separacionKm } = paso;
    const antiguedad = viaje.reporte.hora === null ? 0 : Math.max(0, ahora - viaje.reporte.hora);
    const sinSenal = antiguedad > SIN_SENAL_MS;
    const avanzado = sinSenal ? 0 : antiguedad * kmPorMs;
    const actual = Math.max(km, Math.min(tope, km + avanzado));
    const seguimiento = armar(actual, avanzado > 20 ? 'calculada' : 'reportada', { sinSenal, desvioKm: separacionKm });
    // Apenas se ha movido desde el reporte: se muestra el punto reportado, no su proyección sobre la ruta.
    if (avanzado <= 20) seguimiento.coord = viaje.reporte.coord;
    return conLlegada(seguimiento, ahora + seguimiento.restanteKm / kmPorMs, viaje.llegadaPrevista);
  }
  const fraccion = (ahora - viaje.salida) / (viaje.llegadaPrevista - viaje.salida);
  const km = Math.min(tope, ruta.km * Math.min(1, Math.max(0, Number.isFinite(fraccion) ? fraccion : 0)));
  const seguimiento = armar(km, 'horario');
  return conLlegada(seguimiento, ahora + seguimiento.restanteKm / kmPorMs, viaje.llegadaPrevista);
}

function conLlegada(seguimiento: Seguimiento, llegada: number, prevista: number): Seguimiento {
  const diferenciaHoras = (llegada - prevista) / 3_600_000;
  return { ...seguimiento, llegadaCalculada: llegada, diferenciaHoras, riesgo: riesgoDe(diferenciaHoras) };
}
