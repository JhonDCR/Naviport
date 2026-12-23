/**
 * E2E contra MongoDB y Redis reales (base `naviport_e2e`, Redis índice 15; ver e2e/entorno-e2e.cjs).
 *
 * Flujo: login → consulta y creación de carga → logout, y los casos de sesión que el guard debe
 * cortar: token tras logout, token expirado, usuario suspendido y cambio de contraseña.
 *
 * Requiere `docker compose up -d mongodb redis` (o los servicios de CI). Las cuentas de prueba se
 * crean con una contraseña aleatoria por corrida: no depende de las credenciales del seed.
 */
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';
import { RolUsuario } from '../src/common/enums/rol.enum';
import { Viaje } from '../src/database/schemas/viaje.schema';
import { conToken as con, levantarAppE2E, type EntornoE2E } from './e2e/app-e2e';

const CORREOS = {
  cliente: 'e2e.cliente@naviport.test',
  clienteSuspendido: 'e2e.suspendido@naviport.test',
  gerente: 'e2e.gerente@naviport.test',
  admin: 'e2e.admin@naviport.test',
} as const;

describe('Flujo de sesión y cargas (E2E, Mongo + Redis reales)', () => {
  let e2e: EntornoE2E;
  let http: EntornoE2E['http'];
  const ids = {} as Record<keyof typeof CORREOS, string>;

  beforeAll(async () => {
    e2e = await levantarAppE2E();
    http = e2e.http;
    const [cliente, clienteSuspendido, gerente, admin] = await e2e.crearUsuarios([
      { correo: CORREOS.cliente, rol: RolUsuario.CLIENTE },
      { correo: CORREOS.clienteSuspendido, rol: RolUsuario.CLIENTE },
      { correo: CORREOS.gerente, rol: RolUsuario.GERENTE },
      { correo: CORREOS.admin, rol: RolUsuario.ADMIN },
    ]);
    Object.assign(ids, { cliente, clienteSuspendido, gerente, admin });
  });

  afterAll(() => e2e?.cerrar());

  it('rechaza credenciales inválidas sin revelar si el correo existe', async () => {
    const malaClave = await e2e.login(CORREOS.cliente, 'web', 'otra-clave-123');
    const sinCuenta = await e2e.login('nadie@naviport.test');
    expect(malaClave.status).toBe(401);
    expect(sinCuenta.status).toBe(401);
    expect(malaClave.body.message).toBe(sinCuenta.body.message);
  });

  it('login → consulta → creación de carga → la ve el cliente → logout', async () => {
    const tCliente = await e2e.token(CORREOS.cliente);
    const perfil = await request(http).get('/api/v1/auth/perfil').set(con(tCliente));
    expect(perfil.status).toBe(200);
    expect(perfil.body.data.rol).toBe(RolUsuario.CLIENTE);

    const antes = await request(http).get('/api/v1/cargas/mis-cargas').set(con(tCliente));
    expect(antes.status).toBe(200);
    expect(JSON.stringify(antes.body.data)).not.toContain('#E2E-');

    // El cliente no puede registrar cargas: solo Gerencia y Administración.
    const viaje = await e2e.conexion.collection<Viaje>('viajes').findOne({});
    expect(viaje).not.toBeNull();
    const carga = {
      viajeId: String(viaje!._id),
      clienteId: ids.cliente,
      codigoContenedor: '#E2E-0001',
      tipo: 'Seco',
      pesoToneladas: 18.5,
      ubicacionInicial: 'Terminal Yangshan (CHN)',
    };
    const prohibido = await request(http).post('/api/v1/cargas').set(con(tCliente)).send(carga);
    expect(prohibido.status).toBe(403);

    const tGerente = await e2e.token(CORREOS.gerente);
    const sobrante = await request(http).post('/api/v1/cargas').set(con(tGerente)).send({ ...carga, campoExtra: 1 });
    expect(sobrante.status).toBe(400);

    const creada = await request(http).post('/api/v1/cargas').set(con(tGerente)).send(carga);
    expect(creada.status).toBe(201);
    const idCarga = String(creada.body.data.id ?? creada.body.data._id);

    const duplicada = await request(http).post('/api/v1/cargas').set(con(tGerente)).send(carga);
    expect(duplicada.status).toBe(409);

    const despues = await request(http).get('/api/v1/cargas/mis-cargas').set(con(tCliente));
    expect(JSON.stringify(despues.body.data)).toContain('#E2E-0001');

    const timeline = await request(http).get(`/api/v1/cargas/${idCarga}/timeline`).set(con(tCliente));
    expect(timeline.status).toBe(200);

    const salida = await request(http).post('/api/v1/auth/logout').set(con(tCliente));
    expect(salida.status).toBe(200);
    const tras = await request(http).get('/api/v1/auth/perfil').set(con(tCliente));
    expect(tras.status).toBe(401);
  });

  it('corta un token expirado o sin sesión registrada en Redis', async () => {
    const jwt = e2e.app.get(JwtService);
    const base = { sub: ids.cliente, correo: CORREOS.cliente, rol: RolUsuario.CLIENTE };
    const expirado = await jwt.signAsync(base, { expiresIn: -10 });
    const sinSesion = await jwt.signAsync(base, { expiresIn: '5m' });

    expect((await request(http).get('/api/v1/auth/perfil')).status).toBe(401);
    expect((await request(http).get('/api/v1/auth/perfil').set(con(expirado))).status).toBe(401);
    expect((await request(http).get('/api/v1/auth/perfil').set(con(sinSesion))).status).toBe(401);
  });

  it('suspender a un usuario revoca su sesión en el acto y bloquea el login', async () => {
    const tSuspendido = await e2e.token(CORREOS.clienteSuspendido);
    expect((await request(http).get('/api/v1/auth/perfil').set(con(tSuspendido))).status).toBe(200);

    const tAdmin = await e2e.token(CORREOS.admin);
    const suspension = await request(http)
      .patch(`/api/v1/auth/usuarios/${ids.clienteSuspendido}/estado`)
      .set(con(tAdmin))
      .send({ activo: false });
    expect(suspension.status).toBe(200);

    expect((await request(http).get('/api/v1/auth/perfil').set(con(tSuspendido))).status).toBe(401);
    expect([401, 403]).toContain((await e2e.login(CORREOS.clienteSuspendido)).status);
  });

  it('cambiar la contraseña conserva la sesión actual y cierra las demás', async () => {
    const tWeb = await e2e.token(CORREOS.gerente, 'web');
    const tMovil = await e2e.token(CORREOS.gerente, 'movil');
    const nueva = `${e2e.clave}-2`;

    const cambio = await request(http)
      .patch('/api/v1/auth/cambiar-password')
      .set(con(tWeb))
      .send({ passwordActual: e2e.clave, passwordNueva: nueva });
    expect(cambio.status).toBe(200);

    expect((await request(http).get('/api/v1/auth/perfil').set(con(tWeb))).status).toBe(200);
    expect((await request(http).get('/api/v1/auth/perfil').set(con(tMovil))).status).toBe(401);
    expect((await e2e.login(CORREOS.gerente, 'web', e2e.clave)).status).toBe(401);
    expect((await e2e.login(CORREOS.gerente, 'web', nueva)).status).toBe(200);
  });
});
