import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import type { Model } from 'mongoose';
import { RolUsuario } from '../../common/enums/rol.enum';
import { Usuario } from '../../database/schemas/usuario.schema';
import { RedisService } from '../../redis/redis.service';
import type { AuthenticatedJwtPayload } from '../auth/guards/jwt-auth.guard';

/** Tiempo que vale haber entrado o haber confirmado la contraseña. */
export const CONFIRMACION_MS = 15 * 60_000;

/** Cambios que hace Administración en los datos. Los borradores de tableros se guardan solos: se confirma al publicar. */
const protegidas: readonly RegExp[] = [
  /^(viajes|buques|puertos|mantenimientos)(\/|$)/,
  /^cargas(\/(?!notificaciones(\/|$))|$)/,
  /^auth\/usuarios(\/|$)/,
  /^cotizaciones\/[^/]+\/decision$/,
  /^paneles\/[^/]+\/publicacion$/,
  /^incidentes\/[^/]+(\/estado)?$/,
  /^geo\/puntos(\/|$)/,
];

export function requiereConfirmacion(metodo: string, ruta: string): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(metodo)) return false;
  const limpia = ruta.replace(/^\/api\/v1\//, '').replace(/\/+$/, '').toLowerCase();
  return limpia !== 'incidentes/reportar' && protegidas.some((patron) => patron.test(limpia));
}

/**
 * Si el administrador activó la opción en su perfil, una sesión abierta hace rato no basta para cambiar datos:
 * se le pide la contraseña otra vez (`428`).
 */
@Injectable()
export class ConfirmacionAdminInterceptor implements NestInterceptor {
  constructor(
    private readonly redis: RedisService,
    @InjectModel(Usuario.name) private readonly usuarios: Model<Usuario>,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedJwtPayload & { iat?: number } }>();
    const { user } = request;
    if (user?.rol !== RolUsuario.ADMIN || !requiereConfirmacion(request.method, request.path)) {
      return next.handle();
    }
    const entro = (user.iat ?? 0) * 1000;
    if (
      Date.now() - entro > CONFIRMACION_MS &&
      !(await this.redis.hayConfirmacion(user.sub, user.jti ?? '')) &&
      (await this.laActivo(user.sub))
    ) {
      throw new HttpException(
        'Confirma tu contraseña para guardar este cambio.',
        HttpStatus.PRECONDITION_REQUIRED,
      );
    }
    return next.handle();
  }

  private async laActivo(id: string): Promise<boolean> {
    const usuario = await this.usuarios
      .findById(id)
      .select('preferencias.confirmarCambios')
      .lean()
      .exec();
    return usuario?.preferencias?.confirmarCambios === true;
  }
}
