import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import * as request from 'supertest';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { TrackingController } from '../src/modules/tracking/tracking.controller';
import { TrackingService } from '../src/modules/tracking/tracking.service';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/modules/auth/guards/roles.guard';
import { RedisService } from '../src/redis/redis.service';
import { RolUsuario } from '../src/common/enums/rol.enum';

const TEST_JWT_SECRET = 'test_e2e_jwt_secret_naviport';

describe('NaviPort API HTTP Pipeline (e2e offline)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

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

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue?: string) =>
      key === 'JWT_SECRET' ? TEST_JWT_SECRET : defaultValue,
    ),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: TEST_JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AppController, TrackingController],
      providers: [
        AppService,
        JwtAuthGuard,
        RolesGuard,
        { provide: TrackingService, useValue: mockTrackingService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    jwtService = moduleFixture.get<JwtService>(JwtService);

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalInterceptors(new TransformInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('/api/v1/health (GET) should return TransformInterceptor { success, message, data } envelope', async () => {
    const httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(httpServer)
      .get('/api/v1/health')
      .expect(200);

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
