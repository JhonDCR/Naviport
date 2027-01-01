import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import {
  Buque,
  BuqueDocument,
  Carga,
  CargaDocument,
  Notificacion,
  NotificacionDocument,
  Puerto,
  PuertoDocument,
  Usuario,
  UsuarioDocument,
  Viaje,
  ViajeDocument,
  type FuentePosicion,
  type PosicionViaje,
} from '../../database/schemas';
import { RolUsuario } from '../../common/enums/rol.enum';
import { JwtPayload } from '../../common/interfaces/api-response.interface';
import { RedisService } from '../../redis/redis.service';
import {
  AddEventoTimelineDto,
  CreateCargaDto,
  CreateViajeDto,
  UpdateCargaDto,
  UpdateEstadoViajeDto,
  UpdateEventoTimelineDto,
  UpdateViajeDto,
} from './dto/tracking.dto';

interface PopulatedViaje {
  _id: Types.ObjectId;
  codigo: string;
  buqueId?: {
    _id?: Types.ObjectId;
    nombre: string;
    imo?: string;
    bandera?: string;
    capitan?: string;
  };
  origenId?: {
    _id?: Types.ObjectId;
    ciudad: string;
    nombre: string;
    pais: string;
    ubicacion?: { type: string; coordinates: [number, number] };
  };
  destinoId?: {
    _id?: Types.ObjectId;
    ciudad: string;
    nombre: string;
    pais: string;
    ubicacion?: { type: string; coordinates: [number, number] };
  };
  fechas: {
    salida: Date;
    llegadaEstimada: Date;
    llegadaReal?: Date;
  };
  estado: string;
  velocidadNudos?: number;
  capitanAsignado?: string;
  ultimaPosicion?: {
    type: string;
    coordinates: [number, number];
  };
}

@Injectable()
export class TrackingService {
  constructor(
    @InjectModel(Carga.name)
    private readonly cargaModel: Model<CargaDocument>,
    @InjectModel(Viaje.name)
    private readonly viajeModel: Model<ViajeDocument>,
    @InjectModel(Buque.name)
    private readonly buqueModel: Model<BuqueDocument>,
    @InjectModel(Puerto.name)
    private readonly puertoModel: Model<PuertoDocument>,
    @InjectModel(Usuario.name)
    private readonly usuarioModel: Model<UsuarioDocument>,
    @InjectModel(Notificacion.name)
    private readonly notificacionModel: Model<NotificacionDocument>,
    private readonly redisService: RedisService,
  ) {}

  async obtenerMisCargas(
    user: JwtPayload,
    estadoFiltro?: string,
    busqueda?: string,
  ) {
    const query: Record<string, unknown> = {};
    if (user.rol === RolUsuario.CLIENTE && isValidObjectId(user.sub)) {
      query.clienteId = new Types.ObjectId(user.sub);
    }

    const cargas = await this.cargaModel
      .find(query)
      .populate({
        path: 'viajeId',
        populate: [
          { path: 'buqueId', model: this.buqueModel },
          { path: 'origenId', model: this.puertoModel },
          { path: 'destinoId', model: this.puertoModel },
        ],
      })
      .lean()
      .exec();

    let resultado = cargas.map((c) => {
      const viajePop = c.viajeId as unknown as PopulatedViaje | null;
      const salida = viajePop?.fechas?.salida
        ? new Date(viajePop.fechas.salida)
        : new Date();
      const llegadaEstimada = viajePop?.fechas?.llegadaEstimada
        ? new Date(viajePop.fechas.llegadaEstimada)
        : new Date();
      const diffMs = llegadaEstimada.getTime() - Date.now();
      const diasRestantes = Math.max(
        0,
        Math.ceil(diffMs / (1000 * 60 * 60 * 24)),
      );

      const duracionTotal = Math.max(
        1,
        llegadaEstimada.getTime() - salida.getTime(),
      );
      const transcurrido = Math.max(0, Date.now() - salida.getTime());
      const progreso =
        viajePop?.estado === 'finalizado'
          ? 1
          : Number(Math.min(0.95, transcurrido / duracionTotal).toFixed(2));

      const origenStr = viajePop?.origenId
        ? `${viajePop.origenId.ciudad} (${viajePop.origenId.nombre} - ${viajePop.origenId.pais})`
        : 'N/A';
      const destinoStr = viajePop?.destinoId
        ? `${viajePop.destinoId.ciudad} (${viajePop.destinoId.nombre} - ${viajePop.destinoId.pais})`
        : 'N/A';

      return {
        id: String(c._id),
        codigoContenedor: c.codigoContenedor,
        tipo: c.tipo,
        pesoToneladas: c.pesoToneladas,
        viaje: {
          id: viajePop?._id ? String(viajePop._id) : null,
          codigo: viajePop?.codigo ?? 'N/A',
          buque: viajePop?.buqueId?.nombre ?? 'N/A',
          origen: origenStr,
          destino: destinoStr,
          salida: viajePop?.fechas?.salida ?? null,
          llegadaEstimada: viajePop?.fechas?.llegadaEstimada ?? null,
          estado: viajePop?.estado ?? 'en_ruta',
          diasRestantes,
          progreso,
          ultimaPosicion: viajePop?.ultimaPosicion ?? null,
        },
      };
    });

    if (estadoFiltro === 'completados') {
      resultado = resultado.filter((item) => item.viaje.estado === 'finalizado');
    } else if (estadoFiltro === 'en_curso') {
      resultado = resultado.filter((item) => item.viaje.estado !== 'finalizado');
    }

    if (busqueda && busqueda.trim().length > 0) {
      const term = busqueda.trim().toLowerCase();
      resultado = resultado.filter(
        (item) =>
          item.codigoContenedor.toLowerCase().includes(term) ||
          item.viaje.codigo.toLowerCase().includes(term) ||
          item.viaje.buque.toLowerCase().includes(term) ||
          item.viaje.origen.toLowerCase().includes(term) ||
          item.viaje.destino.toLowerCase().includes(term),
      );
    }

    return resultado;
  }

  async obtenerResumenCliente(user: JwtPayload) {
    const todas = await this.obtenerMisCargas(user);
    const enCurso = todas.filter((c) => c.viaje.estado !== 'finalizado');
    const completados = todas.filter((c) => c.viaje.estado === 'finalizado');
    const toneladasTotales = Number(
      todas.reduce((acc, c) => acc + c.pesoToneladas, 0).toFixed(2),
    );
    const proximoArriboDias =
      enCurso.length > 0
        ? Math.min(...enCurso.map((c) => c.viaje.diasRestantes))
        : 0;

    return {
      totalContenedores: todas.length,
      enCurso: enCurso.length,
      completados: completados.length,
      toneladasTotales,
      proximoArriboDias,
      cargaDestacada: enCurso[0] ?? todas[0] ?? null,
    };
  }

  private destinatariosNotificacion(user: JwtPayload): Record<string, unknown>[] {
    const filtros: Record<string, unknown>[] = [
      { usuarioId: null, rolDestino: user.rol },
    ];
    if (isValidObjectId(user.sub)) {
      filtros.push({ usuarioId: new Types.ObjectId(user.sub) });
    }
    return filtros;
  }

  async obtenerNotificacionesCliente(user: JwtPayload) {
    const leidasIds = new Set(
      await this.redisService.obtenerNotificacionesLeidas(user.sub),
    );

    const filtrosNotif = this.destinatariosNotificacion(user);

    const persistidas = (await this.notificacionModel
      .find({ $or: filtrosNotif })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
      .exec()) as unknown as Array<{
      _id: Types.ObjectId;
      tipo: string;
      titulo: string;
      mensaje: string;
      codigoContenedor?: string;
      referenciaId?: string;
      leida: boolean;
      createdAt?: Date;
    }>;

    const notificaciones: Array<{
      id: string;
      tipo: string;
      titulo: string;
      mensaje: string;
      codigoContenedor: string | null;
      /** Registro del que trata el aviso (cotización, consulta…), para abrirlo desde la lista. */
      referenciaId: string | null;
      fecha: Date;
      leida: boolean;
    }> = persistidas.map((n) => ({
      id: String(n._id),
      tipo: n.tipo,
      titulo: n.titulo,
      mensaje: n.mensaje,
      codigoContenedor: n.codigoContenedor ?? null,
      referenciaId: n.referenciaId ?? null,
      fecha: n.createdAt ?? new Date(),
      leida: Boolean(n.leida) || leidasIds.has(String(n._id)),
    }));
    // Los avisos calculados completan a los guardados: si ya hay uno de lo mismo, no se repite.
    const yaAvisado = (tipo: string, codigo: string, titulo?: string) =>
      persistidas.some(
        (n) =>
          n.tipo === tipo &&
          n.codigoContenedor === codigo &&
          (titulo === undefined || n.titulo === titulo),
      );
    const ahora = Date.now();
    const dia = 24 * 60 * 60 * 1000;

    if (user.rol === RolUsuario.CLIENTE || user.rol === RolUsuario.ADMIN) {
      const query: Record<string, unknown> = {};
      if (user.rol === RolUsuario.CLIENTE && isValidObjectId(user.sub)) {
        query.clienteId = new Types.ObjectId(user.sub);
      }

      const cargas = await this.cargaModel
        .find(query)
        .populate({
          path: 'viajeId',
          populate: [
            { path: 'buqueId', model: this.buqueModel },
            { path: 'origenId', model: this.puertoModel },
            { path: 'destinoId', model: this.puertoModel },
          ],
        })
        .lean()
        .exec();

      for (const c of cargas) {
        const viajePop = c.viajeId as unknown as PopulatedViaje | null;
        const llegada = viajePop?.fechas?.llegadaEstimada
          ? new Date(viajePop.fechas.llegadaEstimada).getTime()
          : null;
        if (viajePop?.estado === 'retrasado') {
          const id = `notif-retraso-${String(c._id)}`;
          if (!yaAvisado('retraso', c.codigoContenedor)) {
            notificaciones.push({
              id,
              tipo: 'retraso',
              titulo: `Viaje retrasado (${viajePop.codigo})`,
              mensaje: `El contenedor ${c.codigoContenedor} en el buque ${viajePop.buqueId?.nombre ?? 'asignado'} registra retraso en ruta.`,
              codigoContenedor: c.codigoContenedor,
              referenciaId: null,
              // El día en que debía llegar; si aún no pasa, hoy.
              fecha: new Date(Math.min(ahora, llegada ?? ahora)),
              leida: leidasIds.has(id),
            });
          }
        } else if (
          viajePop &&
          viajePop.estado !== 'finalizado' &&
          llegada !== null &&
          llegada > ahora
        ) {
          const diffDias = Math.ceil((llegada - ahora) / dia);
          if (
            diffDias <= 7 &&
            !yaAvisado('arribo_proximo', c.codigoContenedor)
          ) {
            const id = `notif-arribo-${String(c._id)}`;
            notificaciones.push({
              id,
              tipo: 'arribo_proximo',
              titulo: `Arribo estimado en ${diffDias} ${diffDias === 1 ? 'día' : 'días'}`,
              mensaje: `Tu contenedor ${c.codigoContenedor} llegará pronto a ${viajePop.destinoId?.ciudad ?? 'puerto de destino'}.`,
              codigoContenedor: c.codigoContenedor,
              referenciaId: null,
              // Se avisa siete días antes de la llegada.
              fecha: new Date(Math.min(ahora, llegada - 7 * dia)),
              leida: leidasIds.has(id),
            });
          }
        }

        const eventosCompletados = c.historialEventos.filter(
          (ev) => ev.completado !== false,
        );
        const ultimoEvento =
          eventosCompletados[eventosCompletados.length - 1] ??
          c.historialEventos[0];

        const tituloEvento = `${c.codigoContenedor}: ${ultimoEvento?.estado}`;
        if (
          ultimoEvento &&
          !yaAvisado('evento_timeline', c.codigoContenedor, tituloEvento)
        ) {
          const id = `notif-ev-${String(c._id)}`;
          notificaciones.push({
            id,
            tipo: 'evento_timeline',
            titulo: tituloEvento,
            mensaje: `Ubicación registrada: ${ultimoEvento.ubicacion}`,
            codigoContenedor: c.codigoContenedor,
            referenciaId: null,
            fecha: ultimoEvento.fecha,
            leida: leidasIds.has(id),
          });
        }
      }
    }

    return notificaciones.sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
    );
  }

  async marcarNotificacionLeida(user: JwtPayload, notificacionId: string) {
    if (isValidObjectId(notificacionId)) {
      const aviso = await this.notificacionModel
        .findOne({ _id: notificacionId, $or: this.destinatariosNotificacion(user) })
        .lean()
        .exec();
      if (!aviso) throw new NotFoundException('Notificación no encontrada');

      if (aviso.usuarioId && String(aviso.usuarioId) === user.sub) {
        await this.notificacionModel
          .updateOne({ _id: notificacionId, usuarioId: aviso.usuarioId }, { leida: true, fechaLectura: new Date() })
          .exec();
      }
    } else {
      const avisos = await this.obtenerNotificacionesCliente(user);
      if (!avisos.some((aviso) => aviso.id === notificacionId)) {
        throw new NotFoundException('Notificación no encontrada');
      }
    }
    await this.redisService.marcarNotificacionLeida(user.sub, notificacionId);
    return {
      id: notificacionId,
      leida: true,
    };
  }

  async marcarTodasNotificacionesLeidas(user: JwtPayload) {
    const notificaciones = await this.obtenerNotificacionesCliente(user);
    const ids = notificaciones.map((n) => n.id);
    await this.redisService.marcarTodasNotificacionesLeidas(user.sub, ids);

    if (isValidObjectId(user.sub)) {
      await this.notificacionModel
        .updateMany(
          { usuarioId: new Types.ObjectId(user.sub), _id: { $in: ids.filter((id) => isValidObjectId(id)) }, leida: false },
          { leida: true, fechaLectura: new Date() },
        )
        .exec();
    }

    return {
      totalMarcadas: ids.length,
    };
  }

  private async buscarCargaDocumento(idOrCodigo: string) {
    let carga: CargaDocument | null = null;

    if (isValidObjectId(idOrCodigo)) {
      carga = await this.cargaModel.findById(idOrCodigo).exec();
    }

    if (!carga) {
      const normalized = idOrCodigo.startsWith('#')
        ? idOrCodigo
        : `#${idOrCodigo}`;
      carga = await this.cargaModel
        .findOne({
          codigoContenedor: { $in: [idOrCodigo, normalized] },
        })
        .exec();
    }

    if (!carga) {
      throw new NotFoundException('Contenedor o carga no encontrada');
    }

    return carga;
  }

  private verificarAccesoCliente(carga: Carga, user?: JwtPayload): void {
    if (
      user &&
      user.rol === RolUsuario.CLIENTE &&
      String(carga.clienteId) !== user.sub
    ) {
      throw new ForbiddenException(
        'No tienes permiso para consultar contenedores de otro cliente',
      );
    }
  }

  async obtenerDetalleCarga(idOrCodigo: string, user?: JwtPayload) {
    const cargaDoc = await this.buscarCargaDocumento(idOrCodigo);
    this.verificarAccesoCliente(cargaDoc, user);

    const cargaPop = await this.cargaModel
      .findById(cargaDoc._id)
      .populate({
        path: 'viajeId',
        populate: [
          { path: 'buqueId', model: this.buqueModel },
          { path: 'origenId', model: this.puertoModel },
          { path: 'destinoId', model: this.puertoModel },
        ],
      })
      .lean()
      .exec();

    if (!cargaPop) {
      throw new NotFoundException('Contenedor o carga no encontrada');
    }

    const viajePop = cargaPop.viajeId as unknown as PopulatedViaje | null;
    const llegadaEstimada = viajePop?.fechas?.llegadaEstimada
      ? new Date(viajePop.fechas.llegadaEstimada)
      : new Date();
    const diffMs = llegadaEstimada.getTime() - Date.now();
    const diasRestantes = Math.max(
      0,
      Math.ceil(diffMs / (1000 * 60 * 60 * 24)),
    );

    return {
      id: String(cargaPop._id),
      codigoContenedor: cargaPop.codigoContenedor,
      tipo: cargaPop.tipo,
      pesoToneladas: cargaPop.pesoToneladas,
      numeroPrecinto: cargaPop.numeroPrecinto ?? null,
      valorFleteUSD: cargaPop.valorFleteUSD ?? 0,
      cotizacionId: cargaPop.cotizacionId ?? null,
      manifiestoAduanero: cargaPop.manifiestoAduanero ?? null,
      clienteId: String(cargaPop.clienteId),
      viaje: viajePop
        ? {
            id: String(viajePop._id),
            codigo: viajePop.codigo,
            buque: viajePop.buqueId?.nombre ?? 'N/A',
            imo: viajePop.buqueId?.imo ?? null,
            capitan:
              viajePop.capitanAsignado ??
              viajePop.buqueId?.capitan ??
              'Sin asignar',
            velocidadNudos: viajePop.velocidadNudos ?? 0,
            origen: viajePop.origenId
              ? `${viajePop.origenId.ciudad} (${viajePop.origenId.nombre} - ${viajePop.origenId.pais})`
              : 'N/A',
            destino: viajePop.destinoId
              ? `${viajePop.destinoId.ciudad} (${viajePop.destinoId.nombre} - ${viajePop.destinoId.pais})`
              : 'N/A',
            // [longitud, latitud], para dibujar la ruta en el mapa.
            origenPunto: viajePop.origenId?.ubicacion?.coordinates ?? null,
            destinoPunto: viajePop.destinoId?.ubicacion?.coordinates ?? null,
            fechas: viajePop.fechas,
            estado: viajePop.estado,
            diasRestantes,
            ultimaPosicion: viajePop.ultimaPosicion ?? null,
          }
        : null,
      eventos: cargaPop.historialEventos.map((ev) => ({
        estado: ev.estado,
        fecha: ev.fecha,
        ubicacion: ev.ubicacion,
        descripcion: ev.descripcion ?? null,
        completado: ev.completado ?? true,
      })),
    };
  }

  async obtenerTimeline(idOrCodigo: string, user?: JwtPayload) {
    const carga = await this.buscarCargaDocumento(idOrCodigo);
    this.verificarAccesoCliente(carga, user);

    return {
      codigoContenedor: carga.codigoContenedor,
      eventos: carga.historialEventos.map((ev) => ({
        estado: ev.estado,
        fecha: ev.fecha,
        ubicacion: ev.ubicacion,
        descripcion: ev.descripcion ?? null,
        completado: ev.completado ?? true,
      })),
    };
  }

  async obtenerManifiestoCarga(idOrCodigo: string, user?: JwtPayload) {
    const detalle = await this.obtenerDetalleCarga(idOrCodigo, user);
    const cliente = isValidObjectId(detalle.clienteId)
      ? await this.usuarioModel
          .findById(detalle.clienteId)
          .select('-password_hash')
          .lean()
          .exec()
      : null;

    const numeroDocumento =
      detalle.manifiestoAduanero?.numeroDocumento ??
      `BL-${detalle.codigoContenedor.replace('#', '')}-${new Date().getFullYear()}`;

    return {
      numeroDocumento,
      fechaEmision:
        detalle.manifiestoAduanero?.fechaEmision ?? new Date().toISOString(),
      partidaArancelaria:
        detalle.manifiestoAduanero?.partidaArancelaria ?? 'N/A',
      estadoAduana: detalle.manifiestoAduanero?.estadoAduana ?? 'pendiente',
      consignatario: {
        nombre: cliente?.nombre ?? 'N/A',
        empresa: cliente?.detallesPerfil?.empresa ?? cliente?.nombre ?? 'N/A',
        ruc: cliente?.detallesPerfil?.ruc ?? 'N/A',
        direccionLegal: cliente?.detallesPerfil?.direccionLegal ?? 'N/A',
      },
      contenedor: {
        codigo: detalle.codigoContenedor,
        tipo: detalle.tipo,
        pesoToneladas: detalle.pesoToneladas,
        numeroPrecinto: detalle.numeroPrecinto ?? 'N/A',
        valorFleteUSD: detalle.valorFleteUSD,
      },
      embarque: detalle.viaje,
      eventos: detalle.eventos,
    };
  }

  async listarTodasCargas(filtros?: {
    viajeId?: string;
    clienteId?: string;
    q?: string;
  }) {
    const query: Record<string, unknown> = {};
    if (filtros?.viajeId && isValidObjectId(filtros.viajeId)) {
      query.viajeId = new Types.ObjectId(filtros.viajeId);
    }
    if (filtros?.clienteId && isValidObjectId(filtros.clienteId)) {
      query.clienteId = new Types.ObjectId(filtros.clienteId);
    }

    const cargas = await this.cargaModel
      .find(query)
      .populate('clienteId', '-password_hash')
      .populate({
        path: 'viajeId',
        populate: [
          { path: 'buqueId', model: this.buqueModel },
          { path: 'origenId', model: this.puertoModel },
          { path: 'destinoId', model: this.puertoModel },
        ],
      })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    if (filtros?.q && filtros.q.trim().length > 0) {
      const term = filtros.q.trim().toLowerCase();
      return cargas.filter((c) => {
        const viaje = c.viajeId as unknown as PopulatedViaje | null;
        return (
          c.codigoContenedor.toLowerCase().includes(term) ||
          (viaje?.codigo ?? '').toLowerCase().includes(term) ||
          (viaje?.buqueId?.nombre ?? '').toLowerCase().includes(term)
        );
      });
    }

    return cargas;
  }

  private esErrorClaveDuplicada(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 11000
    );
  }

  async crearCarga(dto: CreateCargaDto) {
    const codigoNormalizado = dto.codigoContenedor.startsWith('#')
      ? dto.codigoContenedor.trim()
      : `#${dto.codigoContenedor.trim()}`;

    const existente = await this.cargaModel
      .findOne({ codigoContenedor: codigoNormalizado })
      .lean()
      .exec();
    if (existente) {
      throw new ConflictException(
        `Ya existe un contenedor registrado con el código ${codigoNormalizado}`,
      );
    }

    const cliente = await this.usuarioModel
      .findById(dto.clienteId)
      .lean()
      .exec();
    if (!cliente) {
      throw new NotFoundException('El cliente especificado no existe');
    }

    const viaje = await this.viajeModel.findById(dto.viajeId).exec();
    if (!viaje) {
      throw new NotFoundException('El viaje marítimo especificado no existe');
    }

    const numeroDoc = `BL-${codigoNormalizado.replace('#', '')}-${new Date().getFullYear()}`;
    let nuevaCarga: CargaDocument;
    try {
      nuevaCarga = await this.cargaModel.create({
        viajeId: new Types.ObjectId(dto.viajeId),
        clienteId: new Types.ObjectId(dto.clienteId),
        codigoContenedor: codigoNormalizado,
        tipo: dto.tipo,
        pesoToneladas: dto.pesoToneladas,
        numeroPrecinto: dto.numeroPrecinto?.trim() || undefined,
        valorFleteUSD: dto.valorFleteUSD ?? 0,
        ...(dto.cotizacionId?.trim()
          ? { cotizacionId: dto.cotizacionId.trim() }
          : {}),
        manifiestoAduanero: {
          numeroDocumento: numeroDoc,
          fechaEmision: new Date(),
          partidaArancelaria: dto.partidaArancelaria?.trim() || 'N/A',
          estadoAduana: 'declarado',
        },
        historialEventos: [
          {
            estado: 'Registrado en terminal de origen',
            fecha: new Date(),
            ubicacion: dto.ubicacionInicial ?? 'Puerto de Origen',
            descripcion: `Contenedor ${codigoNormalizado} ingresado y manifestado en terminal.`,
            completado: true,
          },
        ],
      });
    } catch (error) {
      if (this.esErrorClaveDuplicada(error)) {
        throw new ConflictException(
          `Ya existe un contenedor registrado con el código ${codigoNormalizado}`,
        );
      }
      throw error;
    }

    viaje.resumenCarga = {
      contenedores: (viaje.resumenCarga?.contenedores ?? 0) + 1,
      toneladas: Number(
        ((viaje.resumenCarga?.toneladas ?? 0) + dto.pesoToneladas).toFixed(2),
      ),
    };
    await viaje.save();
    await this.redisService.invalidarKpiResumen();

    return nuevaCarga;
  }

  private ajustarResumenCarga(
    viaje: ViajeDocument,
    deltaContenedores: number,
    deltaToneladas: number,
  ): void {
    const contenedores = Math.max(
      0,
      (viaje.resumenCarga?.contenedores ?? 0) + deltaContenedores,
    );
    const toneladas = Math.max(
      0,
      Number(((viaje.resumenCarga?.toneladas ?? 0) + deltaToneladas).toFixed(2)),
    );
    viaje.resumenCarga = { contenedores, toneladas };
  }

  async actualizarCarga(idOrCodigo: string, dto: UpdateCargaDto) {
    const carga = await this.buscarCargaDocumento(idOrCodigo);

    if (dto.codigoContenedor !== undefined) {
      const codigoNormalizado = dto.codigoContenedor.trim().startsWith('#')
        ? dto.codigoContenedor.trim()
        : `#${dto.codigoContenedor.trim()}`;

      if (codigoNormalizado !== carga.codigoContenedor) {
        const duplicada = await this.cargaModel
          .findOne({
            codigoContenedor: codigoNormalizado,
            _id: { $ne: carga._id },
          })
          .lean()
          .exec();
        if (duplicada) {
          throw new ConflictException(
            `Ya existe un contenedor registrado con el código ${codigoNormalizado}`,
          );
        }
        carga.codigoContenedor = codigoNormalizado;
      }
    }

    const oldViajeId = String(carga.viajeId);
    const oldPeso = carga.pesoToneladas;
    const newViajeId = dto.viajeId ?? oldViajeId;
    const newPeso = dto.pesoToneladas ?? oldPeso;

    if (newViajeId !== oldViajeId) {
      const nuevoViaje = await this.viajeModel.findById(newViajeId).exec();
      if (!nuevoViaje) {
        throw new NotFoundException('El viaje marítimo especificado no existe');
      }

      const viejoViaje = await this.viajeModel.findById(oldViajeId).exec();
      if (viejoViaje) {
        this.ajustarResumenCarga(viejoViaje, -1, -oldPeso);
        await viejoViaje.save();
      }

      this.ajustarResumenCarga(nuevoViaje, 1, newPeso);
      await nuevoViaje.save();
      carga.viajeId = new Types.ObjectId(newViajeId);
    } else if (newPeso !== oldPeso) {
      const viajeActual = await this.viajeModel.findById(oldViajeId).exec();
      if (viajeActual) {
        this.ajustarResumenCarga(viajeActual, 0, newPeso - oldPeso);
        await viajeActual.save();
      }
    }

    if (dto.clienteId !== undefined) {
      if (dto.clienteId !== String(carga.clienteId)) {
        const cliente = await this.usuarioModel
          .findById(dto.clienteId)
          .lean()
          .exec();
        if (!cliente) {
          throw new NotFoundException('El cliente especificado no existe');
        }
      }
      carga.clienteId = new Types.ObjectId(dto.clienteId);
    }
    if (dto.tipo !== undefined) {
      carga.tipo = dto.tipo;
    }
    if (dto.pesoToneladas !== undefined) {
      carga.pesoToneladas = dto.pesoToneladas;
    }
    if (dto.numeroPrecinto !== undefined) {
      carga.numeroPrecinto = dto.numeroPrecinto.trim();
    }
    if (dto.valorFleteUSD !== undefined) {
      carga.valorFleteUSD = dto.valorFleteUSD;
    }
    if (dto.cotizacionId !== undefined) {
      carga.cotizacionId = dto.cotizacionId.trim();
    }
    if (dto.partidaArancelaria !== undefined || dto.estadoAduana !== undefined) {
      const numeroDoc =
        carga.manifiestoAduanero?.numeroDocumento ??
        `BL-${carga.codigoContenedor.replace('#', '')}-${new Date().getFullYear()}`;
      carga.manifiestoAduanero = {
        numeroDocumento: numeroDoc,
        fechaEmision: carga.manifiestoAduanero?.fechaEmision ?? new Date(),
        partidaArancelaria:
          dto.partidaArancelaria !== undefined
            ? dto.partidaArancelaria.trim()
            : (carga.manifiestoAduanero?.partidaArancelaria ?? 'N/A'),
        estadoAduana:
          dto.estadoAduana ??
          carga.manifiestoAduanero?.estadoAduana ??
          'declarado',
      };
    }

    try {
      await carga.save();
    } catch (error) {
      if (this.esErrorClaveDuplicada(error)) {
        throw new ConflictException(
          `Ya existe un contenedor registrado con el código ${carga.codigoContenedor}`,
        );
      }
      throw error;
    }
    await this.redisService.invalidarKpiResumen();

    return carga;
  }

  async eliminarCarga(idOrCodigo: string) {
    const carga = await this.buscarCargaDocumento(idOrCodigo);

    const viaje = await this.viajeModel.findById(carga.viajeId).exec();
    if (viaje) {
      this.ajustarResumenCarga(viaje, -1, -carga.pesoToneladas);
      await viaje.save();
    }

    await this.cargaModel.findByIdAndDelete(carga._id).exec();
    await this.redisService.invalidarKpiResumen();

    return {
      eliminado: true,
      id: String(carga._id),
      codigoContenedor: carga.codigoContenedor,
    };
  }

  async actualizarEventoTimeline(
    idOrCodigo: string,
    idxParam: number | string,
    dto: UpdateEventoTimelineDto,
  ) {
    const carga = await this.buscarCargaDocumento(idOrCodigo);
    const idx =
      typeof idxParam === 'number'
        ? idxParam
        : /^\d+$/.test(idxParam.trim())
          ? Number(idxParam.trim())
          : -1;

    if (
      !Number.isInteger(idx) ||
      idx < 0 ||
      idx >= carga.historialEventos.length
    ) {
      throw new BadRequestException(
        'Índice de evento del timeline inválido o fuera de rango',
      );
    }

    const evento = carga.historialEventos[idx];
    if (dto.estado !== undefined) {
      evento.estado = dto.estado.trim();
    }
    if (dto.ubicacion !== undefined) {
      evento.ubicacion = dto.ubicacion.trim();
    }
    if (dto.descripcion !== undefined) {
      evento.descripcion = dto.descripcion.trim();
    }
    if (dto.fecha !== undefined) {
      evento.fecha = new Date(dto.fecha);
    }
    if (dto.completado !== undefined) {
      evento.completado = dto.completado;
    }

    if (typeof carga.markModified === 'function') {
      carga.markModified('historialEventos');
    }
    await carga.save();

    return carga;
  }

  async agregarEventoTimeline(
    idOrCodigo: string,
    dto: AddEventoTimelineDto,
    operadorId?: string,
  ) {
    const carga = await this.buscarCargaDocumento(idOrCodigo);

    carga.historialEventos.push({
      estado: dto.estado.trim(),
      ubicacion: dto.ubicacion.trim(),
      descripcion: dto.descripcion?.trim(),
      registradoPor:
        operadorId && isValidObjectId(operadorId)
          ? new Types.ObjectId(operadorId)
          : undefined,
      fecha: dto.fecha ? new Date(dto.fecha) : new Date(),
      completado: dto.completado ?? true,
    });

    await carga.save();

    await this.notificacionModel.create({
      usuarioId: carga.clienteId,
      tipo: 'evento_timeline',
      titulo: `${carga.codigoContenedor}: ${dto.estado.trim()}`,
      mensaje: `Ubicación registrada: ${dto.ubicacion.trim()}`,
      codigoContenedor: carga.codigoContenedor,
      referenciaId: String(carga._id),
      leida: false,
    });

    return {
      codigoContenedor: carga.codigoContenedor,
      eventos: carga.historialEventos,
    };
  }

  private async notificarRetrasoAClientes(
    viajeId: Types.ObjectId,
    codigoViaje: string,
  ): Promise<void> {
    const cargas = await this.cargaModel
      .find({ viajeId })
      .select('clienteId codigoContenedor')
      .lean()
      .exec();

    if (cargas.length === 0) return;

    await this.notificacionModel.insertMany(
      cargas.map((c) => ({
        usuarioId: c.clienteId,
        tipo: 'retraso',
        titulo: `Viaje retrasado (${codigoViaje})`,
        mensaje: `El contenedor ${c.codigoContenedor} registra una actualización de retraso en su ruta marítima.`,
        codigoContenedor: c.codigoContenedor,
        referenciaId: String(viajeId),
        leida: false,
      })),
    );
  }

  async listarViajes() {
    return this.viajeModel
      .find()
      .populate('buqueId')
      .populate('origenId')
      .populate('destinoId')
      .lean()
      .exec();
  }

  async obtenerViajePorId(idOrCodigo: string) {
    let viaje = isValidObjectId(idOrCodigo)
      ? await this.viajeModel
          .findById(idOrCodigo)
          .populate('buqueId')
          .populate('origenId')
          .populate('destinoId')
          .lean()
          .exec()
      : null;

    if (!viaje) {
      viaje = await this.viajeModel
        .findOne({ codigo: idOrCodigo })
        .populate('buqueId')
        .populate('origenId')
        .populate('destinoId')
        .lean()
        .exec();
    }

    if (!viaje) {
      throw new NotFoundException('Viaje marítimo no encontrado');
    }

    return viaje;
  }

  async crearViaje(dto: CreateViajeDto) {
    if (dto.origenId === dto.destinoId) {
      throw new BadRequestException(
        'El puerto de origen y el puerto de destino deben ser distintos',
      );
    }

    const fechaSalida = new Date(dto.fechaSalida);
    const fechaLlegadaEstimada = new Date(dto.fechaLlegadaEstimada);
    if (
      Number.isNaN(fechaSalida.getTime()) ||
      Number.isNaN(fechaLlegadaEstimada.getTime()) ||
      fechaLlegadaEstimada.getTime() <= fechaSalida.getTime()
    ) {
      throw new BadRequestException(
        'La fecha de llegada estimada debe ser posterior a la fecha de salida',
      );
    }

    const existente = await this.viajeModel
      .findOne({ codigo: dto.codigo.trim() })
      .lean()
      .exec();
    if (existente) {
      throw new ConflictException(
        `Ya existe un viaje con el código ${dto.codigo}`,
      );
    }

    const [buque, puertoOrigen, puertoDestino] = await Promise.all([
      this.buqueModel.findById(dto.buqueId).lean().exec(),
      this.puertoModel.findById(dto.origenId).lean().exec(),
      this.puertoModel.findById(dto.destinoId).lean().exec(),
    ]);

    if (!buque) {
      throw new NotFoundException('El buque especificado no existe');
    }
    if (!puertoOrigen) {
      throw new NotFoundException('El puerto de origen especificado no existe');
    }
    if (!puertoDestino) {
      throw new NotFoundException('El puerto de destino especificado no existe');
    }

    const coordenadasIniciales: [number, number] =
      dto.coordenadas ?? puertoOrigen.ubicacion?.coordinates ?? [0, 0];

    const estadoInicial = dto.estado ?? 'programado';

    let nuevoViaje: ViajeDocument;
    try {
      nuevoViaje = await this.viajeModel.create({
        codigo: dto.codigo.trim(),
        buqueId: new Types.ObjectId(dto.buqueId),
        origenId: new Types.ObjectId(dto.origenId),
        destinoId: new Types.ObjectId(dto.destinoId),
        fechas: {
          salida: fechaSalida,
          llegadaEstimada: fechaLlegadaEstimada,
        },
        estado: estadoInicial,
        velocidadNudos: dto.velocidadNudos ?? 0,
        capitanAsignado: dto.capitanAsignado?.trim() || buque.capitan || undefined,
        ultimaPosicion: posicionDeViaje(
          coordenadasIniciales,
          dto.coordenadas ? 'manual' : 'inicial',
          dto.velocidadNudos,
        ),
        resumenCarga: {
          contenedores: dto.contenedores ?? 0,
          toneladas: dto.toneladas ?? 0,
        },
        finanzas: {
          ingresosEstimadosUSD: dto.ingresosEstimadosUSD ?? 0,
          costoOperativoUSD: dto.costoOperativoUSD ?? 0,
        },
      });
    } catch (error) {
      if (this.esErrorClaveDuplicada(error)) {
        throw new ConflictException(
          `Ya existe un viaje con el código ${dto.codigo.trim()}`,
        );
      }
      throw error;
    }

    if (estadoInicial === 'retrasado') {
      await this.redisService.agregarAlerta(
        `viaje_retrasado:${nuevoViaje.codigo}`,
      );
    }

    await this.redisService.invalidarKpiResumen();
    return nuevoViaje;
  }

  async actualizarEstadoViaje(idOrCodigo: string, dto: UpdateEstadoViajeDto) {
    const viaje = isValidObjectId(idOrCodigo)
      ? await this.viajeModel.findById(idOrCodigo).exec()
      : await this.viajeModel.findOne({ codigo: idOrCodigo }).exec();

    if (!viaje) {
      throw new NotFoundException('Viaje marítimo no encontrado');
    }

    if (dto.estado) {
      viaje.estado = dto.estado;
      if (dto.estado === 'retrasado') {
        await this.redisService.agregarAlerta(
          `viaje_retrasado:${viaje.codigo}`,
        );
        await this.notificarRetrasoAClientes(viaje._id, viaje.codigo);
      } else {
        await this.redisService.eliminarAlerta(
          `viaje_retrasado:${viaje.codigo}`,
        );
      }

      if (dto.estado === 'finalizado' && !viaje.fechas.llegadaReal) {
        viaje.fechas = {
          ...viaje.fechas,
          llegadaReal: dto.fechaLlegadaReal
            ? new Date(dto.fechaLlegadaReal)
            : new Date(),
        };
      }
    }

    if (dto.fechaLlegadaReal) {
      viaje.fechas = {
        ...viaje.fechas,
        llegadaReal: new Date(dto.fechaLlegadaReal),
      };
    }

    if (dto.coordenadas) {
      viaje.ultimaPosicion = posicionDeViaje(
        dto.coordenadas,
        'manual',
        dto.velocidadNudos,
      );
    }

    if (dto.velocidadNudos !== undefined) {
      viaje.velocidadNudos = dto.velocidadNudos;
    }

    await viaje.save();
    await this.redisService.invalidarKpiResumen();

    return this.obtenerViajePorId(String(viaje._id));
  }

  async actualizarViaje(idOrCodigo: string, dto: UpdateViajeDto) {
    const viaje = isValidObjectId(idOrCodigo)
      ? await this.viajeModel.findById(idOrCodigo).exec()
      : await this.viajeModel.findOne({ codigo: idOrCodigo }).exec();

    if (!viaje) {
      throw new NotFoundException('Viaje marítimo no encontrado');
    }

    const effectiveOrigenId = dto.origenId ?? String(viaje.origenId);
    const effectiveDestinoId = dto.destinoId ?? String(viaje.destinoId);
    if (effectiveOrigenId === effectiveDestinoId) {
      throw new BadRequestException(
        'El puerto de origen y el puerto de destino deben ser distintos',
      );
    }

    const effectiveSalida = dto.fechaSalida
      ? new Date(dto.fechaSalida)
      : new Date(viaje.fechas.salida);
    const effectiveLlegada = dto.fechaLlegadaEstimada
      ? new Date(dto.fechaLlegadaEstimada)
      : new Date(viaje.fechas.llegadaEstimada);
    if (
      (dto.fechaSalida || dto.fechaLlegadaEstimada) &&
      (Number.isNaN(effectiveSalida.getTime()) ||
        Number.isNaN(effectiveLlegada.getTime()) ||
        effectiveLlegada.getTime() <= effectiveSalida.getTime())
    ) {
      throw new BadRequestException(
        'La fecha de llegada estimada debe ser posterior a la fecha de salida',
      );
    }

    if (dto.buqueId) {
      const buque = await this.buqueModel.findById(dto.buqueId).lean().exec();
      if (!buque) {
        throw new NotFoundException('El buque especificado no existe');
      }
      viaje.buqueId = new Types.ObjectId(dto.buqueId);
    }
    if (dto.origenId) {
      const puertoOrigen = await this.puertoModel
        .findById(dto.origenId)
        .lean()
        .exec();
      if (!puertoOrigen) {
        throw new NotFoundException(
          'El puerto de origen especificado no existe',
        );
      }
      viaje.origenId = new Types.ObjectId(dto.origenId);
    }
    if (dto.destinoId) {
      const puertoDestino = await this.puertoModel
        .findById(dto.destinoId)
        .lean()
        .exec();
      if (!puertoDestino) {
        throw new NotFoundException(
          'El puerto de destino especificado no existe',
        );
      }
      viaje.destinoId = new Types.ObjectId(dto.destinoId);
    }
    if (dto.velocidadNudos !== undefined)
      viaje.velocidadNudos = dto.velocidadNudos;
    if (dto.capitanAsignado !== undefined)
      viaje.capitanAsignado = dto.capitanAsignado;

    if (dto.fechaSalida || dto.fechaLlegadaEstimada || dto.fechaLlegadaReal) {
      viaje.fechas = {
        salida: dto.fechaSalida ? new Date(dto.fechaSalida) : viaje.fechas.salida,
        llegadaEstimada: dto.fechaLlegadaEstimada
          ? new Date(dto.fechaLlegadaEstimada)
          : viaje.fechas.llegadaEstimada,
        llegadaReal: dto.fechaLlegadaReal
          ? new Date(dto.fechaLlegadaReal)
          : viaje.fechas.llegadaReal,
      };
    }

    if (
      dto.ingresosEstimadosUSD !== undefined ||
      dto.costoOperativoUSD !== undefined
    ) {
      viaje.finanzas = {
        ingresosEstimadosUSD:
          dto.ingresosEstimadosUSD ?? viaje.finanzas?.ingresosEstimadosUSD ?? 0,
        costoOperativoUSD:
          dto.costoOperativoUSD ?? viaje.finanzas?.costoOperativoUSD ?? 0,
      };
    }

    if (dto.coordenadas) {
      viaje.ultimaPosicion = posicionDeViaje(
        dto.coordenadas,
        'manual',
        dto.velocidadNudos,
      );
    }

    if (dto.estado) {
      viaje.estado = dto.estado;
      if (dto.estado === 'retrasado') {
        await this.redisService.agregarAlerta(
          `viaje_retrasado:${viaje.codigo}`,
        );
        await this.notificarRetrasoAClientes(viaje._id, viaje.codigo);
      } else {
        await this.redisService.eliminarAlerta(
          `viaje_retrasado:${viaje.codigo}`,
        );
      }
    }

    await viaje.save();
    await this.redisService.invalidarKpiResumen();

    return this.obtenerViajePorId(String(viaje._id));
  }

  async eliminarViaje(idOrCodigo: string) {
    const viaje = isValidObjectId(idOrCodigo)
      ? await this.viajeModel.findById(idOrCodigo).exec()
      : await this.viajeModel.findOne({ codigo: idOrCodigo }).exec();

    if (!viaje) {
      throw new NotFoundException('Viaje marítimo no encontrado');
    }

    const cargasAsociadas = await this.cargaModel
      .countDocuments({ viajeId: viaje._id })
      .exec();
    if (cargasAsociadas > 0) {
      throw new ConflictException(
        'No se puede eliminar un viaje que ya tiene contenedores asignados',
      );
    }

    await this.redisService.eliminarAlerta(`viaje_retrasado:${viaje.codigo}`);
    await this.viajeModel.findByIdAndDelete(viaje._id).exec();
    await this.redisService.invalidarKpiResumen();

    return {
      eliminado: true,
      codigo: viaje.codigo,
    };
  }
}

/** Velocidad máxima plausible de un buque mercante, en nudos (la misma cota que valida el esquema). */
const VELOCIDAD_MAXIMA_NUDOS = 60;

/**
 * Construye `viajes.ultimaPosicion` con sus metadatos: cuándo se tomó, de dónde vino y,
 * si es plausible, la velocidad. Una velocidad fuera de rango se omite en vez de rechazar el cambio.
 */
export function posicionDeViaje(
  coordenadas: [number, number],
  fuente: FuentePosicion,
  velocidadNudos?: number,
): PosicionViaje {
  const velocidadValida =
    typeof velocidadNudos === 'number' &&
    velocidadNudos >= 0 &&
    velocidadNudos <= VELOCIDAD_MAXIMA_NUDOS;
  return {
    type: 'Point',
    coordinates: coordenadas,
    timestamp: new Date(),
    fuente,
    ...(velocidadValida ? { velocidad: velocidadNudos } : {}),
  };
}
