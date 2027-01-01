/**
 * E2E de P2/P3 con MongoDB y Redis reales: historial de posiciones (serie temporal `posiciones`),
 * flota por encuadre (`bbox`) y consulta incremental (`desde`), y el camino notificación → push con un
 * proveedor de prueba en lugar de FCM.
 */
import * as request from 'supertest';
import { RolUsuario } from '../src/common/enums/rol.enum';
import { Viaje } from '../src/database/schemas/viaje.schema';
import { PROVEEDOR_PUSH, type MensajePush, type ProveedorPush } from '../src/modules/push/push.types';
import { conToken as con, levantarAppE2E, type EntornoE2E } from './e2e/app-e2e';

const TOKEN_TELEFONO = 'e2e-fcm-token-0123456789:abcdefghijklmnop';

class ProveedorPushDePrueba implements ProveedorPush {
  readonly nombre = 'prueba';
  readonly activo = true;
  readonly enviados: Array<{ tokens: string[]; mensaje: MensajePush }> = [];
  enviar(tokens: string[], mensaje: MensajePush) {
    this.enviados.push({ tokens, mensaje });
    return Promise.resolve({ enviados: tokens.length, tokensInvalidos: [] });
  }
}

const esperar = async (condicion: () => boolean, ms = 3000) => {
  const limite = Date.now() + ms;
  while (!condicion() && Date.now() < limite) await new Promise((r) => setTimeout(r, 50));
};

describe('Geo P2/P3 y push (E2E, Mongo + Redis reales)', () => {
  const proveedor = new ProveedorPushDePrueba();
  let e2e: EntornoE2E;
  let http: EntornoE2E['http'];
  let tGerente: string;
  let tCliente: string;
  let idCliente: string;
  let viaje: Viaje & { _id: unknown };

  beforeAll(async () => {
    e2e = await levantarAppE2E((b) => b.overrideProvider(PROVEEDOR_PUSH).useValue(proveedor));
    http = e2e.http;
    [idCliente] = await e2e.crearUsuarios([
      { correo: 'e2e.push.cliente@naviport.test', rol: RolUsuario.CLIENTE },
      { correo: 'e2e.geo.gerente@naviport.test', rol: RolUsuario.GERENTE },
    ]);
    tCliente = await e2e.token('e2e.push.cliente@naviport.test', 'movil');
    tGerente = await e2e.token('e2e.geo.gerente@naviport.test');
    viaje = (await e2e.conexion.collection<Viaje>('viajes').findOne({})) as Viaje & { _id: unknown };
  });

  afterAll(() => e2e?.cerrar());

  it('una posición de telemetría queda en la flota, en el historial y en viajes.ultimaPosicion', async () => {
    const idViaje = String(viaje._id);
    const posicion = { lat: -2.3, lng: -80.5, rumbo: 120, velocidadNudos: 16 };
    const put = await request(http).put(`/api/v1/geo/flota/${idViaje}/posicion`).set(con(tGerente)).send(posicion);
    expect(put.status).toBe(200);
    // Simulación en otro océano: queda fuera del encuadre del Pacífico ecuatoriano.
    await request(http).put('/api/v1/geo/flota/demo-asia/posicion').set(con(tGerente)).send({ lat: 31, lng: 122, rumbo: 90, velocidadNudos: 14, simulado: true });

    const toda = await request(http).get('/api/v1/geo/flota').set(con(tGerente));
    expect(toda.body.data.map((p: { viajeId: string }) => p.viajeId).sort()).toEqual([idViaje, 'demo-asia'].sort());

    const encuadre = await request(http).get('/api/v1/geo/flota').query({ bbox: '-90,-10,-70,5' }).set(con(tGerente));
    expect(encuadre.status).toBe(200);
    expect(encuadre.body.data.map((p: { viajeId: string }) => p.viajeId)).toEqual([idViaje]);

    const futuro = await request(http).get('/api/v1/geo/flota').query({ desde: new Date(Date.now() + 60_000).toISOString() }).set(con(tGerente));
    expect(futuro.body.data).toEqual([]);
    expect((await request(http).get('/api/v1/geo/flota').query({ bbox: '0,40,10,10' }).set(con(tGerente))).status).toBe(400);

    const historial = await request(http).get(`/api/v1/geo/flota/${idViaje}/historial`).set(con(tGerente));
    expect(historial.status).toBe(200);
    expect(historial.body.data.puntos).toEqual([expect.objectContaining({ lng: -80.5, lat: -2.3, fuente: 'telemetria' })]);

    const persistido = await e2e.conexion.collection<Viaje>('viajes').findOne({ _id: viaje._id } as never);
    expect(persistido?.ultimaPosicion).toEqual(expect.objectContaining({ coordinates: [-80.5, -2.3], fuente: 'telemetria' }));

    // La colección es de series temporales de verdad (no una colección normal con ese nombre).
    const [info] = await e2e.conexion.db!.listCollections({ name: 'posiciones' }).toArray();
    expect(info?.type).toBe('timeseries');

    expect((await request(http).get(`/api/v1/geo/flota/${idViaje}/historial`).set(con(tCliente))).status).toBe(403);
  });

  it('un evento en el timeline de su carga llega como push al teléfono del cliente', async () => {
    const registro = await request(http)
      .post('/api/v1/notificaciones-push/dispositivos')
      .set(con(tCliente))
      .send({ token: TOKEN_TELEFONO, plataforma: 'android' });
    expect(registro.status).toBe(201);
    expect(registro.body.data).toEqual(expect.objectContaining({ proveedor: 'prueba', activo: true, dispositivos: [expect.objectContaining({ plataforma: 'android' })] }));
    expect(JSON.stringify(registro.body.data)).not.toContain(TOKEN_TELEFONO);

    const carga = await request(http).post('/api/v1/cargas').set(con(tGerente)).send({
      viajeId: String(viaje._id), clienteId: idCliente, codigoContenedor: '#E2E-PUSH', tipo: 'Seco', pesoToneladas: 10,
    });
    expect(carga.status).toBe(201);
    proveedor.enviados.length = 0;

    const idCarga = String(carga.body.data.id ?? carga.body.data._id);
    const evento = await request(http).post(`/api/v1/cargas/${idCarga}/eventos`).set(con(tGerente)).send({
      estado: 'En aduana de destino', ubicacion: 'Puerto de Guayaquil (ECU)',
    });
    expect(evento.status).toBe(201);

    await esperar(() => proveedor.enviados.length > 0);
    expect(proveedor.enviados).toEqual([{
      tokens: [TOKEN_TELEFONO],
      mensaje: expect.objectContaining({
        titulo: '#E2E-PUSH: En aduana de destino',
        datos: expect.objectContaining({ tipo: 'evento_timeline', codigoContenedor: '#E2E-PUSH' }),
      }),
    }]);

    const baja = await request(http).delete('/api/v1/notificaciones-push/dispositivos').set(con(tCliente)).send({ token: TOKEN_TELEFONO });
    expect(baja.status).toBe(200);
    expect(baja.body.data.dispositivos).toEqual([]);
  });
});
