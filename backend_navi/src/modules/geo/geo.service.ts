import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { RedisService } from '../../redis/redis.service';
import {
  CreateGeoPuntoDto, ListarEventosQueryDto, PosicionBuqueDto, UpdateGeoPuntoDto,
} from './dto/geo.dto';
import { GeoEvento, GeoPunto, ImagenLugar, TipoEventoGeo, TipoPuntoGeo, ZonaGeo } from './geo.schemas';
import { CACHE_PUNTOS_GEO, PuertosGeoService } from './puertos-geo.service';
import { filtrarFlota } from './flota-filtro';
import { HistorialPosicionesService, type FiltroHistorial } from './historial-posiciones.service';

export interface PuntoGeoVista {
  id: string;
  nombre: string;
  codigo: string | null;
  tipo: TipoPuntoGeo;
  lat: number;
  lng: number;
  radioKm: number;
  notas: string | null;
  actualizado: string | null;
  /** Solo si el punto la tiene (campos opcionales: los puntos antiguos no los traen). */
  imagen?: ImagenLugar;
  zona?: number[][];
}

const zonaDe = (anillo: number[][]): ZonaGeo => ({ type: 'Polygon', coordinates: [anillo] });

const cachePuntos = CACHE_PUNTOS_GEO;
/** Gerencia puede marcar alertas y puntos de control; puertos y waypoints son de Administración. */
const tiposGerencia: readonly TipoPuntoGeo[] = ['alerta', 'control'];

/** Puntos de partida para una base vacía: los tres puertos de la operación y el paso del Canal de Panamá. */
const puntosIniciales: ReadonlyArray<Omit<GeoPunto, 'creadoPor' | 'actualizadoPor'>> = [
  { nombre: 'Puerto de Guayaquil', codigo: 'ECGYE', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [-79.91, -2.28] }, radioKm: 30, notas: 'Puerto de llegada de las rutas de referencia.' },
  { nombre: 'Shanghái · Yangshan', codigo: 'CNSHA', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [122.07, 30.62] }, radioKm: 40, notas: 'Origen de la ruta transpacífica.' },
  { nombre: 'PortMiami', codigo: 'USMIA', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [-80.17, 25.77] }, radioKm: 25, notas: 'Origen de la ruta por el Caribe.' },
  { nombre: 'Canal de Panamá', codigo: 'PABLB', tipo: 'control', ubicacion: { type: 'Point', coordinates: [-79.68, 9.08] }, radioKm: 60, notas: 'Paso entre el Caribe y el Pacífico.' },
];

@Injectable()
export class GeoService implements OnModuleInit {
  private readonly logger = new Logger(GeoService.name);

  constructor(
    @InjectModel(GeoPunto.name) private readonly puntos: Model<GeoPunto>,
    @InjectModel(GeoEvento.name) private readonly eventos: Model<GeoEvento>,
    private readonly redis: RedisService,
    private readonly puertosGeo: PuertosGeoService,
    private readonly historialPosiciones: HistorialPosicionesService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await Promise.all([this.puntos.init(), this.eventos.init()]);
      if ((await this.puntos.estimatedDocumentCount()) === 0) {
        await this.puntos.insertMany(puntosIniciales.map(punto => ({ ...punto, creadoPor: 'sistema' })));
        this.logger.log('Puntos geográficos iniciales creados.');
      }
      const enlazados = await this.puertosGeo.sincronizarTodos();
      if (enlazados) this.logger.log(`Puertos sincronizados con el mapa: ${enlazados}.`);
    } catch (error: unknown) {
      this.logger.warn(`No se pudieron preparar los puntos geográficos: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** Catálogo de puntos y geocercas, con caché en Redis (5 min) que se invalida en cada cambio. */
  async listarPuntos(): Promise<PuntoGeoVista[]> {
    const cached = await this.redis.obtenerCacheGeo<PuntoGeoVista[]>(cachePuntos);
    if (cached) return cached;
    const docs = await this.puntos.find().sort({ tipo: 1, nombre: 1 }).lean().exec();
    const vista = docs.map(vistaPunto);
    await this.redis.guardarCacheGeo(cachePuntos, vista);
    return vista;
  }

  /** Puntos a menos de `km` kilómetros, más cercanos primero (consulta $nearSphere sobre el índice 2dsphere). */
  async puntosCercanos(lat: number, lng: number, km: number): Promise<PuntoGeoVista[]> {
    const docs = await this.puntos.find({
      ubicacion: { $nearSphere: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: km * 1000 } },
    }).limit(50).lean().exec();
    return docs.map(vistaPunto);
  }

  async crearPunto(dto: CreateGeoPuntoDto, user: JwtPayload): Promise<PuntoGeoVista> {
    this.verificarTipo(user, dto.tipo);
    const doc = await this.puntos.create({
      nombre: dto.nombre,
      codigo: dto.codigo || undefined,
      tipo: dto.tipo,
      ubicacion: { type: 'Point', coordinates: [dto.lng, dto.lat] },
      radioKm: dto.radioKm ?? 0,
      notas: dto.notas || undefined,
      imagen: dto.imagen,
      zona: dto.zona ? zonaDe(dto.zona) : undefined,
      creadoPor: user.sub,
    });
    const vista = vistaPunto(doc.toObject());
    await this.cambio('punto_creado', user, vista, `Creó «${vista.nombre}» (${vista.tipo})`);
    return vista;
  }

  async actualizarPunto(id: string, dto: UpdateGeoPuntoDto, user: JwtPayload): Promise<PuntoGeoVista> {
    const actual = await this.buscar(id);
    this.verificarTipo(user, actual.tipo);
    if (dto.tipo) this.verificarTipo(user, dto.tipo);
    const cambios: Record<string, unknown> = { actualizadoPor: user.sub };
    for (const campo of ['nombre', 'tipo', 'radioKm'] as const) if (dto[campo] !== undefined) cambios[campo] = dto[campo];
    if (dto.codigo !== undefined) cambios['codigo'] = dto.codigo || undefined;
    if (dto.notas !== undefined) cambios['notas'] = dto.notas || undefined;
    if (dto.imagen !== undefined) cambios['imagen'] = dto.imagen || undefined;
    // `zona: null` borra el polígono y la geocerca vuelve a ser el círculo de radioKm.
    if (dto.zona !== undefined) cambios['zona'] = dto.zona ? zonaDe(dto.zona) : undefined;
    if (dto.lat !== undefined || dto.lng !== undefined) {
      const [lng, lat] = actual.ubicacion.coordinates;
      cambios['ubicacion'] = { type: 'Point', coordinates: [dto.lng ?? lng, dto.lat ?? lat] };
    }
    const doc = await this.puntos.findByIdAndUpdate(id, cambios, { new: true, runValidators: true }).lean().exec();
    if (!doc) throw new NotFoundException('Punto geográfico no encontrado');
    const vista = vistaPunto(doc);
    if (cambios['ubicacion'] && doc.tipo === 'puerto') {
      await this.puertosGeo.alMoverPuntoDePuerto(doc.codigo, [vista.lng, vista.lat]);
    }
    await this.cambio('punto_actualizado', user, vista, `Actualizó «${vista.nombre}»`);
    return vista;
  }

  async eliminarPunto(id: string, user: JwtPayload): Promise<void> {
    const actual = await this.buscar(id);
    await this.puntos.deleteOne({ _id: id }).exec();
    await this.cambio('punto_eliminado', user, vistaPunto(actual), `Eliminó «${actual.nombre}»`);
  }

  /**
   * Última posición conocida de cada viaje, tal como la dejó la telemetría o el simulador. Con `bbox` solo los
   * buques del encuadre; con `desde`, solo los que cambiaron después (sin filtros: toda la flota, como antes).
   */
  async flota(filtro: { bbox?: string; desde?: string } = {}): Promise<Array<Record<string, unknown>>> {
    const posiciones = await this.redis.obtenerPosicionesBuques();
    return filtro.bbox || filtro.desde ? filtrarFlota(posiciones, filtro) : posiciones;
  }

  async guardarPosicion(viajeId: string, dto: PosicionBuqueDto): Promise<Record<string, unknown>> {
    const posicion = { viajeId, ...dto, actualizado: new Date().toISOString() };
    await this.redis.guardarPosicionBuque(viajeId, posicion);
    await this.historialPosiciones.registrar(viajeId, dto);
    return posicion;
  }

  historialDeViaje(viajeId: string, filtro: FiltroHistorial) {
    return this.historialPosiciones.historial(viajeId, filtro);
  }

  async listarEventos(filtros: ListarEventosQueryDto = {}) {
    const consulta: Record<string, unknown> = {};
    const tipos = filtros.tipos?.split(',').filter(Boolean);
    if (tipos?.length) consulta['tipo'] = { $in: tipos };
    if (filtros.viajeId) consulta['viajeId'] = filtros.viajeId;
    if (filtros.desde) consulta['createdAt'] = { $gte: new Date(filtros.desde) };
    const limite = Math.max(1, Math.min(200, filtros.limite ?? 50));
    const docs = await this.eventos.find(consulta).sort({ createdAt: -1 }).limit(limite).lean().exec();
    return docs.map(vistaEvento);
  }

  private async buscar(id: string) {
    if (!isValidObjectId(id)) throw new NotFoundException('Punto geográfico no encontrado');
    const doc = await this.puntos.findById(id).lean().exec();
    if (!doc) throw new NotFoundException('Punto geográfico no encontrado');
    return doc;
  }

  private verificarTipo(user: JwtPayload, tipo: TipoPuntoGeo): void {
    if (user.rol === RolUsuario.GERENTE && !tiposGerencia.includes(tipo)) {
      throw new ForbiddenException('Gerencia puede crear y mover alertas y puntos de control; los puertos y waypoints los gestiona Administración.');
    }
  }

  /** Invalida la caché, deja el evento en la auditoría geográfica (Mongo) y en la auditoría general (Redis). */
  private async cambio(tipo: TipoEventoGeo, user: JwtPayload, punto: PuntoGeoVista, detalle: string): Promise<void> {
    await this.redis.invalidarCacheGeo(cachePuntos);
    await this.eventos.create({
      tipo, detalle, puntoId: punto.id, usuarioId: user.sub, usuarioNombre: user.nombre,
      ubicacion: { type: 'Point', coordinates: [punto.lng, punto.lat] },
    });
    await this.redis.registrarAuditoria({ usuarioId: user.sub, accion: tipo, entidad: 'geo_puntos', detalle });
  }
}

type PuntoPlano = GeoPunto & { _id: unknown; updatedAt?: Date };
type EventoPlano = GeoEvento & { _id: unknown; createdAt?: Date };

export function vistaPunto(doc: PuntoPlano): PuntoGeoVista {
  const [lng, lat] = doc.ubicacion.coordinates;
  return {
    id: String(doc._id),
    nombre: doc.nombre,
    codigo: doc.codigo ?? null,
    tipo: doc.tipo,
    lat,
    lng,
    radioKm: doc.radioKm ?? 0,
    notas: doc.notas ?? null,
    actualizado: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    ...(doc.imagen ? { imagen: doc.imagen } : {}),
    ...(doc.zona?.coordinates?.[0]?.length ? { zona: doc.zona.coordinates[0] } : {}),
  };
}

function vistaEvento(doc: EventoPlano) {
  const [lng, lat] = doc.ubicacion?.coordinates ?? [null, null];
  return {
    id: String(doc._id),
    tipo: doc.tipo,
    detalle: doc.detalle ?? null,
    puntoId: doc.puntoId ?? null,
    viajeId: doc.viajeId ?? null,
    lat,
    lng,
    usuario: doc.usuarioNombre ?? doc.usuarioId,
    fecha: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}
