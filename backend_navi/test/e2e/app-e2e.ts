/**
 * Arranque común de las pruebas E2E con MongoDB y Redis reales (ver entorno-e2e.cjs): base `naviport_e2e`
 * vacía, Redis índice 15 vacío, la app completa (AppModule) con el mismo pipeline que producción y cuentas de
 * prueba con una contraseña aleatoria por corrida.
 */
import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { mkdtempSync, rmSync } from 'fs';
import Redis from 'ioredis';
import { Connection, Model } from 'mongoose';
import { tmpdir } from 'os';
import { join } from 'path';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';
import { RolUsuario } from '../../src/common/enums/rol.enum';
import { Usuario } from '../../src/database/schemas/usuario.schema';
import { configurarApp } from '../../src/main';

export interface EntornoE2E {
  app: INestApplication;
  http: ReturnType<INestApplication['getHttpServer']>;
  conexion: Connection;
  clave: string;
  /** Crea cuentas activas con la clave de la corrida; devuelve sus ids en el mismo orden. */
  crearUsuarios(filas: Array<{ correo: string; rol: RolUsuario; nombre?: string }>): Promise<string[]>;
  login(correo: string, plataforma?: string, clave?: string): Promise<request.Response>;
  token(correo: string, plataforma?: string): Promise<string>;
  cerrar(): Promise<void>;
}

export const conToken = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function levantarAppE2E(
  ajustar: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<EntornoE2E> {
  const redis = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB),
    maxRetriesPerRequest: 1,
  });
  await redis.flushdb();

  const modulo = await ajustar(Test.createTestingModule({ imports: [AppModule] })).compile();
  const conexion = modulo.get<Connection>(getConnectionToken());
  if (!conexion.name.endsWith('_e2e')) throw new Error(`E2E: base inesperada (${conexion.name}).`);
  await conexion.dropDatabase();

  const app = modulo.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  const uploadsDir = mkdtempSync(join(tmpdir(), 'naviport-e2e-'));
  configurarApp(app, { uploadsDir });
  await app.init(); // el seeder llena la base vacía con puertos, buques y viajes de ejemplo
  const http = app.getHttpServer();

  const clave = `E2e-${randomBytes(9).toString('base64url')}`;
  const usuarios = modulo.get<Model<Usuario>>(getModelToken(Usuario.name));

  const login = (correo: string, plataforma = 'web', claveUsada = clave) =>
    request(http).post('/api/v1/auth/login').set('x-client-platform', plataforma).send({ correo, password: claveUsada });

  return {
    app,
    http,
    conexion,
    clave,
    async crearUsuarios(filas) {
      const hash = await bcrypt.hash(clave, 10);
      const creados = await usuarios.insertMany(
        filas.map((f) => ({ nombre: f.nombre ?? `E2E ${f.rol}`, correo: f.correo, password_hash: hash, rol: f.rol, activo: true })),
      );
      return creados.map((u) => String(u._id));
    },
    login,
    async token(correo, plataforma = 'web') {
      const res = await login(correo, plataforma);
      if (res.status !== 200) throw new Error(`E2E: login de ${correo} devolvió ${res.status}`);
      return (res.body as { data: { accessToken: string } }).data.accessToken;
    },
    async cerrar() {
      await conexion.dropDatabase();
      await redis.flushdb();
      redis.disconnect();
      await app.close();
      rmSync(uploadsDir, { recursive: true, force: true });
    },
  };
}
