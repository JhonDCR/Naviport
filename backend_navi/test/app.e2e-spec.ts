import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import * as request from 'supertest';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { TrackingController } from '../src/modules/tracking/tracking.controller';
import { TrackingService } from '../src/modules/tracking/tracking.service';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { GoogleAuthService } from '../src/modules/auth/google-auth.service';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/modules/auth/guards/roles.guard';
import { RedisService } from '../src/redis/redis.service';
import { RolUsuario } from '../src/common/enums/rol.enum';
import {
  createCorsOriginValidator,
  createUploadsSecurityMiddleware,
  resolveAllowedOrigins,
} from '../src/main';

const TEST_JWT_SECRET = 'test_e2e_jwt_secret_naviport';

describe('NaviPort API HTTP Pipeline (e2e offline)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let tempUploadsDir: string;

  const mockRedisService = {
    obtenerSesion: jest.fn(),
  };

  const mockTrackingService = {
    listarTodasCargas: jest.fn().mockResolvedValue([
      {
        id: '672f0b9f91a24d0012ab34aa',
        codigoContenedor: '#CN-9823',
        tipo: 'Seco',
        pesoToneladas: 22.5,
      },
    ]),
    crearCarga: jest.fn().mockResolvedValue({
      id: '672f0b9f91a24d0012ab34bb',
      codigoContenedor: '#CN-5510',
      tipo: 'Seco',
      pesoToneladas: 20,
    }),
  };

  const mockAuthService = {
    actualizarPerfil: jest.fn().mockResolvedValue({
      id: '672f0b9f91a24d0012ab34c2',
      nombre: 'Cliente Demo',
    }),
  };

  const mockGoogleAuthService = {
    challenge: jest.fn(),
    login: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue?: string) =>
      key === 'JWT_SECRET' ? TEST_JWT_SECRET : defaultValue,
    ),
  };

  beforeAll(async () => {
    tempUploadsDir = join(tmpdir(), `naviport-e2e-uploads-${Date.now()}`);
    mkdirSync(join(tempUploadsDir, 'scans'), { recursive: true });
    writeFileSync(join(tempUploadsDir, 'scans', 'demo.txt'), 'scan-ok');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AppController, TrackingController, AuthController],
      providers: [
        AppService,
        JwtAuthGuard,
        RolesGuard,
        { provide: TrackingService, useValue: mockTrackingService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: GoogleAuthService, useValue: mockGoogleAuthService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    jwtService = moduleFixture.get<JwtService>(JwtService);

    const expressApp = moduleFixture.createNestApplication<NestExpressApplication>();
    const allowedOrigins = resolveAllowedOrigins();

    expressApp.use(
      helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      }),
    );
    expressApp.enableCors({
      origin: createCorsOriginValidator(allowedOrigins),
      credentials: true,
    });
    expressApp.use(
      '/uploads',
      createUploadsSecurityMiddleware({
        uploadsDir: tempUploadsDir,
        allowedOrigins,
        jwtService,
        jwtSecret: TEST_JWT_SECRET,
        redisService: mockRedisService,
      }),
    );
    expressApp.useStaticAssets(tempUploadsDir, {
      prefix: '/uploads/',
      dotfiles: 'deny',
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    });

    expressApp.setGlobalPrefix('api/v1');
    expressApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    expressApp.useGlobalInterceptors(new TransformInterceptor());
    expressApp.useGlobalFilters(new AllExceptionsFilter());
    await expressApp.init();
    app = expressApp;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
    rmSync(tempUploadsDir, { recursive: true, force: true });
  });

  it('/api/v1/health (GET) should return TransformInterceptor { success, message, data } envelope and Helmet headers', async () => {
    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/health')
      .expect(200);

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cross-origin-resource-policy']).toBe(
      'cross-origin',
    );
    expect(response.body).toEqual(
      expect.objectContaining({
        success: true,
        statusCode: 200,
        message: 'API de NaviPort operativa',
        data: {
          service: 'NaviPort Tracking API (OceanTrack)',
          status: 'online',
          version: '1.0.0',
        },
      }),
    );
    expect(typeof (response.body as { timestamp: string }).timestamp).toBe(
      'string',
    );
  });

  it('CORS allows configured frontend origins and blocks untrusted origins', async () => {
    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];

    const allowed = await request(httpServer)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:8100')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:8100',
    );

    const blocked = await request(httpServer)
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted-attacker.example')
      .expect(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('/uploads/ blocks path traversal and unauthorized requests while allowing JWT or authorized frontend Referer', async () => {
    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];

    // Path traversal blocked
    await request(httpServer)
      .get('/uploads/%2e%2e/package.json')
      .expect(403);

    // Anonymous access without token or allowed Origin/Referer blocked
    await request(httpServer).get('/uploads/scans/demo.txt').expect(401);

    // Authorized frontend <img> request via Referer succeeds with hardened headers
    const refererRes = await request(httpServer)
      .get('/uploads/scans/demo.txt')
      .set('Referer', 'http://localhost:8100/operador/inicio')
      .expect(200);
    expect(refererRes.text).toBe('scan-ok');
    expect(refererRes.headers['cross-origin-resource-policy']).toBe(
      'cross-origin',
    );
    expect(refererRes.headers['x-content-type-options']).toBe('nosniff');
    expect(refererRes.headers['access-control-allow-origin']).toBeUndefined();

    // Authenticated request via JWT query param succeeds
    const token = await jwtService.signAsync({
      sub: '672f0b9f91a24d0012ab34c1',
      correo: 'operador@naviport.com',
      rol: RolUsuario.OPERADOR,
      nombre: 'Operador Puerto',
    });
    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: RolUsuario.OPERADOR,
      activo: 'true',
    });

    const jwtRes = await request(httpServer)
      .get(`/uploads/scans/demo.txt?token=${encodeURIComponent(token)}`)
      .expect(200);
    expect(jwtRes.text).toBe('scan-ok');
  });

  it('/api/v1/cargas (GET) without Authorization header should be rejected with 401 by JwtAuthGuard and wrapped by AllExceptionsFilter', async () => {
    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/cargas')
      .expect(401);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 401,
        message: 'Token de autenticación no proporcionado',
        data: null,
      }),
    );
  });

  it('/api/v1/cargas (GET) with valid Operador JWT and active Redis session should return 200 wrapped response', async () => {
    const token = await jwtService.signAsync({
      sub: '672f0b9f91a24d0012ab34c1',
      correo: 'operador@naviport.com',
      rol: RolUsuario.OPERADOR,
      nombre: 'Operador Puerto',
    });

    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: RolUsuario.OPERADOR,
      activo: 'true',
    });

    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/cargas')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: true,
        statusCode: 200,
        message: 'Cargas obtenidas correctamente',
        data: [
          expect.objectContaining({
            codigoContenedor: '#CN-9823',
          }),
        ],
      }),
    );
  });

  it('/api/v1/cargas (GET) with Cliente JWT should be rejected with 403 by RolesGuard', async () => {
    const token = await jwtService.signAsync({
      sub: '672f0b9f91a24d0012ab34c2',
      correo: 'cliente@naviport.com',
      rol: RolUsuario.CLIENTE,
      nombre: 'Cliente Demo',
    });

    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: RolUsuario.CLIENTE,
      activo: 'true',
    });

    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/cargas')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 403,
        data: null,
      }),
    );
  });

  it('/api/v1/auth/perfil (PATCH) rejects operator-only fields in detallesPerfil via ValidationPipe', async () => {
    const token = await jwtService.signAsync({
      sub: '672f0b9f91a24d0012ab34c2',
      correo: 'cliente@naviport.com',
      rol: RolUsuario.CLIENTE,
      nombre: 'Cliente Demo',
    });
    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: RolUsuario.CLIENTE,
      activo: 'true',
    });

    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .patch('/api/v1/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .send({
        nombre: 'Cliente Demo',
        detallesPerfil: {
          empresa: 'Mi Empresa',
          turno: 'Nocturno',
          idEmpleado: 'OP-9999',
        },
      })
      .expect(400);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        data: null,
      }),
    );
    expect(mockAuthService.actualizarPerfil).not.toHaveBeenCalled();
  });

  it('/api/v1/cargas (POST) with non-whitelisted extra property should return 400 from ValidationPipe and AllExceptionsFilter', async () => {
    const token = await jwtService.signAsync({
      sub: '672f0b9f91a24d0012ab34c3',
      correo: 'admin@naviport.com',
      rol: RolUsuario.ADMIN,
      nombre: 'Admin NaviPort',
    });

    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: RolUsuario.ADMIN,
      activo: 'true',
    });

    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .post('/api/v1/cargas')
      .set('Authorization', `Bearer ${token}`)
      .send({
        viajeId: '672f0b9f91a24d0012ab34cd',
        clienteId: '672f0b9f91a24d0012ab34ca',
        codigoContenedor: '#CN-5510',
        tipo: 'Seco',
        pesoToneladas: 20,
        campoNoPermitido: 'inyeccion',
      })
      .expect(400);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        data: null,
      }),
    );
    expect((response.body as { message: string }).message).toContain(
      'campoNoPermitido',
    );
    expect(mockTrackingService.crearCarga).not.toHaveBeenCalled();
  });

  it('/api/v1/cargas (GET) masks internal 500 errors via AllExceptionsFilter without leaking exception message', async () => {
    const token = await jwtService.signAsync({
      sub: '672f0b9f91a24d0012ab34c1',
      correo: 'operador@naviport.com',
      rol: RolUsuario.OPERADOR,
      nombre: 'Operador Puerto',
    });
    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: RolUsuario.OPERADOR,
      activo: 'true',
    });
    mockTrackingService.listarTodasCargas.mockRejectedValueOnce(
      new Error('SENSITIVE_DB_PASSWORD_LEAK'),
    );

    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/cargas')
      .set('Authorization', `Bearer ${token}`)
      .expect(500);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 500,
        message: 'Error interno del servidor',
        data: null,
      }),
    );
    expect((response.body as { message: string }).message).not.toContain(
      'SENSITIVE_DB_PASSWORD_LEAK',
    );
  });

  it('/api/v1/ruta-inexistente (GET) should return 404 wrapped by AllExceptionsFilter', async () => {
    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/ruta-inexistente')
      .expect(404);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 404,
        data: null,
      }),
    );
  });
});
