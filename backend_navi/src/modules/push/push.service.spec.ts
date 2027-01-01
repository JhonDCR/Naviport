import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Types } from 'mongoose';
import type { NotificacionCreada } from '../../database/schemas/notificacion.schema';
import { RegistrarDispositivoDto } from './dto/push.dto';
import { ProveedorPushDesactivado } from './proveedor-push-desactivado';
import { mensajeDeNotificacion, PushService } from './push.service';
import { MAX_DISPOSITIVOS, type ProveedorPush } from './push.types';

const consulta = <T>(valor: T) => ({ select: () => ({ lean: () => ({ exec: () => Promise.resolve(valor) }) }) });
const exec = () => ({ exec: () => Promise.resolve({}) });
const TOKEN_A = 'tokenA-0123456789abcdefghij:xyz';
const TOKEN_B = 'tokenB-0123456789abcdefghij:xyz';

function crear(proveedor: ProveedorPush, usuariosConTokens: unknown[] = []) {
  const usuarios = {
    findById: jest.fn(() => consulta({ preferencias: { notificacionesPush: true }, dispositivosPush: [] })),
    find: jest.fn(() => consulta(usuariosConTokens)),
    updateOne: jest.fn(exec),
    updateMany: jest.fn(exec),
  };
  return { usuarios, service: new PushService(usuarios as never, proveedor) };
}

const notificacion = (extra: Partial<NotificacionCreada> = {}): NotificacionCreada => ({
  _id: new Types.ObjectId('6b299a5d7d81716e10fa2659'),
  tipo: 'retraso',
  titulo: 'Viaje retrasado',
  mensaje: 'El contenedor #CN-7741 registra retraso.',
  leida: false,
  ...extra,
});

describe('PushService', () => {
  const activo = (tokensInvalidos: string[] = []): ProveedorPush & { enviar: jest.Mock } => ({
    nombre: 'prueba',
    activo: true,
    enviar: jest.fn((tokens: string[]) => Promise.resolve({ enviados: tokens.length - tokensInvalidos.length, tokensInvalidos })),
  });

  it('arma el mensaje con título, cuerpo y datos para abrir la pantalla', () => {
    expect(mensajeDeNotificacion(notificacion({ codigoContenedor: '#CN-7741' }))).toEqual({
      titulo: 'Viaje retrasado',
      cuerpo: 'El contenedor #CN-7741 registra retraso.',
      datos: { tipo: 'retraso', notificacionId: '6b299a5d7d81716e10fa2659', codigoContenedor: '#CN-7741' },
    });
  });

  it('un token pertenece a un solo equipo: se quita de otras cuentas y se guardan los más recientes', async () => {
    const { usuarios, service } = crear(new ProveedorPushDesactivado());
    await service.registrarDispositivo('u1', { token: TOKEN_A, plataforma: 'android' });
    expect(usuarios.updateMany).toHaveBeenCalledWith({ 'dispositivosPush.token': TOKEN_A }, { $pull: { dispositivosPush: { token: TOKEN_A } } });
    expect(usuarios.updateOne).toHaveBeenCalledWith(
      { _id: 'u1' },
      { $push: { dispositivosPush: { $each: [expect.objectContaining({ token: TOKEN_A, plataforma: 'android' })], $slice: -MAX_DISPOSITIVOS } } },
    );
  });

  it('sin proveedor activo no consulta usuarios ni envía', async () => {
    const { usuarios, service } = crear(new ProveedorPushDesactivado());
    expect(await service.enviar({ usuarioIds: ['u1'] }, { titulo: 't', cuerpo: 'c' })).toEqual({ enviados: 0, tokensInvalidos: [] });
    expect(usuarios.find).not.toHaveBeenCalled();
  });

  it('envía a cuentas activas con la preferencia encendida y borra los tokens rechazados', async () => {
    const proveedor = activo([TOKEN_B]);
    const { usuarios, service } = crear(proveedor, [{ dispositivosPush: [{ token: TOKEN_A }, { token: TOKEN_B }] }]);
    const resultado = await service.enviar({ rol: 'gerente' }, { titulo: 't', cuerpo: 'c' });

    expect(usuarios.find).toHaveBeenCalledWith(expect.objectContaining({
      activo: true, rol: 'gerente', 'preferencias.notificacionesPush': { $ne: false },
    }));
    expect(proveedor.enviar).toHaveBeenCalledWith([TOKEN_A, TOKEN_B], { titulo: 't', cuerpo: 'c' });
    expect(resultado).toEqual({ enviados: 1, tokensInvalidos: [TOKEN_B] });
    expect(usuarios.updateMany).toHaveBeenCalledWith(
      { 'dispositivosPush.token': { $in: [TOKEN_B] } },
      { $pull: { dispositivosPush: { token: { $in: [TOKEN_B] } } } },
    );
  });

  it('despacha cada notificación a su usuario o a su rol, y un fallo no corta las demás', async () => {
    const proveedor = activo();
    const { usuarios, service } = crear(proveedor, [{ dispositivosPush: [{ token: TOKEN_A }] }]);
    usuarios.find.mockImplementationOnce(() => { throw new Error('mongo caído'); });
    await service.despachar([
      notificacion({ usuarioId: new Types.ObjectId('6b299a5d7d81716e10fa2650') }),
      notificacion({ rolDestino: 'gerente' }),
    ]);
    expect(usuarios.find).toHaveBeenCalledTimes(2);
    expect(usuarios.find).toHaveBeenLastCalledWith(expect.objectContaining({ rol: 'gerente' }));
    expect(proveedor.enviar).toHaveBeenCalledTimes(1);
  });

  it('valida token y plataforma en el DTO', () => {
    const errores = (body: object) => validateSync(plainToInstance(RegistrarDispositivoDto, body)).map((e) => e.property);
    expect(errores({ token: TOKEN_A, plataforma: 'android' })).toEqual([]);
    expect(errores({ token: 'corto', plataforma: 'android' })).toEqual(['token']);
    expect(errores({ token: `${TOKEN_A} <script>`, plataforma: 'android' })).toEqual(['token']);
    expect(errores({ token: TOKEN_A, plataforma: 'symbian' })).toEqual(['plataforma']);
  });
});
