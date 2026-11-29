// Desde backend_navi: node --env-file=../.env test/seed-dashboard-demo.cjs
const mongoose = require('mongoose');
const Redis = require('ioredis');

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const demo = [
  ['Guayaquil', 'Ecuador', [-79.9, -2.27]],
  ['Manzanillo', 'México', [-104.32, 19.05]],
  ['Callao', 'Perú', [-77.15, -12.04]],
  ['Cartagena', 'Colombia', [-75.52, 10.39]],
  ['Balboa', 'Panamá', [-79.56, 8.96]],
  ['Puerto Limón', 'Costa Rica', [-83.03, 9.99]],
];
const vessels = ['Estrella', 'Marea', 'Alisio', 'Coral', 'Pacífico', 'Horizonte', 'Faro', 'Pelícano'];
const dayMs = 86_400_000;
const point = coordinates => ({ type: 'Point', coordinates });
const reference = (prefix, index) => `DEMO-${prefix}-${String(index + 1).padStart(3, '0')}`;

async function ensure(collection, key, data) {
  return collection.findOneAndUpdate(key, {
    $setOnInsert: { ...data, createdAt: new Date(), updatedAt: new Date() },
  }, { upsert: true, returnDocument: 'after' });
}

async function seed() {
  const uri = process.env.MONGO_URI;
  const redisHost = process.env.REDIS_HOST || 'localhost';
  if (!uri || !localHosts.has(new URL(uri).hostname) || !uri.startsWith('mongodb://') || !localHosts.has(redisHost)) {
    throw new Error('La semilla requiere MongoDB y Redis locales.');
  }
  const connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000 });
  const redis = new Redis({
    host: redisHost, port: Number(process.env.REDIS_PORT || 6379), password: process.env.REDIS_PASSWORD,
    lazyConnect: true, maxRetriesPerRequest: 1, retryStrategy: () => null,
  });
  try {
    const db = (await connection.asPromise()).db;
    const usuarios = db.collection('usuarios');
    const [cliente, operador] = await Promise.all([
      usuarios.findOne({ correo: 'contacto@garyindustries.com', rol: 'cliente' }),
      usuarios.findOne({ correo: 'operador@naviport.com', rol: 'operador' }),
    ]);
    if (!cliente || !operador) throw new Error('Inicia NaviPort para crear primero sus cuentas semilla.');
    await redis.connect();
    const ports = [];
    for (const [city, country, coordinates] of demo) {
      const nombre = 'DEMO · ' + city;
      ports.push(await ensure(db.collection('puertos'), { nombre }, { nombre, ciudad: city, pais: country, ubicacion: point(coordinates) }));
    }
    const ships = [];
    for (const [index, name] of vessels.entries()) {
      const imo = String(9900000 + index);
      const nombre = 'DEMO · ' + name;
      const ship = await ensure(db.collection('buques'), { imo, nombre }, {
        imo, nombre, tipo: 'Portacontenedores', capacidadToneladas: 850 + index * 55,
        bandera: 'Ecuador', capitan: 'Capitanía de demostración', estado: 'activo', estadoOperativo: 'en_ruta',
      });
      ships.push(ship);
    }
    const now = new Date();
    const month = now.getUTCMonth();
    const year = now.getUTCFullYear();
    const alerts = [];
    for (let index = 0; index < 72; index++) {
      const slot = index % 6;
      const offset = Math.floor(index / 6) - 11;
      const origin = ports[slot];
      const destination = ports[(slot + 1) % ports.length];
      const ship = ships[index % ships.length];
      const estado = offset < 0 || slot === 0 ? 'finalizado'
        : slot < 3 ? 'programado' : slot < 5 ? 'en_ruta' : 'retrasado';
      const salida = estado === 'programado' ? new Date(now.getTime() + slot * dayMs)
        : new Date(Date.UTC(year, month + offset, 2 + slot * 3, 12));
      const llegadaEstimada = new Date(salida.getTime() + (3 + (index * 3) % 8) * dayMs);
      const llegadaReal = estado === 'finalizado'
        ? new Date(Math.min(now.getTime(), llegadaEstimada.getTime() + ((index + slot) % 4 === 0 ? 1 : -1) * dayMs)) : undefined;
      const codigo = reference('VIAJE', index);
      const toneladas = 16 + (index * 17) % 13;
      const viaje = await ensure(db.collection('viajes'), { codigo }, {
        codigo, buqueId: ship._id, origenId: origin._id, destinoId: destination._id, estado,
        fechas: { salida, llegadaEstimada, ...(llegadaReal ? { llegadaReal } : {}) },
        ultimaPosicion: estado === 'finalizado' ? destination.ubicacion : origin.ubicacion,
        velocidadNudos: estado === 'en_ruta' ? 14 : 0,
        resumenCarga: { contenedores: 1, toneladas },
        finanzas: { ingresosEstimadosUSD: 1700 + toneladas * 35, costoOperativoUSD: 1100 + toneladas * 18 },
      });
      // Keep each dependent record tied to the stored voyage on repeated runs.
      const codigoContenedor = reference('CARGA', index);
      await ensure(db.collection('cargas'), { codigoContenedor }, {
        codigoContenedor, viajeId: viaje._id, clienteId: cliente._id, tipo: slot % 2 ? 'Seco' : 'Refrigerado',
        pesoToneladas: viaje.resumenCarga.toneladas, valorFleteUSD: viaje.finanzas.ingresosEstimadosUSD, historialEventos: [],
      });
      if (slot === 5) {
        const descripcion = 'DEMO · Reprogramación de atraque ' + codigo;
        await ensure(db.collection('incidentes'), { viajeId: viaje._id, descripcion }, {
          viajeId: viaje._id, buqueId: viaje.buqueId, operadorId: operador._id, codigoContenedor,
          descripcion, tipo: 'retraso', gravedad: 'media', estado: viaje.estado === 'retrasado' ? 'abierto' : 'resuelto',
          fecha: viaje.fechas.salida,
        });
        if (viaje.estado === 'retrasado') alerts.push('viaje_retrasado:' + codigo);
      }
    }
    if (alerts.length) await redis.sadd('alertas:activas', ...alerts);
    const counts = await Promise.all([
      db.collection('puertos').countDocuments({ nombre: /^DEMO ·/ }),
      db.collection('buques').countDocuments({ nombre: /^DEMO ·/ }),
      db.collection('viajes').countDocuments({ codigo: /^DEMO-VIAJE-/ }),
      db.collection('cargas').countDocuments({ codigoContenedor: /^DEMO-CARGA-/ }),
      db.collection('incidentes').countDocuments({ descripcion: /^DEMO · Reprogramación/ }),
    ]);
    process.stdout.write(`Semilla de paneles: ${counts.join(' / ')} (puertos / buques / viajes / cargas / incidentes), ${alerts.length} alerta.\n`);
  } finally {
    redis.disconnect();
    await connection.close();
  }
}

seed().catch(error => {
  process.stderr.write(`No se completó la semilla (${error.name}). Comprueba la configuración local.\n`);
  process.exitCode = 1;
});
