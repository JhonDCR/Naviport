/**
 * Contrato de notificaciones push. El backend no conoce a Firebase directamente: habla con un
 * `ProveedorPush`. Hoy el proveedor registrado es `ProveedorPushDesactivado` (no envía nada y lo dice);
 * para activar FCM se implementa esta interfaz (HTTP v1 con cuenta de servicio) y se registra con el
 * token `PROVEEDOR_PUSH` en push.module.ts. Ver docs/MOVIL-PERMISOS.md §Push.
 */
export const PROVEEDOR_PUSH = Symbol('PROVEEDOR_PUSH');

export const plataformasPush = ['android', 'ios', 'web'] as const;
export type PlataformaPush = (typeof plataformasPush)[number];

/** Lo que llega al teléfono. `datos` viaja como pares texto→texto (límite de FCM) para abrir la pantalla correcta. */
export interface MensajePush {
  titulo: string;
  cuerpo: string;
  datos?: Record<string, string>;
}

export interface ResultadoEnvioPush {
  enviados: number;
  /** Tokens que el proveedor rechazó como inexistentes o caducados: se borran del usuario. */
  tokensInvalidos: string[];
}

export interface ProveedorPush {
  /** Nombre para el estado y los registros (`desactivado`, `fcm`, …). */
  readonly nombre: string;
  readonly activo: boolean;
  enviar(tokens: string[], mensaje: MensajePush): Promise<ResultadoEnvioPush>;
}

/** Dispositivo registrado de un usuario. Máximo `MAX_DISPOSITIVOS` por cuenta (se conservan los más recientes). */
export interface DispositivoPush {
  token: string;
  plataforma: PlataformaPush;
  registradoEn: Date;
}

export const MAX_DISPOSITIVOS = 5;
