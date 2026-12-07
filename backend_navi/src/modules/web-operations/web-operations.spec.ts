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
import { WebAlertsService } from './web-operations.module';
import { WebAuditInterceptor } from './web-audit.interceptor';
import { RedisService } from '../../redis/redis.service';
import { AuditoriaLog } from '../../database/schemas/auditoria-log.schema';
import { RolUsuario } from '../../common/enums/rol.enum';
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
    };

    const gerenteUser: JwtPayload = {
      sub: new Types.ObjectId().toHexString(),
      correo: 'gerente@naviport.com',
      rol: RolUsuario.GERENTE,
      nombre: 'Gerente Flota',
    };

    beforeEach(async () => {
      jest.clearAllMocks();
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

    it('projects Redis alert stream events and lists persisted alerts', async () => {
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

    it('transitions alert state with optimistic guard and throws on invalid id or conflict', async () => {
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
          state: 'en_atencion',
        }),
      });

      const updated = await service.transition(
        alertId,
        'en_atencion',
        gerenteUser,
      );
      expect(updated.state).toBe('en_atencion');
    });
  });

  describe('WebAuditInterceptor', () => {
    const mockLogModel = {
      create: jest.fn().mockResolvedValue({}),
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

    it('records audit logs for admin mutations on fleet/trips/quotes/panels', async () => {
      const interceptor = new WebAuditInterceptor(
        mockLogModel as unknown as ConstructorParameters<
          typeof WebAuditInterceptor
        >[0],
      );
      const admin: JwtPayload = {
        sub: 'admin-1',
        correo: 'admin@naviport.com',
        rol: RolUsuario.ADMIN,
        nombre: 'Admin',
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
    });

    it('skips audit logging for non-admin users or unaudited endpoints', async () => {
      const interceptor = new WebAuditInterceptor(
        mockLogModel as unknown as ConstructorParameters<
          typeof WebAuditInterceptor
        >[0],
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

      expect(AuditoriaLog.name).toBe('AuditoriaLog');
    });
  });
});
