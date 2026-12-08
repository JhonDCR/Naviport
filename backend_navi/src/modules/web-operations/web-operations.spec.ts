import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
} from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { Types } from 'mongoose';
import { WebAlertsController, WebAlertsService } from './web-operations.module';
import { WebAuditInterceptor } from './web-audit.interceptor';
import { RedisService } from '../../redis/redis.service';
import { AuditoriaLog } from '../../database/schemas/auditoria-log.schema';
import { RolUsuario } from '../../common/enums/rol.enum';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';

describe('WebOperations (WebAlertsService & WebAuditInterceptor)', () => {
  describe('WebAlertsService', () => {
    let service: WebAlertsService;

    const mockAlertModel = {
      init: jest.fn().mockResolvedValue(undefined),
      updateOne: jest.fn().mockResolvedValue({}),
      find: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };

    const mockRedisService = {
      webAlertEvents: jest.fn(),
      obtenerCursorAlertasWeb: jest.fn().mockResolvedValue('0-0'),
      guardarCursorAlertasWeb: jest.fn().mockResolvedValue(undefined),
      eliminarAlerta: jest.fn().mockResolvedValue(undefined),
      invalidarKpiResumen: jest.fn().mockResolvedValue(undefined),
    };

    const gerenteUser: JwtPayload = {
      sub: new Types.ObjectId().toHexString(),
      correo: 'gerente@naviport.com',
      rol: RolUsuario.GERENTE,
      nombre: 'Gerente Flota',
    };

    beforeEach(async () => {
      jest.clearAllMocks();
      mockRedisService.obtenerCursorAlertasWeb.mockResolvedValue('0-0');
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          WebAlertsService,
          {
            provide: getModelToken('WebOperationalAlert'),
            useValue: mockAlertModel,
          },
          { provide: RedisService, useValue: mockRedisService },
        ],
      }).compile();

      service = module.get<WebAlertsService>(WebAlertsService);
    });

    it('projects Redis alert stream events, persists cursor, and lists persisted alerts', async () => {
      mockRedisService.webAlertEvents.mockResolvedValue([
        {
          id: '1700000000001-0',
          reference: 'viaje_retrasado:V-2026-014',
          state: 'nueva',
          at: '2026-12-07T10:00:00.000Z',
        },
      ]);

      mockAlertModel.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              {
                reference: 'viaje_retrasado:V-2026-014',
                state: 'nueva',
              },
            ]),
          }),
        }),
      });

      const list = await service.list();
      expect(list).toHaveLength(1);
      expect(mockAlertModel.updateOne).toHaveBeenCalledTimes(2);
      expect(mockRedisService.obtenerCursorAlertasWeb).toHaveBeenCalledTimes(1);
      expect(mockRedisService.guardarCursorAlertasWeb).toHaveBeenCalledWith(
        '1700000000001-0',
      );
    });

    it('rejects invalid cursor format on events() and returns latest cursor when valid', async () => {
      await expect(service.events('invalid-cursor')).rejects.toThrow(
        BadRequestException,
      );

      mockRedisService.webAlertEvents.mockResolvedValue([
        {
          id: '1700000000005-0',
          reference: 'mantenimiento_vencido:IMO-1',
          state: 'nueva',
          at: '2026-12-07T11:00:00.000Z',
        },
      ]);

      const res = await service.events('1700000000000-0');
      expect(res.cursor).toBe('1700000000005-0');
      expect(res.events).toHaveLength(1);
    });

    it('transitions alert state with optimistic guard, syncs Redis on resuelta, and allows ADMIN role on controller', async () => {
      const roles = Reflect.getMetadata(ROLES_KEY, WebAlertsController) as RolUsuario[];
      expect(roles).toEqual(expect.arrayContaining([RolUsuario.GERENTE, RolUsuario.ADMIN]));

      await expect(
        service.transition('bad-id', 'en_atencion', gerenteUser),
      ).rejects.toThrow(BadRequestException);

      const alertId = new Types.ObjectId().toHexString();
      mockRedisService.webAlertEvents.mockResolvedValue([]);
      mockAlertModel.findOneAndUpdate.mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      });

      await expect(
        service.transition(alertId, 'en_atencion', gerenteUser),
      ).rejects.toThrow(ConflictException);

      mockAlertModel.findOneAndUpdate.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: alertId,
          reference: 'viaje_retrasado:V-2026-014',
          state: 'en_atencion',
        }),
      });

      const inProgress = await service.transition(
        alertId,
        'en_atencion',
        gerenteUser,
      );
      expect(inProgress.state).toBe('en_atencion');
      expect(mockRedisService.eliminarAlerta).not.toHaveBeenCalled();

      mockAlertModel.findOneAndUpdate.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: alertId,
          reference: 'viaje_retrasado:V-2026-014',
          state: 'resuelta',
        }),
      });

      const resolved = await service.transition(alertId, 'resuelta', gerenteUser);
      expect(resolved.state).toBe('resuelta');
      expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
        'viaje_retrasado:V-2026-014',
      );
      expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
    });
  });

  describe('WebAuditInterceptor', () => {
    const mockLogModel = {
      create: jest.fn().mockResolvedValue({}),
    };

    const mockRedis = {
      registrarAuditoria: jest.fn().mockResolvedValue(undefined),
    };

    const createContext = (
      method: string,
      path: string,
      user?: JwtPayload,
    ): ExecutionContext =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ method, path, user }),
        }),
      }) as unknown as ExecutionContext;

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('records audit logs in MongoDB and Redis for admin and gerente mutations including cargas and mantenimientos', async () => {
      const interceptor = new WebAuditInterceptor(
        mockLogModel as unknown as ConstructorParameters<
          typeof WebAuditInterceptor
        >[0],
        mockRedis as unknown as RedisService,
      );
      const admin: JwtPayload = {
        sub: 'admin-1',
        correo: 'admin@naviport.com',
        rol: RolUsuario.ADMIN,
        nombre: 'Admin',
      };
      const gerente: JwtPayload = {
        sub: 'ger-1',
        correo: 'gerente@naviport.com',
        rol: RolUsuario.GERENTE,
        nombre: 'Gerente',
      };
      const next: CallHandler = {
        handle: () => of({ data: { _id: 'v-123' } }),
      };

      const res = await lastValueFrom(
        interceptor.intercept(
          createContext('POST', '/api/v1/viajes', admin),
          next,
        ),
      );

      expect(res).toEqual({ data: { _id: 'v-123' } });
      expect(mockLogModel.create).toHaveBeenCalledWith({
        usuarioId: 'admin-1',
        accion: 'CREAR_VIAJES',
        entidad: 'viajes',
        entidadId: 'v-123',
      });
      expect(mockRedis.registrarAuditoria).toHaveBeenCalledWith(
        expect.objectContaining({
          usuarioId: 'admin-1',
          accion: 'CREAR_VIAJES',
          entidad: 'viajes',
        }),
      );

      await lastValueFrom(
        interceptor.intercept(
          createContext('POST', '/api/v1/cargas', admin),
          { handle: () => of({ data: { _id: 'carga-1' } }) },
        ),
      );
      expect(mockLogModel.create).toHaveBeenCalledWith({
        usuarioId: 'admin-1',
        accion: 'CREAR_CARGAS',
        entidad: 'cargas',
        entidadId: 'carga-1',
      });

      await lastValueFrom(
        interceptor.intercept(
          createContext('PATCH', '/api/v1/mantenimientos/mant-9/estado', gerente),
          { handle: () => of({ data: { _id: 'mant-9' } }) },
        ),
      );
      expect(mockLogModel.create).toHaveBeenCalledWith({
        usuarioId: 'ger-1',
        accion: 'ACTUALIZAR_MANTENIMIENTOS',
        entidad: 'mantenimientos',
        entidadId: 'mant-9',
      });
      expect(mockRedis.registrarAuditoria).toHaveBeenCalledWith(
        expect.objectContaining({
          usuarioId: 'ger-1',
          accion: 'ACTUALIZAR_MANTENIMIENTOS',
          entidad: 'mantenimientos',
        }),
      );
    });

    it('skips audit logging for client/operator roles or unaudited endpoints', async () => {
      const interceptor = new WebAuditInterceptor(
        mockLogModel as unknown as ConstructorParameters<
          typeof WebAuditInterceptor
        >[0],
        mockRedis as unknown as RedisService,
      );
      const client: JwtPayload = {
        sub: 'cli-1',
        correo: 'cli@naviport.com',
        rol: RolUsuario.CLIENTE,
        nombre: 'Cliente',
      };
      const next: CallHandler = { handle: () => of({ ok: true }) };

      await lastValueFrom(
        interceptor.intercept(
          createContext('POST', '/api/v1/viajes', client),
          next,
        ),
      );
      expect(mockLogModel.create).not.toHaveBeenCalled();
      expect(mockRedis.registrarAuditoria).not.toHaveBeenCalled();

      expect(AuditoriaLog.name).toBe('AuditoriaLog');
    });
  });
});
