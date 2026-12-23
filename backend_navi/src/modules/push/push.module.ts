import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProveedorPushDesactivado } from './proveedor-push-desactivado';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { PROVEEDOR_PUSH } from './push.types';

/**
 * Notificaciones push. Para activar FCM: implementar `ProveedorPush` (p. ej. `ProveedorPushFcm` con la
 * API HTTP v1 y una cuenta de servicio en variables de entorno) y cambiar `useClass` aquí.
 */
@Module({
  imports: [AuthModule],
  controllers: [PushController],
  providers: [PushService, { provide: PROVEEDOR_PUSH, useClass: ProveedorPushDesactivado }],
  exports: [PushService],
})
export class PushModule {}
