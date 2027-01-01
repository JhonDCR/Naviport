/**
 * E2E contra MongoDB y Redis reales: ningún endpoint de cargas, viajes o incidentes entrega finanzas,
 * flete ni datos del cliente a quien no le corresponden (ver DatosPorRolInterceptor).
 */
import * as request from 'supertest';
import { RolUsuario } from '../src/common/enums/rol.enum';
import { conToken as con, levantarAppE2E, type EntornoE2E } from './e2e/app-e2e';

const CORREOS = {
  cliente: 'datos.cliente@naviport.test',
  operador: 'datos.operador@naviport.test',
  gerente: 'datos.gerente@naviport.test',
} as const;
const PRIVADOS = /"(finanzas|valorFleteUSD|cotizacionId|clienteId|consignatario)"|datos\.cliente@/;

describe('Datos por rol (E2E, Mongo + Redis reales)', () => {
  let e2e: EntornoE2E;
  let idViaje: string;
  let idCarga: string;
  const t = {} as Record<keyof typeof CORREOS, string>;
  const api = async (rol: keyof typeof CORREOS, ruta: string) => {
    const res = await request(e2e.http).get(`/api/v1${ruta}`).set(con(t[rol]));
    expect(res.status).toBe(200);
    return JSON.stringify(res.body);
  };

  beforeAll(async () => {
    e2e = await levantarAppE2E();
    const [clienteId] = await e2e.crearUsuarios([
      { correo: CORREOS.cliente, rol: RolUsuario.CLIENTE },
      { correo: CORREOS.operador, rol: RolUsuario.OPERADOR },
      { correo: CORREOS.gerente, rol: RolUsuario.GERENTE },
    ]);
    for (const rol of Object.keys(CORREOS) as Array<keyof typeof CORREOS>) t[rol] = await e2e.token(CORREOS[rol]);

    const viaje = await e2e.conexion.collection('viajes').findOne({});
    idViaje = String(viaje!._id);
    const creada = await request(e2e.http).post('/api/v1/cargas').set(con(t.gerente)).send({
      viajeId: idViaje, clienteId, codigoContenedor: '#E2E-0100', tipo: 'Seco', pesoToneladas: 10,
      numeroPrecinto: 'PRE-1', valorFleteUSD: 3480, ubicacionInicial: 'Shanghai',
    });
    expect(creada.status).toBe(201);
    idCarga = String(creada.body.data.id ?? creada.body.data._id);
    const incidente = await request(e2e.http).post('/api/v1/incidentes/reportar').set(con(t.operador)).send({
      viajeId: idViaje, buqueId: String(viaje!.buqueId), tipo: 'averia', gravedad: 'baja', descripcion: 'Puerta trasera golpeada',
    });
    expect(incidente.status).toBe(201);
  });

  afterAll(() => e2e?.cerrar());

  it('el operador lee cargas, viajes e incidentes sin datos comerciales', async () => {
    for (const ruta of ['/viajes', `/viajes/${idViaje}`, '/cargas', '/cargas?q=E2E-0100', `/cargas/${idCarga}`, `/cargas/${idCarga}/manifiesto`, '/incidentes']) {
      expect([ruta, (await api('operador', ruta)).match(PRIVADOS)?.[0]]).toEqual([ruta, undefined]);
    }
    // Conserva lo que usa para inspeccionar.
    const busqueda = await api('operador', '/cargas?q=E2E-0100');
    expect(busqueda).toContain('PRE-1');
    expect(busqueda).toContain('"buqueId"');
  });

  it('tampoco los recibe al actualizar un viaje o un hito', async () => {
    const viaje = await request(e2e.http).patch(`/api/v1/viajes/${idViaje}/estado`).set(con(t.operador)).send({ velocidadNudos: 18 });
    const hito = await request(e2e.http).patch(`/api/v1/cargas/${idCarga}/eventos/0`).set(con(t.operador)).send({ ubicacion: 'Guayaquil' });
    expect([viaje.status, hito.status]).toEqual([200, 200]);
    expect(JSON.stringify([viaje.body, hito.body])).not.toMatch(PRIVADOS);
    expect(hito.body.data.codigoContenedor).toBe('#E2E-0100');
  });

  it('el cliente ve el flete de su carga, pero no las finanzas del viaje', async () => {
    expect(await api('cliente', '/viajes')).not.toContain('"finanzas"');
    expect(await api('cliente', `/viajes/${idViaje}`)).not.toContain('"finanzas"');
    expect(await api('cliente', `/cargas/${idCarga}/manifiesto`)).toContain('"valorFleteUSD":3480');
  });

  it('Gerencia conserva la respuesta completa', async () => {
    expect(await api('gerente', '/viajes')).toContain('"finanzas"');
    const cargas = await api('gerente', '/cargas?q=E2E-0100');
    expect(cargas).toContain('"valorFleteUSD":3480');
    expect(cargas).toContain(CORREOS.cliente);
  });
});
