import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import type { Model } from 'mongoose';
import { from, map, mergeMap } from 'rxjs';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { AuditoriaLog } from '../../database/schemas/auditoria-log.schema';

const verbs: Record<string, string> = { POST: 'CREAR', PATCH: 'ACTUALIZAR', DELETE: 'ELIMINAR' };
const resources = /^(viajes|buques|puertos)(?:\/([^/]+)(?:\/estado)?)?$/;

@Injectable()
export class WebAuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(WebAuditInterceptor.name);

  constructor(@InjectModel(AuditoriaLog.name) private readonly log: Model<AuditoriaLog>) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const user = request.user;
    if (user?.rol !== 'admin') return next.handle();
    const path = request.path.replace(/^\/api\/v1\//, '');
    const match = resources.exec(path);
    const panel = request.method === 'PUT' && /^paneles\/(borradores|[^/]+\/publicacion)$/.test(path);
    const quote = request.method === 'PATCH' ? /^cotizaciones\/([^/]+)\/decision$/.exec(path) : null;
    const verb = verbs[request.method];
    if ((!match || !verb) && !panel && !quote) return next.handle();
    const entity = quote ? 'cotizaciones' : match?.[1] ?? 'paneles';
    const action = quote ? 'DECIDIR_COTIZACION' : panel ? (path.endsWith('/publicacion') ? 'PUBLICAR_PANEL' : 'GUARDAR_BORRADORES')
      : `${verb}_${entity.toUpperCase()}`;
    return next.handle().pipe(mergeMap((result: unknown) => {
      const payload = result as { data?: { _id?: unknown; id?: unknown; codigo?: string } };
      const target = quote?.[1] ?? match?.[2] ?? payload?.data?._id ?? payload?.data?.id ?? payload?.data?.codigo;
      return from(this.log.create({
        usuarioId: user.sub, accion: action, entidad: entity, entidadId: target == null ? undefined : String(target),
      }).catch(() => this.logger.error(`No se pudo registrar ${action}`))).pipe(map(() => result));
    }));
  }
}
