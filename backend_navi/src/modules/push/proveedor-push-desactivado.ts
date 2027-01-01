import { Injectable, Logger } from '@nestjs/common';
import type { MensajePush, ProveedorPush, ResultadoEnvioPush } from './push.types';

/**
 * Proveedor por defecto mientras no haya proyecto de Firebase: no envía nada. Deja una línea de depuración
 * para que en desarrollo se vea qué push habría salido, sin datos personales (solo el título y cuántos destinos).
 */
@Injectable()
export class ProveedorPushDesactivado implements ProveedorPush {
  readonly nombre = 'desactivado';
  readonly activo = false;
  private readonly logger = new Logger('Push');

  enviar(tokens: string[], mensaje: MensajePush): Promise<ResultadoEnvioPush> {
    this.logger.debug(`Push no enviado (sin proveedor): «${mensaje.titulo}» a ${tokens.length} dispositivo(s).`);
    return Promise.resolve({ enviados: 0, tokensInvalidos: [] });
  }
}
