/**
 * Entorno aislado para las pruebas E2E contra MongoDB y Redis reales.
 *
 * - Mongo: misma instancia que `MONGO_URI` (o `E2E_MONGO_URI`), pero en la base `naviport_e2e`.
 * - Redis: misma instancia, índice lógico 15 (`E2E_REDIS_DB`). Nunca el 0 que usa la app.
 *
 * Las pruebas borran esa base y ese índice al empezar y al terminar; por eso se niega a correr
 * si la base no termina en `_e2e` o si el índice de Redis es 0.
 *
 * Se carga como `setupFiles` de Jest y desde `servidor-e2e.cjs` (Playwright).
 */
const path = require('node:path');
const { config } = require('dotenv');

const RAIZ_BACKEND = path.resolve(__dirname, '..', '..');

function conBaseDeDatos(uri, nombre) {
  const coincide = /^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/[^?]*)?(\?.*)?$/.exec(uri);
  if (!coincide) {
    throw new Error('E2E: MONGO_URI no tiene el formato mongodb://host[:puerto]/base');
  }
  return `${coincide[1]}/${nombre}${coincide[2] ?? ''}`;
}

function prepararEntornoE2E() {
  if (process.env.NAVIPORT_E2E_LISTO === '1') {
    return;
  }
  // Las variables ya definidas (CI) ganan; si no, las del .env de la raíz y del backend.
  config({ path: path.join(RAIZ_BACKEND, '..', '.env'), quiet: true });
  config({ path: path.join(RAIZ_BACKEND, '.env'), quiet: true });

  const base = process.env.E2E_MONGO_DB ?? 'naviport_e2e';
  if (!base.endsWith('_e2e')) {
    throw new Error(`E2E: la base "${base}" debe terminar en _e2e (las pruebas la borran).`);
  }
  const redisDb = process.env.E2E_REDIS_DB ?? '15';
  if (!/^\d+$/.test(redisDb) || redisDb === '0') {
    throw new Error('E2E: E2E_REDIS_DB debe ser un índice de Redis distinto de 0.');
  }

  const uriOrigen = process.env.E2E_MONGO_URI ?? process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/naviport';
  process.env.MONGO_URI = conBaseDeDatos(uriOrigen, base);
  process.env.REDIS_DB = redisDb;
  process.env.REDIS_HOST ??= '127.0.0.1';
  process.env.JWT_SECRET ??= 'naviport_e2e_jwt_secret_solo_pruebas';
  process.env.JWT_EXPIRES_IN ??= '1h';
  process.env.NAVIPORT_E2E_LISTO = '1';
}

prepararEntornoE2E();

module.exports = { prepararEntornoE2E, conBaseDeDatos, RAIZ_BACKEND };
