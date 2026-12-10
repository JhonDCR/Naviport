import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { RedisService } from '../../../redis/redis.service';
import { JwtPayload } from '../../../common/interfaces/api-response.interface';
import { getRequiredEnv } from '../../../common/config/env.config';
import {
  isSessionTokenActive,
  SessionChannel,
} from '../session-registry.util';

export interface AuthenticatedJwtPayload extends JwtPayload {
  jti?: string;
  canal?: SessionChannel;
}

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedJwtPayload;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('Token de autenticación no proporcionado');
    }

    const secret = getRequiredEnv(this.configService, 'JWT_SECRET');
    let payload: AuthenticatedJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<AuthenticatedJwtPayload>(
        token,
        {
          secret,
        },
      );
    } catch {
      throw new UnauthorizedException('Token JWT inválido o expirado');
    }

    // Verificar sesión activa en Redis (sesion:{idUsuario}) con soporte concurrente
    const sesion = await this.redisService.obtenerSesion(payload.sub);
    if (
      !sesion ||
      sesion.activo !== 'true' ||
      !isSessionTokenActive(sesion.token, token, payload.jti)
    ) {
      throw new UnauthorizedException(
        'Sesión expirada o revocada en tiempo real',
      );
    }

    request.user = payload;
    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
