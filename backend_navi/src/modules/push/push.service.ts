import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  registrarDespachadorNotificaciones,
  type NotificacionCreada,
} from '../../database/schemas/notificacion.schema';
import { Usuario } from '../../database/schemas/usuario.schema';
import type { RegistrarDispositivoDto } from './dto/push.dto';
import {
  MAX_DISPOSITIVOS,
  PROVEEDOR_PUSH,
  type MensajePush,
  type ProveedorPush,
  type ResultadoEnvioPush,
} from './push.types';

export interface DestinoPush {
  usuarioIds?: string[];
  rol?: string;
}

/** Texto de la notificación a push: el título y el mensaje tal cual, más lo necesario para abrir la pantalla. */
export function mensajeDeNotificacion(n: NotificacionCreada): MensajePush {
  const datos: Record<string, string> = { tipo: n.tipo, notificacionId: String(n._id) };
  if (n.codigoContenedor) datos['codigoContenedor'] = n.codigoContenedor;
  if (n.referenciaId) datos['referenciaId'] = n.referenciaId;
  return { titulo: n.titulo, cuerpo: n.mensaje, datos };
}

/**
 * Notificaciones push (GEODATABASE.md §4 pendientes, docs/MOVIL-PERMISOS.md).
 * - Guarda los tokens de dispositivo de cada usuario (`usuarios.dispositivosPush`, oculto en el perfil).
 * - Cada notificación nueva de `notificaciones` sale también como push a su destinatario (usuario o rol),
 *   respetando `preferencias.notificacionesPush` y solo para cuentas activas.
 * - Los tokens que el proveedor rechaza se borran. Ningún fallo de push afecta a quien creó la notificación.
 */
@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @InjectModel(Usuario.name) private readonly usuarios: Model<Usuario>,
    @Inject(PROVEEDOR_PUSH) private readonly proveedor: ProveedorPush,
  ) {}

  onModuleInit(): void {
    registrarDespachadorNotificaciones((notificaciones) => {
      void this.despachar(notificaciones);
    });
  }

  onModuleDestroy(): void {
    registrarDespachadorNotificaciones(null);
  }

  async estado(idUsuario: string) {
    const usuario = await this.usuarios.findById(idUsuario).select('+dispositivosPush preferencias').lean().exec();
    return {
      proveedor: this.proveedor.nombre,
      activo: this.proveedor.activo,
      preferenciaActiva: usuario?.preferencias?.notificacionesPush !== false,
      dispositivos: (usuario?.dispositivosPush ?? []).map((d) => ({ plataforma: d.plataforma, registradoEn: d.registradoEn })),
    };
  }

  /**
   * Registra el token en la cuenta. Un token es de un solo teléfono: si estaba en otra cuenta (otra persona
   * usó ese equipo), se quita de allí. Se conservan los `MAX_DISPOSITIVOS` más recientes.
   */
  async registrarDispositivo(idUsuario: string, dto: RegistrarDispositivoDto) {
    await this.usuarios.updateMany({ 'dispositivosPush.token': dto.token }, { $pull: { dispositivosPush: { token: dto.token } } }).exec();
    await this.usuarios
      .updateOne(
        { _id: idUsuario },
        { $push: { dispositivosPush: { $each: [{ token: dto.token, plataforma: dto.plataforma, registradoEn: new Date() }], $slice: -MAX_DISPOSITIVOS } } },
      )
      .exec();
    return this.estado(idUsuario);
  }

  /** Al cerrar sesión en el teléfono: ese equipo deja de recibir push de esta cuenta. */
  async eliminarDispositivo(idUsuario: string, token: string) {
    await this.usuarios.updateOne({ _id: idUsuario }, { $pull: { dispositivosPush: { token } } }).exec();
    return this.estado(idUsuario);
  }

  async enviar(destino: DestinoPush, mensaje: MensajePush): Promise<ResultadoEnvioPush> {
    if (!this.proveedor.activo || (!destino.usuarioIds?.length && !destino.rol)) {
      return { enviados: 0, tokensInvalidos: [] };
    }
    const filtro: Record<string, unknown> = {
      activo: true,
      'preferencias.notificacionesPush': { $ne: false },
      'dispositivosPush.0': { $exists: true },
    };
    if (destino.usuarioIds?.length) filtro['_id'] = { $in: destino.usuarioIds };
    else filtro['rol'] = destino.rol;

    const usuarios = await this.usuarios.find(filtro).select('+dispositivosPush').lean().exec();
    const tokens = [...new Set(usuarios.flatMap((u) => (u.dispositivosPush ?? []).map((d) => d.token)))];
    if (!tokens.length) return { enviados: 0, tokensInvalidos: [] };

    const resultado = await this.proveedor.enviar(tokens, mensaje);
    if (resultado.tokensInvalidos.length) {
      await this.usuarios
        .updateMany(
          { 'dispositivosPush.token': { $in: resultado.tokensInvalidos } },
          { $pull: { dispositivosPush: { token: { $in: resultado.tokensInvalidos } } } },
        )
        .exec();
    }
    return resultado;
  }

  /** Cada notificación nueva sale como push a su usuario o, si va a un rol, a todas sus cuentas. */
  async despachar(notificaciones: NotificacionCreada[]): Promise<void> {
    if (!this.proveedor.activo) return;
    for (const notificacion of notificaciones) {
      const destino: DestinoPush = notificacion.usuarioId
        ? { usuarioIds: [String(notificacion.usuarioId)] }
        : { rol: notificacion.rolDestino };
      try {
        await this.enviar(destino, mensajeDeNotificacion(notificacion));
      } catch (error) {
        this.logger.warn(`Push no enviado (${notificacion.tipo}): ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
}
