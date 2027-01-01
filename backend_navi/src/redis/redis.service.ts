import { Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { getOptionalSecretEnv } from '../common/config/env.config';

export interface SesionRedisData {
  token: string;
  rol: string;
  activo: string;
}

export interface TurnoActivoRedisData {
  turnoId: string;
  tipoTurno: string;
  horarioAsignado: string;
  fechaInicio: string;
}

const alertStream = 'alertas:web:eventos';
const recordAlert = `
  if redis.call('SET', KEYS[3], '1', 'NX') then
    for _, reference in ipairs(redis.call('SMEMBERS', KEYS[1])) do
      redis.call('XADD', KEYS[2], '*', 'reference', reference, 'state', 'nueva')
    end
  end
  if ARGV[1] == 'open' and redis.call('SADD', KEYS[1], ARGV[2]) == 1 then
    redis.call('XADD', KEYS[2], '*', 'reference', ARGV[2], 'state', 'nueva')
  elseif ARGV[1] == 'close' and redis.call('SREM', KEYS[1], ARGV[2]) == 1 then
    redis.call('XADD', KEYS[2], '*', 'reference', ARGV[2], 'state', 'resuelta')
  end
`;

/** Hash con la última posición de cada viaje (campo = viajeId, valor = JSON con `actualizado` ISO). */
const CLAVE_FLOTA = 'geo:flota:posiciones';

/**
 * Vigencia de una posición en vivo: 15 min. El simulador y la telemetría reportan cada pocos segundos o minutos;
 * un buque que lleva 15 min sin reportar deja de pintarse como "en vivo" en lugar de quedarse fijo como fantasma.
 */
export const POSICION_FLOTA_VIGENCIA_S = 900;

/** Si nadie escribe en 1 h, Redis borra el Hash entero (red de seguridad si nadie lo lee). */
export const POSICION_FLOTA_CLAVE_TTL_S = 3600;

/** `true` si la posición trae `actualizado` válido y no supera la vigencia. Sin fecha = caducada. */
export function esPosicionVigente(
  posicion: Record<string, unknown>,
  ahora = Date.now(),
  vigenciaS = POSICION_FLOTA_VIGENCIA_S,
): boolean {
  const actualizado = posicion['actualizado'];
  const ms = typeof actualizado === 'string' ? Date.parse(actualizado) : Number.NaN;
  return Number.isFinite(ms) && ahora - ms <= vigenciaS * 1000;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private isConnected = false;
  private isShuttingDown = false;

  // Fallback en memoria para entorno de test/CI o caídas temporales de Redis
  private readonly memorySessions = new Map<string, SesionRedisData>();
  private readonly memoryCache = new Map<string, { value: string; expiresAt: number }>();
  private readonly memoryAlerts = new Set<string>();
  private readonly memoryReadNotifs = new Map<string, Set<string>>();
  private readonly memoryRateLimits = new Map<string, { count: number; expiresAt: number }>();
  private readonly memoryAuditLog: Array<Record<string, unknown>> = [];
  private readonly memoryActiveShifts = new Map<
    string,
    { data: TurnoActivoRedisData; expiresAt: number }
  >();
  private memoryWebAlertCursor = '0-0';
  private readonly memoryShipPositions = new Map<string, string>();

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = this.configService.get<number>('REDIS_PORT', 6379);
    const password = getOptionalSecretEnv(this.configService, 'REDIS_PASSWORD');
    // Índice de base lógica: 0 en desarrollo y producción; las pruebas E2E usan otro (15) para no
    // tocar las claves compartidas (kpi:resumen, alertas:activas, geo:flota:posiciones).
    const db = Number(this.configService.get<string>('REDIS_DB', '0')) || 0;

    this.client = new Redis({
      host,
      port,
      db,
      ...(password ? { password } : {}),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => {
        if (this.isShuttingDown) {
          return null;
        }
        return Math.min(times * 500, 10_000);
      },
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      this.logger.log(`Conectado a Redis en ${host}:${port}`);
    });

    this.client.on('ready', () => {
      this.isConnected = true;
    });

    this.client.on('close', () => {
      this.isConnected = false;
    });

    this.client.on('end', () => {
      this.isConnected = false;
    });

    this.client.on('error', (err: Error) => {
      this.isConnected = false;
      this.logger.warn(`Redis aviso (${err.message}). Usando fallback seguro en memoria.`);
    });
  }

  private readonly memoryConfirmaciones = new Map<string, number>();

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
    } catch {
      this.isConnected = false;
      this.logger.warn('Redis no disponible al iniciar; operando con almacenamiento en memoria de respaldo.');
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
    if (this.isConnected) {
      try {
        await this.client.quit();
      } catch (err: unknown) {
        this.handleRedisFailure('quit', err);
      }
      return;
    }
    if (typeof this.client.disconnect === 'function') {
      this.client.disconnect();
    }
  }

  private handleRedisFailure(operation: string, err: unknown): void {
    this.isConnected = false;
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    this.logger.warn(
      `Operación Redis "${operation}" falló (${msg}); usando respaldo en memoria.`,
    );
  }

  private async executeRead<T>(
    operation: string,
    redisOp: () => Promise<T>,
    fallbackOp: () => T,
  ): Promise<T> {
    if (this.isConnected) {
      try {
        return await redisOp();
      } catch (err: unknown) {
        this.handleRedisFailure(operation, err);
      }
    }
    return fallbackOp();
  }

  private async executeWrite(
    operation: string,
    fallbackOp: () => void,
    redisOp: () => Promise<unknown>,
  ): Promise<void> {
    fallbackOp();
    if (this.isConnected) {
      try {
        await redisOp();
      } catch (err: unknown) {
        this.handleRedisFailure(operation, err);
      }
    }
  }

  private safeJsonParse<T>(raw: string | null | undefined, context: string): T | null {
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as T;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'JSON inválido';
      this.logger.warn(`No se pudo parsear JSON en ${context}: ${msg}`);
      return null;
    }
  }

  // ========================================================
  // 1. Sesiones: sesion:{idUsuario} (Hash)
  // ========================================================
  async guardarDesafioGoogle(nonce: string): Promise<void> {
    if (!this.isConnected) {
      throw new ServiceUnavailableException('Verificación con Google no disponible');
    }
    try {
      await this.client.set(`auth:google:${nonce}`, '1', 'EX', 600);
    } catch (err: unknown) {
      this.handleRedisFailure('guardarDesafioGoogle', err);
      throw new ServiceUnavailableException('Verificación con Google no disponible');
    }
  }

  /** Contraseña confirmada hace poco: confirmacion:{idUsuario}:{sesion} (String con TTL). */
  async guardarConfirmacion(idUsuario: string, sesion: string, ttlMs: number): Promise<void> {
    const key = `confirmacion:${idUsuario}:${sesion}`;
    await this.executeWrite(
      'guardarConfirmacion',
      () => this.memoryConfirmaciones.set(key, Date.now() + ttlMs),
      () => this.client.set(key, '1', 'PX', ttlMs),
    );
  }

  async hayConfirmacion(idUsuario: string, sesion: string): Promise<boolean> {
    const key = `confirmacion:${idUsuario}:${sesion}`;
    return this.executeRead(
      'hayConfirmacion',
      async () => (await this.client.exists(key)) === 1,
      () => (this.memoryConfirmaciones.get(key) ?? 0) > Date.now(),
    );
  }

  async consumirDesafioGoogle(nonce: string): Promise<boolean> {
    if (!this.isConnected) {
      throw new ServiceUnavailableException('Verificación con Google no disponible');
    }
    try {
      return (await this.client.del(`auth:google:${nonce}`)) === 1;
    } catch (err: unknown) {
      this.handleRedisFailure('consumirDesafioGoogle', err);
      throw new ServiceUnavailableException('Verificación con Google no disponible');
    }
  }

  async guardarSesion(
    idUsuario: string,
    data: SesionRedisData,
    ttlSeconds = 604800,
  ): Promise<void> {
    const key = `sesion:${idUsuario}`;
    await this.executeWrite(
      'guardarSesion',
      () => {
        this.memorySessions.set(key, data);
      },
      async () => {
        await this.client.hset(key, {
          token: data.token,
          rol: data.rol,
          activo: data.activo,
        });
        await this.client.expire(key, ttlSeconds);
      },
    );
  }

  async obtenerSesion(idUsuario: string): Promise<SesionRedisData | null> {
    const key = `sesion:${idUsuario}`;
    return this.executeRead(
      'obtenerSesion',
      async () => {
        const data = await this.client.hgetall(key);
        if (!data || !data.token) {
          return null;
        }
        return {
          token: data.token,
          rol: data.rol,
          activo: data.activo,
        };
      },
      () => this.memorySessions.get(key) ?? null,
    );
  }

  async revocarSesion(idUsuario: string): Promise<void> {
    const key = `sesion:${idUsuario}`;
    await this.executeWrite(
      'revocarSesion',
      () => {
        this.memorySessions.delete(key);
      },
      () => this.client.del(key),
    );
  }

  // ========================================================
  // 2. Caché de KPIs: kpi:resumen (TTL 300s)
  // ========================================================
  async obtenerKpiResumen<T>(): Promise<T | null> {
    const key = 'kpi:resumen';
    return this.executeRead(
      'obtenerKpiResumen',
      async () => {
        const raw = await this.client.get(key);
        return this.safeJsonParse<T>(raw, key);
      },
      () => {
        const cached = this.memoryCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
          return this.safeJsonParse<T>(cached.value, key);
        }
        this.memoryCache.delete(key);
        return null;
      },
    );
  }

  async guardarKpiResumen<T>(data: T, ttlSeconds = 300): Promise<void> {
    const key = 'kpi:resumen';
    const serialized = JSON.stringify(data);
    await this.executeWrite(
      'guardarKpiResumen',
      () => {
        this.memoryCache.set(key, {
          value: serialized,
          expiresAt: Date.now() + ttlSeconds * 1000,
        });
      },
      () => this.client.setex(key, ttlSeconds, serialized),
    );
  }

  async invalidarKpiResumen(): Promise<void> {
    const keys = [
      'kpi:resumen',
      'kpi:reportes:mes',
      'kpi:reportes:trimestre',
      'kpi:reportes:anio',
    ];
    await this.executeWrite(
      'invalidarKpiResumen',
      () => {
        for (const k of keys) {
          this.memoryCache.delete(k);
        }
      },
      () => this.client.del(...keys),
    );
  }

  // ========================================================
  // 2.1 Caché de Reportes Gerenciales: kpi:reportes:{periodo} (TTL 300s)
  // ========================================================
  async obtenerKpiReportes<T>(periodo: string): Promise<T | null> {
    const key = `kpi:reportes:${periodo}`;
    return this.executeRead(
      'obtenerKpiReportes',
      async () => {
        const raw = await this.client.get(key);
        return this.safeJsonParse<T>(raw, key);
      },
      () => {
        const cached = this.memoryCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
          return this.safeJsonParse<T>(cached.value, key);
        }
        this.memoryCache.delete(key);
        return null;
      },
    );
  }

  async guardarKpiReportes<T>(
    periodo: string,
    data: T,
    ttlSeconds = 300,
  ): Promise<void> {
    const key = `kpi:reportes:${periodo}`;
    const serialized = JSON.stringify(data);
    await this.executeWrite(
      'guardarKpiReportes',
      () => {
        this.memoryCache.set(key, {
          value: serialized,
          expiresAt: Date.now() + ttlSeconds * 1000,
        });
      },
      () => this.client.setex(key, ttlSeconds, serialized),
    );
  }

  // ========================================================
  // 3. Alertas Críticas: alertas:activas (Set)
  // ========================================================
  async agregarAlerta(alerta: string): Promise<void> {
    await this.executeWrite(
      'agregarAlerta',
      () => {
        this.memoryAlerts.add(alerta);
      },
      () => this.recordAlertEvent('open', alerta),
    );
  }

  async obtenerAlertasActivas(): Promise<string[]> {
    const key = 'alertas:activas';
    return this.executeRead(
      'obtenerAlertasActivas',
      () => this.client.smembers(key),
      () => Array.from(this.memoryAlerts),
    );
  }

  async eliminarAlerta(alerta: string): Promise<void> {
    await this.executeWrite(
      'eliminarAlerta',
      () => {
        this.memoryAlerts.delete(alerta);
      },
      () => this.recordAlertEvent('close', alerta),
    );
  }

  async obtenerCursorAlertasWeb(): Promise<string> {
    const key = 'alertas:web:cursor';
    return this.executeRead(
      'obtenerCursorAlertasWeb',
      async () => (await this.client.get(key)) ?? this.memoryWebAlertCursor,
      () => this.memoryWebAlertCursor,
    );
  }

  async guardarCursorAlertasWeb(cursor: string): Promise<void> {
    const key = 'alertas:web:cursor';
    await this.executeWrite(
      'guardarCursorAlertasWeb',
      () => {
        this.memoryWebAlertCursor = cursor;
      },
      () => this.client.set(key, cursor),
    );
  }

  private recordAlertEvent(action: 'open' | 'close' | 'seed', reference = '') {
    return this.client.eval(recordAlert, 3, 'alertas:activas', alertStream, 'alertas:web:inicializado', action, reference);
  }

  async webAlertEvents(after?: string) {
    if (!this.isConnected) {
      throw new ServiceUnavailableException('El flujo de alertas no está disponible');
    }
    try {
      await this.recordAlertEvent('seed');
      const rows = after === undefined
        ? await this.client.xrevrange(alertStream, '+', '-', 'COUNT', 1)
        : await this.client.xrange(alertStream, '(' + after, '+', 'COUNT', 100);
      return rows.map(([id, fields]) => ({
        id,
        reference: fields[1],
        state: fields[3] === 'nueva' ? 'nueva' as const : 'resuelta' as const,
        at: new Date(Number(id.split('-')[0])).toISOString(),
      }));
    } catch (err: unknown) {
      this.handleRedisFailure('webAlertEvents', err);
      throw new ServiceUnavailableException('El flujo de alertas no está disponible');
    }
  }

  // ========================================================
  // 4. Notificaciones leídas por usuario: notificaciones:leidas:{idUsuario} (Set)
  // ========================================================
  async marcarNotificacionLeida(
    idUsuario: string,
    notificacionId: string,
  ): Promise<void> {
    const key = `notificaciones:leidas:${idUsuario}`;
    await this.executeWrite(
      'marcarNotificacionLeida',
      () => {
        const set = this.memoryReadNotifs.get(key) ?? new Set<string>();
        set.add(notificacionId);
        this.memoryReadNotifs.set(key, set);
      },
      async () => {
        await this.client.sadd(key, notificacionId);
        await this.client.expire(key, 2592000); // 30 días
      },
    );
  }

  async marcarTodasNotificacionesLeidas(
    idUsuario: string,
    ids: string[],
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const key = `notificaciones:leidas:${idUsuario}`;
    await this.executeWrite(
      'marcarTodasNotificacionesLeidas',
      () => {
        const set = this.memoryReadNotifs.get(key) ?? new Set<string>();
        for (const id of ids) {
          set.add(id);
        }
        this.memoryReadNotifs.set(key, set);
      },
      async () => {
        await this.client.sadd(key, ...ids);
        await this.client.expire(key, 2592000);
      },
    );
  }

  async obtenerNotificacionesLeidas(idUsuario: string): Promise<string[]> {
    const key = `notificaciones:leidas:${idUsuario}`;
    return this.executeRead(
      'obtenerNotificacionesLeidas',
      () => this.client.smembers(key),
      () => Array.from(this.memoryReadNotifs.get(key) ?? []),
    );
  }

  // ========================================================
  // 5. Rate Limiting de Login: ratelimit:login:{identificador} (String/Counter, TTL 60s)
  // ========================================================
  async verificarYRegistrarIntentoLogin(
    identificador: string,
    maxIntentos = 5,
    ttlSeconds = 60,
  ): Promise<{ permitido: boolean; intentos: number; restantes: number }> {
    const key = `ratelimit:login:${identificador.toLowerCase().trim()}`;
    return this.executeRead(
      'verificarYRegistrarIntentoLogin',
      async () => {
        const intentos = await this.client.incr(key);
        if (intentos === 1) {
          await this.client.expire(key, ttlSeconds);
        }
        const permitido = intentos <= maxIntentos;
        return {
          permitido,
          intentos,
          restantes: Math.max(0, maxIntentos - intentos),
        };
      },
      () => {
        const now = Date.now();
        const existing = this.memoryRateLimits.get(key);
        if (!existing || existing.expiresAt <= now) {
          const entry = { count: 1, expiresAt: now + ttlSeconds * 1000 };
          this.memoryRateLimits.set(key, entry);
          return {
            permitido: true,
            intentos: 1,
            restantes: Math.max(0, maxIntentos - 1),
          };
        }

        existing.count += 1;
        const permitido = existing.count <= maxIntentos;
        return {
          permitido,
          intentos: existing.count,
          restantes: Math.max(0, maxIntentos - existing.count),
        };
      },
    );
  }

  async limpiarIntentosLogin(identificador: string): Promise<void> {
    const key = `ratelimit:login:${identificador.toLowerCase().trim()}`;
    await this.executeWrite(
      'limpiarIntentosLogin',
      () => {
        this.memoryRateLimits.delete(key);
      },
      () => this.client.del(key),
    );
  }

  // ========================================================
  // 6. Log de Auditoría en Tiempo Real: auditoria:eventos (List, max 100)
  // ========================================================
  async registrarAuditoria(evento: {
    usuarioId: string;
    accion: string;
    entidad: string;
    detalle?: string;
  }): Promise<void> {
    const key = 'auditoria:eventos';
    const registro = {
      ...evento,
      fecha: new Date().toISOString(),
    };
    await this.executeWrite(
      'registrarAuditoria',
      () => {
        this.memoryAuditLog.unshift(registro);
        if (this.memoryAuditLog.length > 100) {
          this.memoryAuditLog.length = 100;
        }
      },
      async () => {
        await this.client.lpush(key, JSON.stringify(registro));
        await this.client.ltrim(key, 0, 99);
      },
    );
  }

  async obtenerAuditoria(
    limite = 50,
  ): Promise<Array<Record<string, unknown>>> {
    const key = 'auditoria:eventos';
    const max = Math.max(1, Math.min(100, limite));
    return this.executeRead(
      'obtenerAuditoria',
      async () => {
        const items = await this.client.lrange(key, 0, max - 1);
        const parsed: Array<Record<string, unknown>> = [];
        for (const item of items) {
          const entry = this.safeJsonParse<Record<string, unknown>>(item, key);
          if (entry) {
            parsed.push(entry);
          }
        }
        return parsed;
      },
      () => this.memoryAuditLog.slice(0, max),
    );
  }

  // ========================================================
  // 7. Turno activo del operador: turno:activo:{idOperador} (Hash, TTL 12h)
  // ========================================================
  async guardarTurnoActivo(
    idOperador: string,
    turnoData: TurnoActivoRedisData,
    ttlSeconds = 43200,
  ): Promise<void> {
    const key = `turno:activo:${idOperador}`;
    await this.executeWrite(
      'guardarTurnoActivo',
      () => {
        this.memoryActiveShifts.set(key, {
          data: turnoData,
          expiresAt: Date.now() + ttlSeconds * 1000,
        });
      },
      async () => {
        await this.client.hset(key, {
          turnoId: turnoData.turnoId,
          tipoTurno: turnoData.tipoTurno,
          horarioAsignado: turnoData.horarioAsignado,
          fechaInicio: turnoData.fechaInicio,
        });
        await this.client.expire(key, ttlSeconds);
      },
    );
  }

  async obtenerTurnoActivo(
    idOperador: string,
  ): Promise<TurnoActivoRedisData | null> {
    const key = `turno:activo:${idOperador}`;
    return this.executeRead(
      'obtenerTurnoActivo',
      async () => {
        const data = await this.client.hgetall(key);
        if (!data || !data.turnoId) {
          return null;
        }
        return {
          turnoId: data.turnoId,
          tipoTurno: data.tipoTurno,
          horarioAsignado: data.horarioAsignado,
          fechaInicio: data.fechaInicio,
        };
      },
      () => {
        const cached = this.memoryActiveShifts.get(key);
        if (cached && cached.expiresAt > Date.now()) {
          return cached.data;
        }
        this.memoryActiveShifts.delete(key);
        return null;
      },
    );
  }

  async eliminarTurnoActivo(idOperador: string): Promise<void> {
    const key = `turno:activo:${idOperador}`;
    await this.executeWrite(
      'eliminarTurnoActivo',
      () => {
        this.memoryActiveShifts.delete(key);
      },
      () => this.client.del(key),
    );
  }

  // ========================================================
  // 8. Geoespacial: caché de consultas (geo:*) y última posición en vivo de cada viaje (geo:flota:posiciones, Hash)
  // ========================================================
  async obtenerCacheGeo<T>(key: string): Promise<T | null> {
    return this.executeRead(
      'obtenerCacheGeo',
      async () => this.safeJsonParse<T>(await this.client.get(key), key),
      () => {
        const cached = this.memoryCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
          return this.safeJsonParse<T>(cached.value, key);
        }
        this.memoryCache.delete(key);
        return null;
      },
    );
  }

  async guardarCacheGeo<T>(key: string, data: T, ttlSeconds = 300): Promise<void> {
    const serialized = JSON.stringify(data);
    await this.executeWrite(
      'guardarCacheGeo',
      () => {
        this.memoryCache.set(key, { value: serialized, expiresAt: Date.now() + ttlSeconds * 1000 });
      },
      () => this.client.setex(key, ttlSeconds, serialized),
    );
  }

  async invalidarCacheGeo(...keys: string[]): Promise<void> {
    if (!keys.length) return;
    await this.executeWrite(
      'invalidarCacheGeo',
      () => {
        for (const key of keys) this.memoryCache.delete(key);
      },
      () => this.client.del(...keys),
    );
  }

  /**
   * Guarda la última posición de un viaje en el Hash `geo:flota:posiciones`.
   * Un Hash no admite TTL por campo, así que se combinan dos límites (ver docs/GEODATABASE.md):
   * - cada lectura descarta y borra las posiciones con más de {@link POSICION_FLOTA_VIGENCIA_S} s;
   * - la clave entera caduca a los {@link POSICION_FLOTA_CLAVE_TTL_S} s sin ninguna escritura.
   */
  async guardarPosicionBuque(viajeId: string, posicion: Record<string, unknown>): Promise<void> {
    const conFecha = { ...posicion, actualizado: posicion['actualizado'] ?? new Date().toISOString() };
    const serialized = JSON.stringify(conFecha);
    await this.executeWrite(
      'guardarPosicionBuque',
      () => {
        this.memoryShipPositions.set(viajeId, serialized);
      },
      async () => {
        await this.client
          .multi()
          .hset(CLAVE_FLOTA, viajeId, serialized)
          .expire(CLAVE_FLOTA, POSICION_FLOTA_CLAVE_TTL_S)
          .exec();
      },
    );
  }

  /** Posiciones vigentes de la flota; las caducadas se borran del Hash al leerlas (sin buques fantasma). */
  async obtenerPosicionesBuques(ahora = Date.now()): Promise<Array<Record<string, unknown>>> {
    const separar = (entradas: Iterable<[string, string]>) => {
      const vigentes: Array<Record<string, unknown>> = [];
      const caducadas: string[] = [];
      for (const [viajeId, raw] of entradas) {
        const entry = this.safeJsonParse<Record<string, unknown>>(raw, CLAVE_FLOTA);
        if (entry && esPosicionVigente(entry, ahora)) vigentes.push(entry);
        else caducadas.push(viajeId);
      }
      return { vigentes, caducadas };
    };
    return this.executeRead(
      'obtenerPosicionesBuques',
      async () => {
        const { vigentes, caducadas } = separar(Object.entries(await this.client.hgetall(CLAVE_FLOTA)));
        if (caducadas.length) await this.client.hdel(CLAVE_FLOTA, ...caducadas);
        return vigentes;
      },
      () => {
        const { vigentes, caducadas } = separar(this.memoryShipPositions.entries());
        for (const viajeId of caducadas) this.memoryShipPositions.delete(viajeId);
        return vigentes;
      },
    );
  }

  async limpiarPosicionesBuques(): Promise<void> {
    await this.executeWrite(
      'limpiarPosicionesBuques',
      () => {
        this.memoryShipPositions.clear();
      },
      () => this.client.del(CLAVE_FLOTA),
    );
  }
}
