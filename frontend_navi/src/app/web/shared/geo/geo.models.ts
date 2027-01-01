import type { Coordenada } from '../../../shared/geo/rutas-maritimas';
import type { ImagenLugar } from './geo-lugares';

/** Coordenada [lng, lat]; en rutas por el Pacífico la longitud puede pasar de 180 para no cortar la línea. */
export type { Coordenada } from '../../../shared/geo/rutas-maritimas';

// ---------- Puntos y zonas ----------

/** Tipos de punto que se crean en el mapa; coinciden con `geo_puntos.tipo` en la API. */
export const tiposPunto = ['puerto', 'waypoint', 'control', 'alerta'] as const;
export type TipoPunto = typeof tiposPunto[number];

export const etiquetasTipo: Record<TipoPunto, string> = {
  puerto: 'Puerto', waypoint: 'Punto de paso', control: 'Punto de control', alerta: 'Zona de alerta',
};

/** Gerencia marca controles y alertas; puertos y puntos de paso los administra Administración. */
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
  /** Ilustración elegida; sin ella se usa la del tipo de punto. */
  imagen?: ImagenLugar | null;
  /** Zona poligonal (anillo cerrado [lng, lat]); si existe, sustituye al círculo de `radioKm`. */
  zona?: Coordenada[] | null;
}

export type BorradorPunto = Pick<GeoPunto, 'nombre' | 'tipo' | 'lat' | 'lng' | 'radioKm'> & {
  codigo: string;
  notas: string;
  imagen: ImagenLugar | null;
  zona: Coordenada[] | null;
};

// ---------- Flota (`GET /geo/panorama`) ----------

export const estadosMapa = ['navegando', 'retrasado', 'programado'] as const;
export type EstadoActivo = typeof estadosMapa[number];
export type EstadoMapa = EstadoActivo | 'terminado';
export const etiquetasEstado: Record<EstadoMapa, string> = {
  navegando: 'Navegando', retrasado: 'Con retraso', programado: 'Por zarpar', terminado: 'Llegó',
};

/** De dónde sale la posición: del último reporte, calculada desde él, del horario si nunca reportó, o el puerto. */
export type OrigenPosicion = 'reportada' | 'calculada' | 'horario' | 'puerto';
export type Riesgo = 'a_tiempo' | 'ajustado' | 'tarde';

export interface PuertoMapa { id: string; nombre: string; ciudad: string; pais: string; lng: number; lat: number }

export interface ViajeMapa {
  id: string;
  codigo: string;
  estado: EstadoMapa;
  buque: { nombre: string; imo: string; tipo: string; bandera: string; capitan: string };
  origen: PuertoMapa;
  destino: PuertoMapa;
  /** Fechas en milisegundos. */
  salida: number;
  llegadaPrevista: number;
  llegadaReal: number | null;
  llegadaCalculada: number | null;
  diferenciaHoras: number | null;
  riesgo: Riesgo | null;
  ruta: Coordenada[];
  nombreRuta: string;
  rutaKm: number;
  posicion: { coord: Coordenada; rumbo: number; origen: OrigenPosicion; reportada: number | null; sinSenal: boolean; desvioKm: number; fueraDeRuta: boolean };
  recorridoKm: number;
  nudos: number;
  zonas: { id: string; nombre: string; tipo: TipoPunto }[];
  carga: { contenedores: number; toneladas: number; registradas: number; clientes: string[]; muestra: { codigo: string; tipo: string; toneladas: number }[] };
  incidentes: { id: string; tipo: string; gravedad: string; descripcion: string; fecha: number | null }[];
}

export interface MovimientoPuerto { viajeId: string; codigo: string; buque: string; lugar: string; fecha: number | null; riesgo: Riesgo | null }
export interface PuertoPanorama extends PuertoMapa { codigo: string | null; llegan: MovimientoPuerto[]; salen: MovimientoPuerto[] }
export interface Panorama { generado: number; viajes: ViajeMapa[]; puertos: PuertoPanorama[] }

// ---------- Mar y viento (`GET /geo/clima`) ----------

export const estadosMar = ['tranquilo', 'moderado', 'agitado', 'peligroso'] as const;
export type EstadoMar = typeof estadosMar[number];
export const etiquetasMar: Record<EstadoMar, string> = { tranquilo: 'Tranquilo', moderado: 'Moderado', agitado: 'Agitado', peligroso: 'Peligroso' };
export interface PuntoClima { viajeId: string; coord: Coordenada; hora: number; olasM: number; vientoNudos: number; estado: EstadoMar }
export interface Clima { disponible: boolean; puntos: PuntoClima[] }

// ---------- Registro de eventos ----------

export type TipoEventoGeo = 'punto_creado' | 'punto_actualizado' | 'punto_eliminado' | 'geocerca_entrada' | 'geocerca_salida' | 'desvio';
export interface EventoGeo { id: string; tipo: TipoEventoGeo; detalle: string; usuarioNombre: string | null; fecha: string; lat: number | null; lng: number | null }

/** Filtros de la pestaña Registro; cada uno se traduce a `tipos` de `GET /geo/eventos`. */
export const filtrosEvento = {
  todos: { etiqueta: 'Todo', tipos: [] },
  buques: { etiqueta: 'Buques', tipos: ['geocerca_entrada', 'geocerca_salida', 'desvio'] },
  cambios: { etiqueta: 'Cambios en el mapa', tipos: ['punto_creado', 'punto_actualizado', 'punto_eliminado'] },
} as const satisfies Record<string, { etiqueta: string; tipos: readonly TipoEventoGeo[] }>;
export type FiltroEvento = keyof typeof filtrosEvento;

export const etiquetasEvento: Record<TipoEventoGeo, string> = {
  punto_creado: 'Zona creada', punto_actualizado: 'Zona editada', punto_eliminado: 'Zona eliminada',
  geocerca_entrada: 'Entró a una zona', geocerca_salida: 'Salió de una zona', desvio: 'Fuera de ruta',
};

// ---------- Capas ----------

export const capasMapa = ['rutas', 'clima', 'zonas', 'nautica'] as const;
export type CapaMapa = typeof capasMapa[number];
export const etiquetasCapa: Record<CapaMapa, { nombre: string; ayuda: string }> = {
  rutas: { nombre: 'Rutas', ayuda: 'Lo navegado y lo que falta' },
  clima: { nombre: 'Olas y viento', ayuda: 'Mal tiempo en camino; elige un buque para ver toda su ruta' },
  zonas: { nombre: 'Zonas y controles', ayuda: 'Avisan cuando un buque entra o sale' },
  nautica: { nombre: 'Carta náutica', ayuda: 'Boyas y faros; se ven al acercarse a un puerto' },
};
