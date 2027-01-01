import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import {
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { resolveJwtExpiresIn } from './auth.module';
import { isSessionTokenActive } from './session-registry.util';
import { AuditoriaLog, Turno, Usuario } from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';
import { RolUsuario } from '../../common/enums/rol.enum';
import { UpdatePerfilDto } from './dto/auth.dto';

describe('AuthService', () => {
  let service: AuthService;

  const mockRedisService = {
    guardarSesion: jest.fn(),
    obtenerSesion: jest.fn().mockResolvedValue(null),
    revocarSesion: jest.fn(),
    verificarYRegistrarIntentoLogin: jest.fn().mockResolvedValue({
      permitido: true,
      intentos: 1,
      restantes: 4,
    }),
    limpiarIntentosLogin: jest.fn(),
    registrarAuditoria: jest.fn().mockResolvedValue(undefined),
    obtenerAuditoria: jest.fn().mockResolvedValue([]),
    guardarTurnoActivo: jest.fn().mockResolvedValue(undefined),
    obtenerTurnoActivo: jest.fn().mockResolvedValue(null),
    eliminarTurnoActivo: jest.fn().mockResolvedValue(undefined),
  };

  const mockJwtService = {
    signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
  };

  const mockUsuarioModel = {
    findOne: jest.fn(),
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
  };

  const mockTurnoModel = {
    updateMany: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
    }),
    create: jest.fn().mockResolvedValue({
      _id: 'turno-1',
      tipoTurno: 'Matutino',
      horarioAsignado: '08:00 - 16:00',
      fechaInicio: new Date(),
      estado: 'activo',
    }),
    findOne: jest.fn(),
    find: jest.fn(),
  };

  const mockAuditoriaLogModel = {
    create: jest.fn().mockResolvedValue({}),
    find: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue([]),
          }),
        }),
      }),
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockRedisService.obtenerSesion.mockResolvedValue(null);
    mockJwtService.signAsync.mockResolvedValue('mock-jwt-token');
    mockRedisService.verificarYRegistrarIntentoLogin.mockResolvedValue({
      permitido: true,
      intentos: 1,
      restantes: 4,
    });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getModelToken(Usuario.name), useValue: mockUsuarioModel },
        { provide: getModelToken(Turno.name), useValue: mockTurnoModel },
        {
          provide: getModelToken(AuditoriaLog.name),
          useValue: mockAuditoriaLogModel,
        },
        { provide: JwtService, useValue: mockJwtService },
        { provide: RedisService, useValue: mockRedisService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should authenticate valid user and store session in Redis (sesion:{idUsuario})', async () => {
    const hash = await bcrypt.hash('naviport123', 10);
    mockUsuarioModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: '672f0b9f91a24d0012ab34cd',
        nombre: 'Gary Industries',
        correo: 'contacto@garyindustries.com',
        password_hash: hash,
        rol: RolUsuario.CLIENTE,
        detallesPerfil: { empresa: 'Gary Industries' },
        preferencias: { notificacionesPush: true, modoOscuro: false, idioma: 'es' },
        activo: true,
      }),
    });

    const result = await service.login({
      correo: 'contacto@garyindustries.com',
      password: 'naviport123',
    });

    expect(result.accessToken).toBe('mock-jwt-token');
    expect(mockRedisService.limpiarIntentosLogin).toHaveBeenCalledWith(
      'contacto@garyindustries.com',
    );
    expect(mockRedisService.guardarSesion).toHaveBeenCalledWith(
      '672f0b9f91a24d0012ab34cd',
      expect.objectContaining({
        rol: RolUsuario.CLIENTE,
        activo: 'true',
      }),
    );
    const savedSession = mockRedisService.guardarSesion.mock.calls[0][1] as {
      token: string;
    };
    expect(isSessionTokenActive(savedSession.token, 'mock-jwt-token')).toBe(
      true,
    );
  });

  it('should support concurrent web and mobile sessions and revoke only the logged-out session', async () => {
    const hash = await bcrypt.hash('naviport123', 10);
    const userId = '672f0b9f91a24d0012ab34cf';
    const userDoc = {
      _id: userId,
      nombre: 'Operador Concurrente',
      correo: 'op@naviport.com',
      password_hash: hash,
      rol: RolUsuario.OPERADOR,
      detallesPerfil: {},
      preferencias: { notificacionesPush: true, modoOscuro: false, idioma: 'es' },
      activo: true,
    };
    mockUsuarioModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(userDoc),
    });

    const sessionStore: {
      current: { token: string; rol: string; activo: string } | null;
    } = { current: null };
    mockRedisService.obtenerSesion.mockImplementation(() =>
      Promise.resolve(sessionStore.current),
    );
    mockRedisService.guardarSesion.mockImplementation(
      (_id: string, data: { token: string; rol: string; activo: string }) => {
        sessionStore.current = data;
        return Promise.resolve();
      },
    );
    mockRedisService.revocarSesion.mockImplementation(() => {
      sessionStore.current = null;
      return Promise.resolve();
    });

    const signedPayloads: Array<{ jti: string; canal: string }> = [];
    mockJwtService.signAsync.mockImplementation(
      (payload: { jti: string; canal: string }) => {
        signedPayloads.push(payload);
        return Promise.resolve(`jwt-${payload.canal}-${payload.jti}`);
      },
    );

    const webLogin = await service.login(
      { correo: 'op@naviport.com', password: 'naviport123' },
      'web',
    );
    const mobileLogin = await service.login(
      { correo: 'op@naviport.com', password: 'naviport123' },
      'movil',
    );

    expect(sessionStore.current).not.toBeNull();
    expect(
      isSessionTokenActive(
        sessionStore.current?.token,
        webLogin.accessToken,
        signedPayloads[0].jti,
      ),
    ).toBe(true);
    expect(
      isSessionTokenActive(
        sessionStore.current?.token,
        mobileLogin.accessToken,
        signedPayloads[1].jti,
      ),
    ).toBe(true);

    // Logout web session only: mobile session stays active
    await service.logout(userId, signedPayloads[0].jti);
    expect(mockRedisService.revocarSesion).not.toHaveBeenCalled();
    expect(
      isSessionTokenActive(
        sessionStore.current?.token,
        webLogin.accessToken,
        signedPayloads[0].jti,
      ),
    ).toBe(false);
    expect(
      isSessionTokenActive(
        sessionStore.current?.token,
        mobileLogin.accessToken,
        signedPayloads[1].jti,
      ),
    ).toBe(true);

    // Logout last remaining session: revokes key in Redis
    await service.logout(userId, signedPayloads[1].jti);
    expect(mockRedisService.revocarSesion).toHaveBeenCalledWith(userId);
  });

  it('should prevent cliente from overwriting operator profile fields in actualizarPerfil', async () => {
    const userId = '672f0b9f91a24d0012ab34d0';
    const userDoc = {
      _id: userId,
      nombre: 'Cliente Demo',
      rol: RolUsuario.CLIENTE,
      detallesPerfil: {
        empresa: 'Original Corp',
        turno: undefined as string | undefined,
        idEmpleado: undefined as string | undefined,
      },
      save: jest.fn().mockResolvedValue(true),
    };

    mockUsuarioModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(userDoc),
      })
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(userDoc),
          }),
        }),
      });

    const maliciousDto = {
      nombre: 'Cliente Actualizado',
      detallesPerfil: {
        empresa: 'Importadora Segura S.A.',
        telefono: '+593 99 000 1111',
        turno: 'Nocturno',
        horarioTurno: '00:00 - 08:00',
        turnoActivo: true,
        idEmpleado: 'OP-9999',
        codigoEmpleado: 'OP-9999',
        muelleAsignado: 'Muelle 1',
        zonaAsignada: 'Patio A',
      },
    } as unknown as UpdatePerfilDto;

    await service.actualizarPerfil(userId, maliciousDto);

    expect(userDoc.detallesPerfil.empresa).toBe('Importadora Segura S.A.');
    expect(
      (userDoc.detallesPerfil as Record<string, unknown>).telefono,
    ).toBe('+593 99 000 1111');
    expect(userDoc.detallesPerfil.turno).toBeUndefined();
    expect(userDoc.detallesPerfil.idEmpleado).toBeUndefined();
    expect(
      (userDoc.detallesPerfil as Record<string, unknown>).codigoEmpleado,
    ).toBeUndefined();
    expect(
      (userDoc.detallesPerfil as Record<string, unknown>).muelleAsignado,
    ).toBeUndefined();
    expect(
      (userDoc.detallesPerfil as Record<string, unknown>).zonaAsignada,
    ).toBeUndefined();
  });

  it('should resolve JWT_EXPIRES_IN from ConfigService with 24h fallback', () => {
    expect(resolveJwtExpiresIn(new ConfigService({}))).toBe('24h');
    expect(resolveJwtExpiresIn(new ConfigService({ JWT_EXPIRES_IN: '12h' }))).toBe(
      '12h',
    );
    expect(
      resolveJwtExpiresIn(new ConfigService({ JWT_EXPIRES_IN: '3600' })),
    ).toBe(3600);
  });

  it('should block login with 429 when Redis rate limit is exceeded', async () => {
    mockRedisService.verificarYRegistrarIntentoLogin.mockResolvedValueOnce({
      permitido: false,
      intentos: 6,
      restantes: 0,
    });

    await expect(
      service.login({
        correo: 'ataque@naviport.com',
        password: 'wrongpassword',
      }),
    ).rejects.toThrow(HttpException);
  });

  it('should force RolUsuario.CLIENTE on public registration even if ADMIN role is sent', async () => {
    mockUsuarioModel.findOne.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      }),
    });
    mockUsuarioModel.create.mockImplementation((doc: Record<string, unknown>) =>
      Promise.resolve({ _id: 'new-user-id', ...doc }),
    );

    const created = await service.registrarUsuario(
      {
        nombre: 'Usuario Externo',
        correo: 'externo@empresa.com',
        password: 'password123',
        rol: RolUsuario.ADMIN,
      },
      false,
    );

    expect(created.rol).toBe(RolUsuario.CLIENTE);
  });

  it('guarda la versión de las políticas aceptada con la fecha del servidor', async () => {
    mockUsuarioModel.findOne.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      }),
    });
    const dto = {
      nombre: 'Ana',
      correo: 'ana@empresa.com',
      password: 'password123',
      politicasAceptadas: '2026-12-31',
    };

    await service.registrarUsuario(dto, false);
    expect(mockUsuarioModel.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        politicasAceptadas: { version: '2026-12-31', fecha: expect.any(Date) },
      }),
    );

    await service.registrarUsuario(dto, true, 'admin');
    expect(mockUsuarioModel.create).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ politicasAceptadas: expect.anything() }),
    );
  });

  it('should reject login when user is suspended', async () => {
    mockUsuarioModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: '672f0b9f91a24d0012ab34cd',
        correo: 'suspendido@naviport.com',
        activo: false,
      }),
    });

    await expect(
      service.login({
        correo: 'suspendido@naviport.com',
        password: 'naviport123',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject login with invalid credentials', async () => {
    mockUsuarioModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.login({
        correo: 'inexistente@naviport.com',
        password: 'wrongpassword',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should revoke Redis session immediately when suspending a user', async () => {
    mockUsuarioModel.findByIdAndUpdate.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: '672f0b9f91a24d0012ab34cd',
            activo: false,
          }),
        }),
      }),
    });

    await service.cambiarEstadoUsuario('672f0b9f91a24d0012ab34cd', false);
    expect(mockRedisService.revocarSesion).toHaveBeenCalledWith(
      '672f0b9f91a24d0012ab34cd',
    );
  });

  it('should create Turno in MongoDB and cache active shift in Redis when starting shift', async () => {
    const mockSave = jest.fn().mockResolvedValue(true);
    const opId = '672f0b9f91a24d0012ab34ce';

    mockUsuarioModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: opId,
        nombre: 'Javier Mendoza',
        detallesPerfil: { turno: 'Matutino', horarioTurno: '08:00 - 16:00' },
        save: mockSave,
      }),
    });

    const result = await service.controlarTurno(opId, {
      turnoActivo: true,
      turno: 'Matutino',
      horarioTurno: '08:00 - 16:00',
    });

    expect(result.turnoActivo).toBe(true);
    expect(mockTurnoModel.create).toHaveBeenCalled();
    expect(mockRedisService.guardarTurnoActivo).toHaveBeenCalledWith(
      opId,
      expect.objectContaining({
        turnoId: 'turno-1',
        tipoTurno: 'Matutino',
      }),
    );
    expect(mockAuditoriaLogModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: 'INICIAR_TURNO',
        entidad: 'turnos',
      }),
    );
  });

  describe('cambiarPassword', () => {
    const userId = '672f0b9f91a24d0012ab34cf';
    const registro = (ids: string[]) =>
      JSON.stringify({
        v: 2,
        sessions: Object.fromEntries(
          ids.map((id) => [id, { token: `tok-${id}`, canal: 'web', createdAt: '2026-12-01T00:00:00.000Z' }]),
        ),
      });

    beforeEach(async () => {
      const hash = await bcrypt.hash('actual123', 4);
      mockUsuarioModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ _id: userId, password_hash: hash, save: jest.fn() }),
      });
    });

    it('cierra las demás sesiones y conserva la del dispositivo que cambió la contraseña', async () => {
      mockRedisService.obtenerSesion.mockResolvedValueOnce({ token: registro(['actual', 'movil', 'otra']), rol: 'cliente', activo: 'true' });
      const result = await service.cambiarPassword(userId, { passwordActual: 'actual123', passwordNueva: 'NuevaSegura1' }, 'actual');

      expect(result).toEqual({ actualizado: true, otrasSesionesCerradas: true });
      const guardada = mockRedisService.guardarSesion.mock.calls.at(-1)?.[1] as { token: string };
      expect(Object.keys(JSON.parse(guardada.token).sessions)).toEqual(['actual']);
      expect(mockRedisService.revocarSesion).not.toHaveBeenCalled();
    });

    it('si no identifica la sesión actual, revoca todas por seguridad', async () => {
      mockRedisService.obtenerSesion.mockResolvedValueOnce({ token: registro(['a', 'b']), rol: 'cliente', activo: 'true' });
      await service.cambiarPassword(userId, { passwordActual: 'actual123', passwordNueva: 'NuevaSegura1' });
      expect(mockRedisService.revocarSesion).toHaveBeenCalledWith(userId);
    });

    it('con una sola sesión (la actual) no cambia nada en Redis', async () => {
      mockRedisService.obtenerSesion.mockResolvedValueOnce({ token: registro(['actual']), rol: 'cliente', activo: 'true' });
      const result = await service.cambiarPassword(userId, { passwordActual: 'actual123', passwordNueva: 'NuevaSegura1' }, 'actual');
      expect(result.otrasSesionesCerradas).toBe(false);
      expect(mockRedisService.guardarSesion).not.toHaveBeenCalled();
    });
  });
});
