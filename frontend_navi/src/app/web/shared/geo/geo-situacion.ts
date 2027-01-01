import { posicionEn } from './geo-math';
import { cuandoTexto, duracion, haceCuanto, metros } from './geo-textos';
import type { Coordenada, PuntoClima, ViajeMapa } from './geo.models';

/** Dónde está un buque en un momento dado: pasado, ahora o lo que se espera. */
export interface Situacion {
  fase: 'en_origen' | 'navegando' | 'en_destino';
  km: number;
  avance: number;
  coord: Coordenada;
  rumbo: number;
}

const entre = (desde: number, hasta: number, t: number): number => hasta > desde ? Math.min(1, Math.max(0, (t - desde) / (hasta - desde))) : 1;

/**
 * Posición del buque en `momento`. `ahora` es la hora de los datos: hacia atrás se reparte lo recorrido desde la salida;
 * hacia adelante, lo que falta hasta la llegada calculada.
 */
export function situacionEn(viaje: ViajeMapa, momento: number, ahora: number): Situacion {
  const km = kmEn(viaje, momento, ahora);
  const avance = viaje.rutaKm ? km / viaje.rutaKm : 0;
  const fase = avance >= 0.9999 ? 'en_destino' : km <= 0.1 && (viaje.estado === 'programado' || momento <= viaje.salida) ? 'en_origen' : 'navegando';
  if (momento === ahora && viaje.estado !== 'terminado') return { fase, km, avance, coord: viaje.posicion.coord, rumbo: viaje.posicion.rumbo };
  return { fase, km, avance, ...posicionEn(viaje.ruta, km) };
}

function kmEn(viaje: ViajeMapa, momento: number, ahora: number): number {
  const llegada = viaje.llegadaCalculada ?? viaje.llegadaPrevista;
  if (viaje.estado === 'terminado') return viaje.rutaKm * entre(viaje.salida, viaje.llegadaReal ?? llegada, momento);
  if (viaje.estado === 'programado') return viaje.rutaKm * entre(Math.max(viaje.salida, ahora), llegada, momento);
  if (momento <= ahora) return viaje.recorridoKm * entre(viaje.salida, ahora, momento);
  return viaje.recorridoKm + (viaje.rutaKm - viaje.recorridoKm) * entre(ahora, llegada, momento);
}

export interface Motivo { nivel: 'alta' | 'media'; texto: string }

const tiposIncidente: Record<string, string> = { retraso: 'retraso', averia: 'avería', clima: 'mal tiempo' };

/** Por qué un buque necesita que alguien lo mire, lo más serio primero. */
export function motivosDe(viaje: ViajeMapa, clima: readonly PuntoClima[], ahora: number): Motivo[] {
  if (viaje.estado === 'terminado') return [];
  const motivos: Motivo[] = [];
  for (const incidente of viaje.incidentes) {
    motivos.push({ nivel: incidente.gravedad === 'alta' ? 'alta' : 'media', texto: `Incidente abierto por ${tiposIncidente[incidente.tipo] ?? incidente.tipo}` });
  }
  const { posicion } = viaje;
  if (posicion.sinSenal && posicion.reportada !== null) motivos.push({ nivel: 'alta', texto: `Sin reportar posición ${haceCuanto(posicion.reportada, ahora).replace('hace', 'desde hace')}` });
  if (posicion.fueraDeRuta) motivos.push({ nivel: 'alta', texto: `A ${Math.round(posicion.desvioKm)} km de su ruta` });
  for (const zona of viaje.zonas) if (zona.tipo === 'alerta') motivos.push({ nivel: 'alta', texto: `Dentro de la zona de alerta ${zona.nombre}` });
  const peor = clima.filter(punto => punto.viajeId === viaje.id && (punto.estado === 'peligroso' || punto.estado === 'agitado'))
    .sort((a, b) => b.olasM - a.olasM)[0];
  if (peor) motivos.push({ nivel: peor.estado === 'peligroso' ? 'alta' : 'media', texto: `Mar ${peor.estado} ${cuandoTexto(peor.hora, ahora)}: olas de ${metros(peor.olasM)}` });
  if (viaje.estado === 'programado' && ahora > viaje.salida + 3_600_000) motivos.push({ nivel: 'media', texto: `Debió zarpar ${haceCuanto(viaje.salida, ahora)}` });
  if (viaje.riesgo === 'tarde' && viaje.diferenciaHoras !== null) {
    motivos.push({ nivel: viaje.diferenciaHoras > 96 ? 'alta' : 'media', texto: `Llegaría ${duracion(viaje.diferenciaHoras)} tarde` });
  }
  return motivos.sort((a, b) => Number(b.nivel === 'alta') - Number(a.nivel === 'alta'));
}
