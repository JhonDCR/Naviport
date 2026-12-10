import { Global, Module } from '@nestjs/common';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { GoogleAuthService } from './google-auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { getRequiredEnv } from '../../common/config/env.config';

export const DEFAULT_JWT_EXPIRES_IN = '24h';

export function resolveJwtExpiresIn(
  configService: ConfigService,
): NonNullable<JwtSignOptions['expiresIn']> {
  const raw = configService.get<string>('JWT_EXPIRES_IN')?.trim();
  if (!raw) {
    return DEFAULT_JWT_EXPIRES_IN;
  }
  if (/^\d+$/.test(raw)) {
    return Number(raw);
  }
  return raw as NonNullable<JwtSignOptions['expiresIn']>;
}

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: getRequiredEnv(configService, 'JWT_SECRET'),
        signOptions: {
          expiresIn: resolveJwtExpiresIn(configService),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, GoogleAuthService, JwtAuthGuard, RolesGuard],
  exports: [AuthService, JwtAuthGuard, RolesGuard, JwtModule],
})
export class AuthModule {}
