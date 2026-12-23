import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Types } from 'mongoose';
import { firstValueFrom, of } from 'rxjs';
import { RolUsuario } from '../enums/rol.enum';
import { DatosPorRolInterceptor } from './datos-por-rol.interceptor';

describe('DatosPorRolInterceptor', () => {
  const id = new Types.ObjectId();
  const salida = new Date('2026-11-01T00:00:00Z');
  const cuerpo = () => ({
    message: 'ok',
    data: [
      {
        _id: id,
        codigoContenedor: '#CN-9823',
        numeroPrecinto: 'MSK-4409',
        valorFleteUSD: 3480,
        cotizacionId: 'q1',
        clienteId: { nombre: 'Cliente', correo: 'cliente@naviport.test' },
        viajeId: {
          codigo: 'BU-1',
          fechas: { salida },
          resumenCarga: { contenedores: 120, toneladas: 2400 },
          finanzas: { ingresosEstimadosUSD: 100, costoOperativoUSD: 50 },
        },
      },
    ],
  });

  const responder = (rol: string | undefined, valor: unknown = cuerpo()) => {
    const contexto = {
      switchToHttp: () => ({ getRequest: () => ({ user: rol && { rol } }) }),
    } as unknown as ExecutionContext;
    const siguiente: CallHandler = { handle: () => of(valor) };
    return firstValueFrom(
      new DatosPorRolInterceptor().intercept(contexto, siguiente),
    );
  };

  it.each([RolUsuario.OPERADOR, undefined])(
    'a %s no le llegan finanzas, flete ni datos del cliente',
    async (rol) => {
      expect(await responder(rol)).toEqual({
        message: 'ok',
        data: [
          {
            _id: id,
            codigoContenedor: '#CN-9823',
            numeroPrecinto: 'MSK-4409',
            viajeId: {
              codigo: 'BU-1',
              fechas: { salida },
              resumenCarga: { contenedores: 120, toneladas: 2400 },
            },
          },
        ],
      });
    },
  );

  it('el cliente conserva su flete y sus datos, sin las finanzas del viaje', async () => {
    const { data } = (await responder(RolUsuario.CLIENTE)) as ReturnType<
      typeof cuerpo
    >;
    expect(data[0].valorFleteUSD).toBe(3480);
    expect(data[0].clienteId.nombre).toBe('Cliente');
    expect(data[0].viajeId).not.toHaveProperty('finanzas');
  });

  it.each([RolUsuario.GERENTE, RolUsuario.ADMIN])(
    'a %s le llega la respuesta completa',
    async (rol) => {
      expect(await responder(rol)).toEqual(cuerpo());
    },
  );

  it('convierte los documentos de Mongoose antes de filtrar', async () => {
    const documento = {
      toObject: () => ({ codigoContenedor: '#A', valorFleteUSD: 1 }),
    };
    expect(await responder(RolUsuario.OPERADOR, { data: documento })).toEqual({
      data: { codigoContenedor: '#A' },
    });
  });
});
