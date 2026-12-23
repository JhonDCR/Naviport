import { ETIQUETAS_ESTADO_VIAJE } from '../../../shared/estados-viaje';
import { ESTADO_CLASE } from '../../cliente/envio-textos';
import { codigoVisible, sinDemo } from '../../demo.pipe';
import { miles } from '../../llegada';
import { estadoDeViaje, llegadaDeViaje, rutaDeViaje, type ViajeOperador } from '../panel-operador';

/** Carga tal como la devuelve `GET /cargas?q=` (viaje, buque y puertos poblados). Solo se tipan los campos usados. */
export interface ApiCargaBusqueda {
  codigoContenedor?: string;
  tipo?: string;
  pesoToneladas?: number;
  numeroPrecinto?: string | null;
  viajeId?: Partial<ViajeOperador> | null;
}

/** Lo que el operador ve del contenedor antes de guardar la inspección. */
export interface ContainerSummary {
  code: string;
  /** Estado del viaje y su color en los paneles. */
  status: string;
  tone: string;
  /** «Maersk Horizon. Shanghái – Guayaquil». */
  voyage: string;
  /** «Seco, 24.5 t. 20 días tarde». */
  cargo: string;
  /** Número que debe llevar el precinto; `null` si la carga no lo tiene registrado. */
  seal: string | null;
}

const statusLabels: Record<string, string> = { ...ETIQUETAS_ESTADO_VIAJE, finalizado: 'Viaje finalizado' };

const normalize = (code: string) => code.trim().toUpperCase().replace(/^#/, '').replace(/[\s-]/g, '');
const phrases = (parts: Array<string | undefined>) => parts.filter(Boolean).join('. ');

/**
 * Resumen del contenedor cuyo código coincide exactamente con el leído (sin «#», espacios ni guiones).
 * `null` si la búsqueda no devolvió ese contenedor: el operador sabe antes de guardar que el servidor lo rechazará.
 */
export function summarizeContainer(results: readonly ApiCargaBusqueda[], code: string, now = new Date()): ContainerSummary | null {
  const wanted = normalize(code);
  const match = results.find((item) => item.codigoContenedor && normalize(item.codigoContenedor) === wanted);
  if (!match) return null;
  const voyage = match.viajeId ?? null;
  const status = estadoDeViaje(voyage?.estado);
  const cargo = [match.tipo, match.pesoToneladas ? `${miles(match.pesoToneladas)} t` : ''].filter(Boolean).join(', ');
  const vessel = voyage && typeof voyage.buqueId === 'object' ? sinDemo(voyage.buqueId?.nombre) : '';
  return {
    code: codigoVisible(match.codigoContenedor ?? code),
    status: (voyage?.estado && statusLabels[voyage.estado]) || 'Sin viaje asignado',
    tone: status ? ESTADO_CLASE[status] : '',
    voyage: voyage ? phrases([vessel || 'Buque por asignar', rutaDeViaje(voyage)]) : '',
    cargo: phrases([cargo, voyage ? llegadaDeViaje({ estado: voyage.estado ?? '', fechas: voyage.fechas }, now) : '']),
    seal: match.numeroPrecinto?.trim().replace(/^#/, '') || null,
  };
}
