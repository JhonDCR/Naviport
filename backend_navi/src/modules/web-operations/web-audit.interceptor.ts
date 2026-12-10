import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import type { Model } from 'mongoose';
import { from, map, mergeMap } from 'rxjs';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { AuditoriaLog } from '../../database/schemas/auditoria-log.schema';
import { RedisService } from '../../redis/redis.service';

const verbs: Record<string, string> = {
  POST: 'CREAR',
  PATCH: 'ACTUALIZAR',
  DELETE: 'ELIMINAR',
};
const resources =
  /^(viajes|buques|puertos|mantenimientos|cargas)(?:\/(?!notificaciones(?:\/|$))([^/]+)(?:\/(?:estado|eventos(?:\/\d+)?))?)?$/;
const webAlertPattern = /^alertas-web\/([^/]+)\/estado$/;
const kpiAlertPattern = /^kpis\/alertas-activas\/(.+)$/;

@Injectable()
export class WebAuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(WebAuditInterceptor.name);

  constructor(
    @InjectModel(AuditoriaLog.name) private readonly log: Model<AuditoriaLog>,
    @Optional() private readonly redis?: RedisService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const user = request.user;
    if (user?.rol !== RolUsuario.ADMIN && user?.rol !== RolUsuario.GERENTE) {
      return next.handle();
    }

    const path = request.path.replace(/^\/api\/v1\//, '');
    const match = resources.exec(path);
    const panel = request.method === 'PUT' && /^paneles\/(borradores|[^/]+\/publicacion)$/.test(path);
    const quote = request.method === 'PATCH' ? /^cotizaciones\/([^/]+)\/decision$/.exec(path) : null;
    const webAlert = request.method === 'PATCH' ? webAlertPattern.exec(path) : null;
    const kpiAlert = request.method === 'DELETE' ? kpiAlertPattern.exec(path) : null;
    const verb = verbs[request.method];

    if ((!match || !verb) && !panel && !quote && !webAlert && !kpiAlert) {
      return next.handle();
    }

    const entity = quote
      ? 'cotizaciones'
      : webAlert
        ? 'alertas_web'
        : kpiAlert
          ? 'alertas_activas'
          : (match?.[1] ?? 'paneles');

    const action = quote
      ? 'DECIDIR_COTIZACION'
      : webAlert
        ? 'ACTUALIZAR_ALERTA_WEB'
        : kpiAlert
          ? 'RESOLVER_ALERTA_ACTIVA'
          : panel
            ? (path.endsWith('/publicacion') ? 'PUBLICAR_PANEL' : 'GUARDAR_BORRADORES')
            : `${verb}_${entity.toUpperCase()}`;

    return next.handle().pipe(
      mergeMap((result: unknown) => {
        const payload = result as { data?: { _id?: unknown; id?: unknown; codigo?: string } };
        const target =
          quote?.[1] ??
          webAlert?.[1] ??
          kpiAlert?.[1] ??
          match?.[2] ??
          payload?.data?._id ??
          payload?.data?.id ??
          payload?.data?.codigo;
        const entidadId = target == null ? undefined : String(target);
        const detalle = entidadId
          ? `${action} sobre ${entity} (${entidadId}) por ${user.rol}`
          : `${action} sobre ${entity} por ${user.rol}`;

        const tasks: Promise<unknown>[] = [
          this.log
            .create({
              usuarioId: user.sub,
              accion: action,
              entidad: entity,
              entidadId,
            })
            .catch(() => this.logger.error(`No se pudo registrar ${action}`)),
        ];

        if (this.redis) {
          tasks.push(
            this.redis
              .registrarAuditoria({
                usuarioId: user.sub,
                accion: action,
                entidad: entity,
                detalle,
              })
              .catch(() => this.logger.warn(`No se pudo registrar ${action} en Redis`)),
          );
        }

        return from(Promise.all(tasks)).pipe(map(() => result));
      }),
    );
  }
}
