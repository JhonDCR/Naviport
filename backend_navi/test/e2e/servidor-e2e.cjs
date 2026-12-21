/**
 * Arranca la API compilada (dist/) sobre la base `naviport_e2e` y Redis índice 15, en el puerto 3100,
 * para las pruebas de navegador (Playwright, frontend_navi/e2e). Antes de arrancar vacía esa base y ese
 * índice: el seeder vuelve a crear los datos y cuentas de ejemplo, así cada corrida parte del mismo estado.
 *
 * Uso: `npm run e2e:servidor` (compila y arranca). Ctrl+C lo detiene.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const Redis = require('ioredis');
const { MongoClient } = require('mongodb');
const { RAIZ_BACKEND } = require('./entorno-e2e.cjs'); // fija MONGO_URI, REDIS_DB y JWT_SECRET de prueba

const PUERTO = process.env.E2E_API_PORT ?? '3100';
const ORIGENES_FRONT = process.env.E2E_FRONT_ORIGINS ?? 'http://localhost:4300,http://127.0.0.1:4300';

async function vaciar() {
  const mongo = await MongoClient.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  const db = mongo.db();
  if (!db.databaseName.endsWith('_e2e')) throw new Error('E2E: base inesperada, no se borra.');
  await db.dropDatabase();
  await mongo.close();

  const redis = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB),
    maxRetriesPerRequest: 1,
  });
  await redis.flushdb();
  redis.disconnect();
}

async function main() {
  await vaciar();
  const api = spawn(process.execPath, [path.join(RAIZ_BACKEND, 'dist', 'main.js')], {
    cwd: RAIZ_BACKEND,
    stdio: 'inherit',
    env: { ...process.env, APP_PORT: PUERTO, CORS_ORIGINS: ORIGENES_FRONT },
  });
  const detener = () => api.kill('SIGTERM');
  process.on('SIGINT', detener);
  process.on('SIGTERM', detener);
  api.on('exit', (codigo) => process.exit(codigo ?? 0));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
