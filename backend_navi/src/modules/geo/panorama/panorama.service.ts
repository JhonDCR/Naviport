import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Carga, Incidente, Puerto, Viaje } from '../../../database/schemas';
import { RedisService } from '../../../redis/redis.service';
import { GeoService, type PuntoGeoVista } from '../geo.service';
import { seguir, type OrigenPosicion, type Riesgo } from './calculo-viaje';
import { dentroDeGeocerca, margenDeRuta, rutaMaritima, type Coordenada } from './ruta-maritima';

/** Viajes terminados que aún se cargan: permiten ver en la línea de tiempo dónde estaba la flota. */
const DIAS_HISTORIA = 30;
const MAX_TERMINADOS = 60;
const CACHE_CLAVE = 'geo:panorama';
const CACHE_SEGUNDOS = 15;
const MUESTRA_CARGAS = 5;

interface PuertoPoblado { _id: unknown; nombre: string; ciudad: string; pais: string; codigo?: string; ubicacion?: { coordinates?: number[] } }
interface ViajePoblado {
  _id: unknown;
  codigo: string;
  estado: string;
  buqueId?: { _id: unknown; nombre?: string; imo?: string; tipo?: string; bandera?: string; capitan?: string } | null;
  origenId?: PuertoPoblado | null;
  destinoId?: PuertoPoblado | null;
  fechas?: { salida?: Date; llegadaEstimada?: Date; llegadaReal?: Date };
  ultimaPosicion?: { coordinates?: number[]; timestamp?: Date; fuente?: string };
  velocidadNudos?: number;
  capitanAsignado?: string;
  resumenCarga?: { contenedores?: number; toneladas?: number };
  updatedAt?: Date;
}

export type EstadoEnMapa = 'navegando' | 'retrasado' | 'programado' | 'terminado';

export interface ViajePanorama {
  id: string;
  codigo: string;
  estado: EstadoEnMapa;
  buque: { id: string; nombre: string; imo: string; tipo: string; bandera: string; capitan: string };
  origen: PuertoResumen;
  destino: PuertoResumen;
  salida: string;
  llegadaPrevista: string;
  llegadaReal: string | null;
  ruta: { nombre: string; puntos: Coordenada[]; km: number };
  posicion: { lng: number; lat: number; rumbo: number; origen: OrigenPosicion; reportada: string | null; sinSenal: boolean; desvioKm: number; fueraDeRuta: boolean };
  recorridoKm: number;
  restanteKm: number;
  avance: number;
  nudos: number;
  llegadaCalculada: string | null;
  diferenciaHoras: number | null;
  riesgo: Riesgo | null;
  /** Geocercas en las que está ahora mismo. */
  geocercas: { id: string; nombre: string; tipo: string }[];
  carga: { contenedores: number; toneladas: number; registradas: number; clientes: string[]; muestra: { codigo: string; tipo: string; toneladas: number }[] };
  incidentes: { id: string; tipo: string; gravedad: string; descripcion: string; fecha: string | null }[];
}

interface PuertoResumen { id: string; nombre: string; ciudad: string; pais: string; lng: number; lat: number }

export interface PuertoPanorama extends PuertoResumen {
  codigo: string | null;
  /** Viajes que vienen hacia aquí, por llegada calculada. */
  llegan: { viajeId: string; codigo: string; buque: string; desde: string; fecha: string | null; riesgo: Riesgo | null }[];
  /** Viajes programados que saldrán de aquí. */
  salen: { viajeId: string; codigo: string; buque: string; hacia: string; fecha: string }[];
}

export interface Panorama {
  generado: string;
  resumen: { navegando: number; retrasados: number; programados: number; llegaranTarde: number; sinSenal: number; conIncidentes: number };
  viajes: ViajePanorama[];
  puertos: PuertoPanorama[];
}

const iso = (valor: Date | number | string | null | undefined): string | null => {
  const tiempo = valor === null || valor === undefined ? NaN : new Date(valor).getTime();
  return Number.isFinite(tiempo) ? new Date(tiempo).toISOString() : null;
};
const redondear = (valor: number, decimales = 1): number => Number(valor.toFixed(decimales));

/** Todo lo que el mapa necesita en una sola consulta: dónde está cada buque, cuándo llega y qué espera cada puerto. */
@Injectable()
export class PanoramaService {
  constructor(
    @InjectModel(Viaje.name) private readonly viajes: Model<Viaje>,
    @InjectModel(Puerto.name) private readonly puertos: Model<Puerto>,
    @InjectModel(Carga.name) private readonly cargas: Model<Carga>,
    @InjectModel(Incidente.name) private readonly incidentes: Model<Incidente>,
    private readonly redis: RedisService,
    private readonly geo: GeoService,
  ) {}

  async obtener(): Promise<Panorama> {
    const guardado = await this.redis.obtenerCacheGeo<Panorama>(CACHE_CLAVE);
    if (guardado) return guardado;
    const panorama = await this.calcular();
    await this.redis.guardarCacheGeo(CACHE_CLAVE, panorama, CACHE_SEGUNDOS);
    return panorama;
  }

  async calcular(ahora = Date.now()): Promise<Panorama> {
    const desde = new Date(ahora - DIAS_HISTORIA * 86_400_000);
    const poblar = (filtro: Record<string, unknown>) => this.viajes.find(filtro).populate('buqueId').populate('origenId').populate('destinoId');
    const [activos, terminados, puertos, puntos, vivas] = await Promise.all([
      poblar({ estado: { $ne: 'finalizado' } }).lean().exec(),
      poblar({ estado: 'finalizado', 'fechas.llegadaEstimada': { $gte: desde } }).sort({ 'fechas.llegadaEstimada': -1 }).limit(MAX_TERMINADOS).lean().exec(),
      this.puertos.find().lean().exec(),
      this.geo.listarPuntos(),
      this.redis.obtenerPosicionesBuques(),
    ]);
    const filas = [...activos, ...terminados] as unknown as ViajePoblado[];
    const ids = activos.map((viaje) => viaje._id);
    const [cargas, incidentes] = await Promise.all([
      this.cargas.find({ viajeId: { $in: ids } }).select('viajeId codigoContenedor tipo pesoToneladas clienteId').populate('clienteId', 'nombre').lean().exec(),
      this.incidentes.find({ viajeId: { $in: ids }, estado: { $ne: 'resuelto' } }).sort({ fecha: -1 }).lean().exec(),
    ]);
    const posicionViva = new Map(vivas.filter((item) => item['simulado'] !== true).map((item) => [String(item['viajeId']), item]));
    const viajes = filas.flatMap((fila) => {
      const id = String(fila._id);
      const vista = this.vistaViaje(fila, posicionViva.get(id), puntos, ahora);
      if (!vista) return [];
      const suyas = cargas.filter((carga) => String(carga.viajeId) === id);
      vista.carga.registradas = suyas.length;
      vista.carga.contenedores = Math.max(vista.carga.contenedores, suyas.length);
      vista.carga.muestra = suyas.slice(0, MUESTRA_CARGAS).map((carga) => ({ codigo: carga.codigoContenedor, tipo: carga.tipo, toneladas: carga.pesoToneladas }));
      vista.carga.clientes = [...new Set(suyas.flatMap((carga) => {
        const cliente = carga.clienteId as unknown as { nombre?: string } | null;
        return cliente?.nombre ? [cliente.nombre] : [];
      }))];
      vista.incidentes = incidentes.filter((incidente) => String(incidente.viajeId) === id).map((incidente) => ({
        id: String(incidente._id), tipo: incidente.tipo, gravedad: incidente.gravedad, descripcion: incidente.descripcion, fecha: iso(incidente.fecha),
      }));
      return [vista];
    });
    const vigentes = viajes.filter((viaje) => viaje.estado !== 'terminado');
    const contar = (cumple: (viaje: ViajePanorama) => boolean) => vigentes.filter(cumple).length;
    return {
      generado: new Date(ahora).toISOString(),
      resumen: {
        navegando: contar((v) => v.estado === 'navegando'), retrasados: contar((v) => v.estado === 'retrasado'), programados: contar((v) => v.estado === 'programado'),
        llegaranTarde: contar((v) => v.riesgo === 'tarde'), sinSenal: contar((v) => v.posicion.sinSenal), conIncidentes: contar((v) => v.incidentes.length > 0),
      },
      viajes,
      puertos: (puertos as unknown as PuertoPoblado[]).flatMap((puerto) => this.vistaPuerto(puerto, vigentes)),
    };
  }

  private vistaViaje(fila: ViajePoblado, viva: Record<string, unknown> | undefined, puntos: readonly PuntoGeoVista[], ahora: number): ViajePanorama | null {
    const [origen, destino] = [resumenPuerto(fila.origenId), resumenPuerto(fila.destinoId)];
    const [salida, llegadaPrevista] = [fila.fechas?.salida, fila.fechas?.llegadaEstimada].map((fecha) => new Date(fecha ?? NaN).getTime());
    if (!origen || !destino || !Number.isFinite(salida) || !Number.isFinite(llegadaPrevista)) return null;
    const ruta = rutaMaritima({ ...origen, nombre: `${origen.nombre} ${origen.ciudad}` }, { ...destino, nombre: `${destino.nombre} ${destino.ciudad}` });
    if (!ruta) return null;
    const seguimiento = seguir({
      estado: fila.estado, ruta, salida, llegadaPrevista, llegadaReal: fila.fechas?.llegadaReal ? new Date(fila.fechas.llegadaReal).getTime() : null,
      nudos: fila.velocidadNudos ?? 0, reporte: ultimoReporte(fila, viva),
    }, ahora);
    return {
      id: String(fila._id), codigo: fila.codigo,
      estado: fila.estado === 'retrasado' ? 'retrasado' : fila.estado === 'programado' ? 'programado' : fila.estado === 'finalizado' ? 'terminado' : 'navegando',
      buque: {
        id: String(fila.buqueId?._id ?? ''), nombre: fila.buqueId?.nombre ?? 'Buque por asignar', imo: fila.buqueId?.imo ?? '', tipo: fila.buqueId?.tipo ?? '',
        bandera: fila.buqueId?.bandera ?? '', capitan: fila.capitanAsignado || fila.buqueId?.capitan || '',
      },
      origen, destino, salida: new Date(salida).toISOString(), llegadaPrevista: new Date(llegadaPrevista).toISOString(), llegadaReal: iso(fila.fechas?.llegadaReal),
      ruta: { nombre: seguimiento.ruta.nombre, puntos: seguimiento.ruta.puntos, km: redondear(seguimiento.ruta.km) },
      posicion: {
        lng: redondear(seguimiento.coord[0], 5), lat: redondear(seguimiento.coord[1], 5), rumbo: Math.round(seguimiento.rumbo), origen: seguimiento.origen,
        reportada: iso(seguimiento.reportada), sinSenal: seguimiento.sinSenal, desvioKm: redondear(seguimiento.desvioKm), fueraDeRuta: seguimiento.desvioKm > margenDeRuta(ruta),
      },
      recorridoKm: redondear(seguimiento.recorridoKm), restanteKm: redondear(seguimiento.restanteKm), avance: redondear(seguimiento.avance, 4), nudos: redondear(seguimiento.nudos),
      llegadaCalculada: iso(seguimiento.llegadaCalculada), diferenciaHoras: seguimiento.diferenciaHoras === null ? null : redondear(seguimiento.diferenciaHoras), riesgo: seguimiento.riesgo,
      geocercas: fila.estado === 'finalizado' ? [] : puntos.filter((punto) => dentroDeGeocerca(seguimiento.coord, punto)).map(({ id, nombre, tipo }) => ({ id, nombre, tipo })),
      carga: { contenedores: fila.resumenCarga?.contenedores ?? 0, toneladas: fila.resumenCarga?.toneladas ?? 0, registradas: 0, clientes: [], muestra: [] },
      incidentes: [],
    };
  }

  private vistaPuerto(puerto: PuertoPoblado, viajes: readonly ViajePanorama[]): PuertoPanorama[] {
    const resumen = resumenPuerto(puerto);
    if (!resumen) return [];
    const fecha = (valor: string | null) => Date.parse(valor ?? '') || Infinity;
    return [{
      ...resumen, codigo: puerto.codigo ?? null,
      llegan: viajes.filter((viaje) => viaje.destino.id === resumen.id)
        .sort((a, b) => fecha(a.llegadaCalculada) - fecha(b.llegadaCalculada))
        .map((viaje) => ({ viajeId: viaje.id, codigo: viaje.codigo, buque: viaje.buque.nombre, desde: viaje.origen.ciudad, fecha: viaje.llegadaCalculada, riesgo: viaje.riesgo })),
      salen: viajes.filter((viaje) => viaje.origen.id === resumen.id && viaje.estado === 'programado')
        .sort((a, b) => fecha(a.salida) - fecha(b.salida))
        .map((viaje) => ({ viajeId: viaje.id, codigo: viaje.codigo, buque: viaje.buque.nombre, hacia: viaje.destino.ciudad, fecha: viaje.salida })),
    }];
  }
}

function resumenPuerto(puerto: PuertoPoblado | null | undefined): PuertoResumen | null {
  const [lng, lat] = puerto?.ubicacion?.coordinates ?? [];
  if (!puerto || !Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return { id: String(puerto._id), nombre: puerto.nombre, ciudad: puerto.ciudad, pais: puerto.pais, lng, lat };
}

/** El reporte más reciente entre el de Redis (en vivo) y el guardado en el viaje. Lo simulado no cuenta. */
function ultimoReporte(fila: ViajePoblado, viva?: Record<string, unknown>): { coord: Coordenada; hora: number | null } | null {
  const { lng, lat, actualizado } = viva ?? {};
  if (typeof lng === 'number' && typeof lat === 'number') return { coord: [lng, lat], hora: Date.parse(String(actualizado)) || null };
  const guardada = fila.ultimaPosicion;
  const [x, y] = guardada?.coordinates ?? [];
  if (!guardada || guardada.fuente === 'simulador' || guardada.fuente === 'inicial' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  // Sin hora propia vale la de la última modificación del viaje.
  const hora = new Date(guardada.timestamp ?? fila.updatedAt ?? NaN).getTime();
  return { coord: [x, y], hora: Number.isFinite(hora) ? hora : null };
}
