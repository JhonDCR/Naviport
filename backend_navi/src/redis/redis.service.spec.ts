import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';

const mockRedisClient = {
  on: jest.fn(),
  connect: jest.fn(),
  quit: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
  hset: jest.fn(),
  hdel: jest.fn(),
  multi: jest.fn(),
  expire: jest.fn(),
  hgetall: jest.fn(),
  get: jest.fn(),
  setex: jest.fn(),
  smembers: jest.fn(),
  sadd: jest.fn(),
  eval: jest.fn(),
  xrevrange: jest.fn(),
  xrange: jest.fn(),
  incr: jest.fn(),
  lpush: jest.fn(),
  ltrim: jest.fn(),
  lrange: jest.fn(),
};

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn(() => mockRedisClient),
}));

import {
  esPosicionVigente,
  POSICION_FLOTA_CLAVE_TTL_S,
  POSICION_FLOTA_VIGENCIA_S,
  RedisService,
} from './redis.service';

describe('RedisService', () => {
  let service: RedisService;
  let listeners: Record<string, (...args: unknown[]) => void>;

  const mockConfigService = {
    get: jest.fn((_key: string, defaultValue: unknown) => defaultValue),
  } as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
    listeners = {};
    mockRedisClient.on.mockImplementation(
      (event: string, handler: (...args: unknown[]) => void) => {
        listeners[event] = handler;
        return mockRedisClient;
      },
    );

    service = new RedisService(mockConfigService);
  });

  describe('in-memory fallback mode (Redis disconnected)', () => {
    it('descarta y borra las posiciones de flota caducadas (sin buques fantasma)', async () => {
      const ahora = Date.parse('2026-12-21T12:00:00.000Z');
      const hace = (s: number) => new Date(ahora - s * 1000).toISOString();
      await service.guardarPosicionBuque('vivo', { viajeId: 'vivo', actualizado: hace(60) });
      await service.guardarPosicionBuque('viejo', { viajeId: 'viejo', actualizado: hace(POSICION_FLOTA_VIGENCIA_S + 1) });

      expect(await service.obtenerPosicionesBuques(ahora)).toEqual([
        { viajeId: 'vivo', actualizado: hace(60) },
      ]);
      // La caducada ya se borró: ni aunque el reloj retroceda vuelve a aparecer.
      expect(await service.obtenerPosicionesBuques(ahora - 3_600_000)).toHaveLength(1);
    });

    it('esPosicionVigente: sin fecha o con fecha inválida cuenta como caducada', () => {
      const ahora = Date.now();
      expect(esPosicionVigente({ actualizado: new Date(ahora).toISOString() }, ahora)).toBe(true);
      expect(esPosicionVigente({}, ahora)).toBe(false);
      expect(esPosicionVigente({ actualizado: 'ayer' }, ahora)).toBe(false);
    });

    it('stores, retrieves, and revokes sessions in memory', async () => {
      await service.guardarSesion('user-1', {
        token: 'jwt-abc',
        rol: 'admin',
        activo: 'true',
      });

      const session = await service.obtenerSesion('user-1');
      expect(session).toEqual({
        token: 'jwt-abc',
        rol: 'admin',
        activo: 'true',
      });

      await service.revocarSesion('user-1');
      expect(await service.obtenerSesion('user-1')).toBeNull();
    });

    it('caches and invalidates KPI resumen and period reports', async () => {
      await service.guardarKpiResumen({ puntualidad: 94.5 }, 300);
      await service.guardarKpiReportes('mes', { totalViajes: 12 }, 300);

      expect(await service.obtenerKpiResumen<{ puntualidad: number }>()).toEqual(
        { puntualidad: 94.5 },
      );
      expect(
        await service.obtenerKpiReportes<{ totalViajes: number }>('mes'),
      ).toEqual({ totalViajes: 12 });

      await service.invalidarKpiResumen();

      expect(await service.obtenerKpiResumen()).toBeNull();
      expect(await service.obtenerKpiReportes('mes')).toBeNull();
    });

    it('manages active alerts set and read notifications per user', async () => {
      await service.agregarAlerta('viaje_retrasado:V-2026-001');
      await service.agregarAlerta('mantenimiento_vencido:IMO-9839430');
      expect(await service.obtenerAlertasActivas()).toEqual(
        expect.arrayContaining([
          'viaje_retrasado:V-2026-001',
          'mantenimiento_vencido:IMO-9839430',
        ]),
      );

      await service.eliminarAlerta('viaje_retrasado:V-2026-001');
      expect(await service.obtenerAlertasActivas()).toEqual([
        'mantenimiento_vencido:IMO-9839430',
      ]);

      await service.marcarNotificacionLeida('u1', 'n1');
      await service.marcarTodasNotificacionesLeidas('u1', ['n2', 'n3']);
      expect(await service.obtenerNotificacionesLeidas('u1')).toEqual(
        expect.arrayContaining(['n1', 'n2', 'n3']),
      );
    });

    it('enforces login rate limiting and clears attempts', async () => {
      const r1 = await service.verificarYRegistrarIntentoLogin(
        'Test@Naviport.com',
        2,
        60,
      );
      const r2 = await service.verificarYRegistrarIntentoLogin(
        'test@naviport.com',
        2,
        60,
      );
      const r3 = await service.verificarYRegistrarIntentoLogin(
        'test@naviport.com',
        2,
        60,
      );

      expect(r1).toEqual({ permitido: true, intentos: 1, restantes: 1 });
      expect(r2).toEqual({ permitido: true, intentos: 2, restantes: 0 });
      expect(r3).toEqual({ permitido: false, intentos: 3, restantes: 0 });

      await service.limpiarIntentosLogin('test@naviport.com');
      const afterClear = await service.verificarYRegistrarIntentoLogin(
        'test@naviport.com',
        2,
        60,
      );
      expect(afterClear.intentos).toBe(1);
    });

    it('records audit entries and manages operator active shift cache', async () => {
      await service.registrarAuditoria({
        usuarioId: 'u-admin',
        accion: 'ELIMINAR_INCIDENTE',
        entidad: 'incidentes',
        detalle: 'Test',
      });
      const logs = await service.obtenerAuditoria(10);
      expect(logs).toHaveLength(1);
      expect(logs[0]).toEqual(
        expect.objectContaining({
          usuarioId: 'u-admin',
          accion: 'ELIMINAR_INCIDENTE',
        }),
      );

      const shiftData = {
        turnoId: 't-1',
        tipoTurno: 'Matutino',
        horarioAsignado: '08:00 - 16:00',
        fechaInicio: '2026-12-07T08:00:00.000Z',
      };
      await service.guardarTurnoActivo('op-1', shiftData, 3600);
      expect(await service.obtenerTurnoActivo('op-1')).toEqual(shiftData);

      await service.eliminarTurnoActivo('op-1');
      expect(await service.obtenerTurnoActivo('op-1')).toBeNull();
    });

    it('throws ServiceUnavailableException for Google challenge and webAlertEvents when disconnected', async () => {
      await expect(service.guardarDesafioGoogle('nonce-1')).rejects.toThrow(
        ServiceUnavailableException,
      );
      await expect(service.consumirDesafioGoogle('nonce-1')).rejects.toThrow(
        ServiceUnavailableException,
      );
      await expect(service.webAlertEvents()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('connected Redis mode', () => {
    beforeEach(() => {
      listeners['connect']?.();
    });

    it('escribe la posición con EXPIRE de la clave y borra con HDEL las caducadas al leer', async () => {
      const exec = jest.fn().mockResolvedValue([]);
      const pipeline = { hset: jest.fn(), expire: jest.fn(), exec };
      pipeline.hset.mockReturnValue(pipeline);
      pipeline.expire.mockReturnValue(pipeline);
      mockRedisClient.multi.mockReturnValue(pipeline);

      await service.guardarPosicionBuque('v1', { viajeId: 'v1' });
      expect(pipeline.hset).toHaveBeenCalledWith('geo:flota:posiciones', 'v1', expect.stringContaining('"actualizado"'));
      expect(pipeline.expire).toHaveBeenCalledWith('geo:flota:posiciones', POSICION_FLOTA_CLAVE_TTL_S);
      expect(exec).toHaveBeenCalled();

      const ahora = Date.now();
      mockRedisClient.hgetall.mockResolvedValueOnce({
        v1: JSON.stringify({ viajeId: 'v1', actualizado: new Date(ahora).toISOString() }),
        v2: JSON.stringify({ viajeId: 'v2', actualizado: '2020-01-01T00:00:00.000Z' }),
        v3: JSON.stringify({ viajeId: 'v3' }),
      });
      expect(await service.obtenerPosicionesBuques(ahora)).toEqual([
        expect.objectContaining({ viajeId: 'v1' }),
      ]);
      expect(mockRedisClient.hdel).toHaveBeenCalledWith('geo:flota:posiciones', 'v2', 'v3');
    });

    it('uses ioredis commands for Google challenge and webAlertEvents stream', async () => {
      mockRedisClient.set.mockResolvedValue('OK');
      mockRedisClient.del.mockResolvedValue(1);
      mockRedisClient.eval.mockResolvedValue(null);
      mockRedisClient.xrevrange.mockResolvedValue([
        ['1700000000000-0', ['reference', 'viaje_retrasado:V-1', 'state', 'nueva']],
      ]);

      await service.guardarDesafioGoogle('abc-nonce');
      expect(mockRedisClient.set).toHaveBeenCalledWith(
        'auth:google:abc-nonce',
        '1',
        'EX',
        600,
      );

      expect(await service.consumirDesafioGoogle('abc-nonce')).toBe(true);

      const events = await service.webAlertEvents();
      expect(events).toEqual([
        expect.objectContaining({
          id: '1700000000000-0',
          reference: 'viaje_retrasado:V-1',
          state: 'nueva',
        }),
      ]);
    });

    it('uses ioredis for sessions and rate limiting when connected', async () => {
      mockRedisClient.hgetall.mockResolvedValue({
        token: 'tok-1',
        rol: 'gerente',
        activo: 'true',
      });
      mockRedisClient.incr.mockResolvedValue(1);

      expect(await service.obtenerSesion('u-9')).toEqual({
        token: 'tok-1',
        rol: 'gerente',
        activo: 'true',
      });

      const rate = await service.verificarYRegistrarIntentoLogin('user@test.com');
      expect(rate).toEqual({ permitido: true, intentos: 1, restantes: 4 });
      expect(mockRedisClient.expire).toHaveBeenCalled();

      await service.onModuleDestroy();
      expect(mockRedisClient.quit).toHaveBeenCalled();
    });

    it('falls back to in-memory storage when Redis fails mid-operation and recovers on reconnect', async () => {
      await service.guardarSesion('u-fail', {
        token: 'tok-mem',
        rol: 'admin',
        activo: 'true',
      });

      mockRedisClient.hgetall.mockRejectedValueOnce(new Error('ECONNRESET'));
      const session = await service.obtenerSesion('u-fail');
      expect(session).toEqual({
        token: 'tok-mem',
        rol: 'admin',
        activo: 'true',
      });

      // Subsequent write while disconnected succeeds via memory fallback without throwing
      await service.guardarCursorAlertasWeb('1700000000099-0');
      expect(await service.obtenerCursorAlertasWeb()).toBe('1700000000099-0');

      // Reconnect event restores connected mode
      listeners['ready']?.();
      mockRedisClient.get.mockResolvedValueOnce('1700000000100-0');
      expect(await service.obtenerCursorAlertasWeb()).toBe('1700000000100-0');
    });

    it('handles corrupt JSON safely in KPI caches and audit logs without throwing', async () => {
      mockRedisClient.get.mockResolvedValueOnce('{invalid-json');
      expect(await service.obtenerKpiResumen()).toBeNull();

      mockRedisClient.get.mockResolvedValueOnce('not-json-at-all');
      expect(await service.obtenerKpiReportes('mes')).toBeNull();

      mockRedisClient.lrange.mockResolvedValueOnce([
        JSON.stringify({ usuarioId: 'u1', accion: 'OK', entidad: 'viajes' }),
        '{corrupt-entry',
      ]);
      const logs = await service.obtenerAuditoria(10);
      expect(logs).toEqual([
        { usuarioId: 'u1', accion: 'OK', entidad: 'viajes' },
      ]);
    });
  });
});
