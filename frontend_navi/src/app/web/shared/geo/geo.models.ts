import type { Coordenada } from '../../../shared/geo/rutas-maritimas';
import type { ImagenLugar } from './geo-lugares';

/** Tipos de punto que se crean en el mapa; coinciden con `geo_puntos.tipo` en la API. */
export const tiposPunto = ['puerto', 'waypoint', 'control', 'alerta'] as const;
export type TipoPunto = typeof tiposPunto[number];

export const etiquetasTipo: Record<TipoPunto, string> = {
  puerto: 'Puerto',
  waypoint: 'Waypoint',
  control: 'Punto de control',
  alerta: 'Zona de alerta',
};

/** Gerencia marca controles y alertas; puertos y waypoints los administra Administración. */
export const tiposGerencia: readonly TipoPunto[] = ['control', 'alerta'];

export interface GeoPunto {
  id: string;
  nombre: string;
  codigo: string | null;
  tipo: TipoPunto;
  lat: number;
  lng: number;
  radioKm: number;
  notas: string | null;
  actualizado: string | null;
  /** Creado sin conexión: vive en este navegador hasta que la API vuelva. */
  local?: boolean;
  /** Ilustración de referencia elegida; sin ella se usa la del tipo de punto. */
  imagen?: ImagenLugar | null;
  /** Geocerca poligonal (anillo cerrado [lng, lat]); si existe, sustituye al círculo de `radioKm`. */
  zona?: Coordenada[] | null;
}

export type BorradorPunto = Pick<GeoPunto, 'nombre' | 'tipo' | 'lat' | 'lng' | 'radioKm'> & {
  codigo: string;
  notas: string;
  imagen: ImagenLugar | null;
  zona: Coordenada[] | null;
};

/** Puerto del catálogo general (colección `puertos`): solo lectura en este mapa. */
export interface PuertoCatalogo {
  id: string;
  nombre: string;
  pais: string;
  lat: number;
  lng: number;
}

export const estadosMapa = ['transito', 'puerto', 'demorado', 'desviado'] as const;
export type EstadoMapa = typeof estadosMapa[number];

export const etiquetasEstado: Record<EstadoMapa, string> = {
  transito: 'En tránsito',
  puerto: 'En puerto',
  demorado: 'Con retraso',
  desviado: 'Desviado',
};

/** Coordenada [lng, lat]; en rutas transpacíficas la longitud puede pasar de 180 para no cortar la línea. */
export type { Coordenada } from '../../../shared/geo/rutas-maritimas';

/**
 * De dónde sale la posición que se muestra. Las cuatro primeras vienen de `viajes.ultimaPosicion.fuente` en la API;
 * `registrada` es una posición guardada sin fuente, `horario` se calcula con salida y llegada previstas y `demo` es
 * la flota de demostración.
 */
export const fuentesPosicion = ['telemetria', 'manual', 'inicial', 'simulador', 'registrada', 'horario', 'demo'] as const;
export type FuentePosicion = typeof fuentesPosicion[number];

export const etiquetasFuente: Record<FuentePosicion, string> = {
  telemetria: 'Telemetría',
  manual: 'Reporte manual',
  inicial: 'Puerto de salida',
  simulador: 'Simulada',
  registrada: 'Posición registrada',
  horario: 'Estimada por horario',
  demo: 'Demostración',
};

/** Posiciones que no salen de un reporte del buque: la interfaz las marca para no confundirlas con datos reales. */
export const fuentesNoReales: ReadonlySet<FuentePosicion> = new Set(['simulador', 'horario', 'demo']);

/** Viaje listo para el mapa: ruta resuelta y avance inicial. */
export interface ViajeMapa {
  id: string;
  codigo: string;
  buque: string;
  imo: string;
  /** MMSI de referencia derivado del IMO (la API no lo guarda). */
  mmsi: string;
  bandera: string;
  origen: string;
  destino: string;
  estadoViaje: string;
  ruta: Coordenada[];
  /** Ruta de referencia por canal o paso marítimo; si no, ortodrómica entre puertos. */
  rutaReferencia: string;
  /** Sin ruta de referencia para este par de puertos: el trazado es una estimación (ortodrómica o vía canal). */
  rutaEstimada: boolean;
  /** Origen y hora de la posición inicial. */
  posicion: { fuente: FuentePosicion; actualizada: string | null };
  avanceInicial: number;
  velocidadNudos: number;
  contenedores: number;
  toneladas: number;
  demo: boolean;
}

export interface Contenedor {
  codigo: string;
  tipo: string;
  pesoToneladas: number;
}

export type TipoEventoGeo = 'punto_creado' | 'punto_actualizado' | 'punto_eliminado' | 'geocerca_entrada' | 'geocerca_salida' | 'desvio';

export interface EventoGeo {
  id: string;
  tipo: TipoEventoGeo;
  detalle: string;
  usuarioNombre: string | null;
  fecha: string;
  /** Dónde ocurrió; permite centrar el mapa en el evento. */
  lat: number | null;
  lng: number | null;
  viajeId: string | null;
  puntoId: string | null;
}

/** Filtros de la pestaña Eventos; cada uno se traduce a `tipos` de `GET /geo/eventos`. */
export const filtrosEvento = {
  todos: { etiqueta: 'Todos', tipos: [] },
  alertas: { etiqueta: 'Desvíos', tipos: ['desvio'] },
  geocercas: { etiqueta: 'Geocercas', tipos: ['geocerca_entrada', 'geocerca_salida'] },
  cambios: { etiqueta: 'Cambios', tipos: ['punto_creado', 'punto_actualizado', 'punto_eliminado'] },
} as const satisfies Record<string, { etiqueta: string; tipos: readonly TipoEventoGeo[] }>;
export type FiltroEvento = keyof typeof filtrosEvento;

/** Capas que se muestran u ocultan desde la leyenda. */
export const capasMapa = ['rutas', 'estelas', 'corredores', 'historial', 'geocercas', 'puntos', 'calor'] as const;
export type CapaMapa = typeof capasMapa[number];
export const etiquetasCapa: Record<CapaMapa, string> = {
  rutas: 'Ruta pendiente',
  estelas: 'Recorrido',
  corredores: 'Corredor ±50 km',
  historial: 'Posiciones reportadas',
  geocercas: 'Geocercas',
  puntos: 'Puntos y puertos',
  calor: 'Mapa de calor',
};
/** Qué muestra cada capa, para el `title` de la leyenda. */
export const ayudasCapa: Record<CapaMapa, string> = {
  rutas: 'Lo que falta por navegar. Punteada si no hay ruta de referencia para ese par de puertos.',
  estelas: 'Lo ya navegado. Discontinuo: lo que avanzó la simulación.',
  corredores: 'Franja en la que el buque sigue en ruta; fuera de ella se registra un desvío.',
  historial: 'Posiciones del buque seleccionado guardadas en la API (verde: telemetría; gris: simulación).',
  geocercas: 'Radios y zonas que avisan al entrar o salir un buque.',
  puntos: 'Puertos, waypoints, controles y zonas de alerta.',
  calor: 'Concentración de incidencias o de actividad.',
};

export const etiquetasEvento: Record<TipoEventoGeo, string> = {
  punto_creado: 'Punto creado',
  punto_actualizado: 'Punto actualizado',
  punto_eliminado: 'Punto eliminado',
  geocerca_entrada: 'Entrada a geocerca',
  geocerca_salida: 'Salida de geocerca',
  desvio: 'Desvío de ruta',
};

/** Puntos de respaldo: los mismos que la API siembra en `geo_puntos`, para que la demo funcione sin servidor. */
export const puntosRespaldo: readonly GeoPunto[] = [
  { id: 'seed-gye', nombre: 'Puerto de Guayaquil', codigo: 'ECGYE', tipo: 'puerto', lat: -2.28, lng: -79.91, radioKm: 30, notas: 'Terminal de contenedores del Golfo de Guayaquil.', actualizado: null },
  { id: 'seed-sha', nombre: 'Shanghái · Yangshan', codigo: 'CNSHA', tipo: 'puerto', lat: 30.62, lng: 122.07, radioKm: 40, notas: 'Puerto de aguas profundas de Yangshan.', actualizado: null },
  { id: 'seed-mia', nombre: 'PortMiami', codigo: 'USMIA', tipo: 'puerto', lat: 25.77, lng: -80.17, radioKm: 25, notas: 'Terminal de contenedores de Dodge Island.', actualizado: null },
  { id: 'seed-pan', nombre: 'Canal de Panamá', codigo: 'PABLB', tipo: 'control', lat: 9.08, lng: -79.68, radioKm: 60, notas: 'Control de paso por las esclusas.', actualizado: null },
];

export { rutasReferencia } from '../../../shared/geo/rutas-maritimas';
