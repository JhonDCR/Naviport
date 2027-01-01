import { codigoVisible } from '../../demo.pipe';
import { buqueDeViaje, llegadaDeViaje, rutaDeViaje, type ViajeOperador } from '../panel-operador';

export type ResultadoRevision = 'ok' | 'sello_roto' | 'averia';

export interface CargaActiva {
  codigoContenedor?: string;
  tipo?: string;
  viajeId?: (Partial<ViajeOperador> & { _id?: string }) | string | null;
}
export interface Revisado {
  codigo: string;
  estadoSello?: ResultadoRevision;
}
export interface ContenedorEnRevision {
  codigo: string;
  /** Código tal como lo guarda el servidor. */
  original: string;
  viajeId: string;
  buque: string;
  ruta: string;
  llegada: string;
  /** `null`: nadie lo ha revisado todavía. */
  resultado: ResultadoRevision | null;
}
export interface GrupoEnRevision {
  viajeId: string;
  buque: string;
  nota: string;
  contenedores: ContenedorEnRevision[];
}

export const NOMBRE_RESULTADO: Record<ResultadoRevision, { nombre: string; clase: string }> = {
  ok: { nombre: 'Correcto', clase: 'es-ok' },
  sello_roto: { nombre: 'Sello roto', clase: 'es-sello' },
  averia: { nombre: 'Avería', clase: 'es-retraso' },
};

const CERRADOS = ['finalizado', 'cancelado'];
export const mismaClave = (codigo: string) => codigo.trim().toUpperCase().replace(/^#/, '').replace(/[\s-]/g, '');

/** Contenedores de los viajes abiertos con su última revisión; primero los que llegan antes. */
export function contenedoresEnRevision(cargas: readonly CargaActiva[], revisados: readonly Revisado[], ahora = new Date()): ContenedorEnRevision[] {
  const hechos = new Map(revisados.map(({ codigo, estadoSello }) => [mismaClave(codigo), estadoSello ?? 'ok']));
  return cargas
    .flatMap((carga) => {
      const viaje = carga.viajeId;
      if (!carga.codigoContenedor || !viaje || typeof viaje !== 'object' || CERRADOS.includes(viaje.estado ?? '')) return [];
      const datos = { ...viaje, codigo: viaje.codigo ?? '', estado: viaje.estado ?? '' };
      const llega = Date.parse(viaje.fechas?.llegadaEstimada ?? '');
      return [{
        orden: Number.isNaN(llega) ? Infinity : llega,
        contenedor: {
          codigo: codigoVisible(carga.codigoContenedor), original: carga.codigoContenedor, viajeId: viaje._id ?? '',
          buque: buqueDeViaje(datos) || codigoVisible(datos.codigo), ruta: rutaDeViaje(datos), llegada: llegadaDeViaje(datos, ahora),
          resultado: hechos.get(mismaClave(carga.codigoContenedor)) ?? null,
        },
      }];
    })
    .sort((a, b) => a.orden - b.orden || a.contenedor.codigo.localeCompare(b.contenedor.codigo))
    .map(({ contenedor }) => contenedor);
}

/** Los mismos contenedores juntos por viaje, sin cambiar el orden. */
export function porViaje(contenedores: readonly ContenedorEnRevision[]): GrupoEnRevision[] {
  const grupos = new Map<string, GrupoEnRevision>();
  for (const c of contenedores) {
    const clave = c.viajeId || c.buque;
    const grupo = grupos.get(clave) ?? { viajeId: clave, buque: c.buque, nota: [c.ruta, c.llegada].filter(Boolean).join('. '), contenedores: [] };
    grupo.contenedores.push(c);
    grupos.set(clave, grupo);
  }
  return [...grupos.values()];
}

/** El que toca después: otro del mismo viaje y, si no quedan, el que llega antes. */
export function siguienteDe(codigo: string, contenedores: readonly ContenedorEnRevision[]): ContenedorEnRevision | null {
  const actual = contenedores.find((c) => mismaClave(c.original) === mismaClave(codigo));
  const faltan = contenedores.filter((c) => !c.resultado && c !== actual);
  return faltan.find((c) => c.viajeId === actual?.viajeId) ?? faltan[0] ?? null;
}

/** Texto para pasar el turno por mensaje. */
export function resumenDeTurno(datos: { nombre: string; fecha: string; revisados: number; incidentes?: number; problemas: ReadonlyArray<{ codigo: string; resultado: string }>; faltan?: number }): string {
  const { nombre, fecha, revisados, incidentes = 0, problemas, faltan } = datos;
  return [
    `Turno de ${nombre}, ${fecha}`,
    `Contenedores revisados: ${revisados}`,
    incidentes ? `Incidentes reportados: ${incidentes}` : '',
    problemas.length ? `Con problemas: ${problemas.map(({ codigo, resultado }) => `${codigoVisible(codigo)} (${resultado.toLowerCase()})`).join(', ')}` : 'Sin problemas',
    faltan ? `Quedan por revisar: ${faltan}` : '',
  ].filter(Boolean).join('\n');
}
