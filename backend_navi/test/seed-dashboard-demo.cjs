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
const demoVoyageCount = 72;
const demoShiftCount = 12;
const scansPerShift = demoVoyageCount / demoShiftCount;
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
    const shiftAnchors = [];
    for (let index = 0; index < demoVoyageCount; index++) {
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
      if (slot === 0) shiftAnchors.push(viaje.fechas.salida);
      // Keep each dependent record tied to the stored voyage on repeated runs.
      const codigoContenedor = reference('CARGA', index);
      const estadoAduana = index % 8 === 0 ? 'pendiente' : index % 2 === 0 ? 'liberado' : 'declarado';
      const manifiestoAduanero = {
        numeroDocumento: reference('BL', index),
        fechaEmision: viaje.fechas.salida,
        partidaArancelaria: '8471.30.00.00',
        estadoAduana,
      };
      const carga = await ensure(db.collection('cargas'), { codigoContenedor }, {
        codigoContenedor, viajeId: viaje._id, clienteId: cliente._id, tipo: slot % 2 ? 'Seco' : 'Refrigerado',
        pesoToneladas: viaje.resumenCarga.toneladas, valorFleteUSD: viaje.finanzas.ingresosEstimadosUSD,
        manifiestoAduanero, historialEventos: [],
      });
      await db.collection('cargas').updateOne({ codigoContenedor }, { $set: { manifiestoAduanero } });
      const scannedWithDamage = slot === 5 && viaje.estado === 'retrasado';
      await ensure(db.collection('imagenes'), {
        entidadId: carga._id,
        tipoEntidad: 'carga',
        operadorId: operador._id,
      }, {
        entidadId: carga._id,
        tipoEntidad: 'carga',
        operadorId: operador._id,
        viajeId: viaje._id,
        buqueNombre: ship.nombre,
        observaciones: 'DEMO · Escaneo asociado a ' + codigoContenedor,
        rutaArchivo: '/uploads/demo/' + codigoContenedor + '.jpg',
        resultadoIA: {
          codigoLeido: codigoContenedor,
          dañosDetectados: scannedWithDamage,
          confianza: 78 + (index * 7) % 23,
          estadoSello: scannedWithDamage ? 'sello_roto' : 'ok',
        },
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
    for (const [index, ship] of ships.entries()) {
      const descripcion = 'DEMO · Mantenimiento ' + reference('MANT', index);
      const programada = new Date(Date.UTC(year, month + index - 4, 8, 12));
      const completado = index % 3 === 0;
      await ensure(db.collection('mantenimientos'), { buqueId: ship._id, descripcion }, {
        buqueId: ship._id,
        tipo: index % 2 === 0 ? 'preventivo' : 'correctivo',
        descripcion,
        costoUSD: 4200 + index * 650,
        responsable: 'Equipo técnico de demostración',
        fechas: {
          programada,
          ...(completado ? { real: new Date(programada.getTime() + dayMs) } : {}),
        },
        estado: completado ? 'completado' : 'pendiente',
      });
    }
    for (let index = 0; index < demoShiftCount; index++) {
      const fechaInicio = new Date(shiftAnchors[index]);
      await ensure(db.collection('turnos'), { operadorId: operador._id, fechaInicio }, {
        operadorId: operador._id,
        tipoTurno: index % 2 === 0 ? 'Matutino' : 'Vespertino',
        horarioAsignado: index % 2 === 0 ? '08:00 - 16:00' : '16:00 - 00:00',
        fechaInicio,
        fechaFin: new Date(fechaInicio.getTime() + 8 * 60 * 60 * 1000),
        estado: 'finalizado',
        escaneosRealizados: scansPerShift,
        incidentesReportados: index % 3 === 0 ? 1 : 0,
        observacionesCierre: 'DEMO · Actividad agrupada por periodo',
      });
    }
    const activeShiftStart = new Date(Date.UTC(year, month, now.getUTCDate(), 8));
    await ensure(db.collection('turnos'), {
      operadorId: operador._id,
      tipoTurno: 'DEMO · Turno vigente',
      estado: 'activo',
    }, {
      operadorId: operador._id,
      tipoTurno: 'DEMO · Turno vigente',
      horarioAsignado: '08:00 - 16:00',
      fechaInicio: activeShiftStart,
      estado: 'activo',
      escaneosRealizados: scansPerShift,
      incidentesReportados: 0,
    });
    const quoteStates = ['pendiente', 'aprobada', 'rechazada', 'pendiente', 'aprobada', 'pendiente'];
    for (const [index, estado] of quoteStates.entries()) {
      const detalle = 'DEMO · Solicitud comercial ' + reference('COT', index);
      const createdAt = new Date(Date.UTC(year, month - (quoteStates.length - index), 10, 12));
      await ensure(db.collection('cotizaciones_web'), {
        clienteId: String(cliente._id),
        detalle,
      }, {
        clienteId: String(cliente._id),
        clienteNombre: cliente.nombre,
        origen: ports[index % ports.length].ciudad,
        destino: ports[(index + 1) % ports.length].ciudad,
        tipo: index % 2 === 0 ? 'seco' : 'refrigerado',
        cantidad: index + 1,
        detalle,
        estado,
        ...(estado === 'pendiente' ? {} : {
          mensaje: estado === 'aprobada' ? 'DEMO · Solicitud aprobada' : 'DEMO · Solicitud rechazada',
          ...(estado === 'aprobada' ? { montoUSD: 1800 + index * 250 } : {}),
          decididoEn: new Date(createdAt.getTime() + dayMs),
        }),
        createdAt,
        updatedAt: createdAt,
      });
    }
    if (alerts.length) await redis.sadd('alertas:activas', ...alerts);
    const counts = await Promise.all([
      db.collection('puertos').countDocuments({ nombre: /^DEMO ·/ }),
      db.collection('buques').countDocuments({ nombre: /^DEMO ·/ }),
      db.collection('viajes').countDocuments({ codigo: /^DEMO-VIAJE-/ }),
      db.collection('cargas').countDocuments({ codigoContenedor: /^DEMO-CARGA-/ }),
      db.collection('cargas').countDocuments({
        codigoContenedor: /^DEMO-CARGA-/,
        'manifiestoAduanero.numeroDocumento': { $exists: true },
      }),
      db.collection('incidentes').countDocuments({ descripcion: /^DEMO · Reprogramación/ }),
      db.collection('mantenimientos').countDocuments({ descripcion: /^DEMO · Mantenimiento/ }),
      db.collection('imagenes').countDocuments({ observaciones: /^DEMO · Escaneo asociado/ }),
      db.collection('turnos').countDocuments({
        $or: [
          { observacionesCierre: /^DEMO · Actividad agrupada/ },
          { tipoTurno: 'DEMO · Turno vigente' },
        ],
      }),
      db.collection('cotizaciones_web').countDocuments({ detalle: /^DEMO · Solicitud comercial/ }),
    ]);
    process.stdout.write(`Semilla de paneles: ${counts.join(' / ')} (puertos / buques / viajes / cargas / manifiestos / incidentes / mantenimientos / escaneos / turnos / cotizaciones), ${alerts.length} alertas activas.\n`);
  } finally {
    redis.disconnect();
    await connection.close();
  }
}

seed().catch(error => {
  process.stderr.write(`No se completó la semilla (${error.name}). Comprueba la configuración local.\n`);
  process.exitCode = 1;
});
