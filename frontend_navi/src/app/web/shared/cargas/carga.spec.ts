import { describe, expect, it } from 'vitest';
import { ciudadesDe, clientesDe, filtrarCargas, viajeTexto, type Carga } from './carga';

const carga = (codigo: string, extra: Partial<Carga> = {}): Carga => ({ _id: codigo, codigoContenedor: codigo, tipo: 'Seco', pesoToneladas: 10, ...extra });
const viaje = { _id: 'v1', codigo: 'V-1', buqueId: { nombre: 'Pacific Star' }, origenId: { ciudad: 'Miami' }, destinoId: { ciudad: 'Guayaquil' } };

describe('cargas', () => {
  it('describe el viaje aunque llegue solo su referencia', () => {
    expect(viajeTexto(viaje)).toEqual({ codigo: 'V-1', buque: 'Pacific Star', origen: 'Miami', destino: 'Guayaquil', ruta: 'Miami → Guayaquil' });
    expect(viajeTexto('abc')).toEqual({ codigo: 'abc', buque: '', origen: '', destino: '', ruta: '' });
    expect(viajeTexto(undefined).codigo).toBe('Sin viaje');
  });

  it('busca por contenedor, cliente, buque o ruta y filtra por ciudades', () => {
    const cargas = [carga('A', { viajeId: viaje, clienteId: { _id: 'c1', nombre: 'Gary' } }), carga('B')];
    const codes = (query: string, origen = '', destino = '') => filtrarCargas(cargas, query, origen, destino).map(item => item.codigoContenedor);
    expect(codes('pacific')).toEqual(['A']);
    expect(codes('guayaquil')).toEqual(['A']);
    expect(codes('gary')).toEqual(['A']);
    expect(codes('', 'Miami', 'Guayaquil')).toEqual(['A']);
    expect(codes('', 'Guayaquil')).toEqual([]);
    expect(ciudadesDe(cargas, 'destino')).toEqual(['Guayaquil']);
    expect(codes('')).toEqual(['A', 'B']);
  });

  it('ofrece cada cliente una sola vez', () => {
    const cliente = { _id: 'c1', nombre: 'Gary', correo: 'gary@x.com' };
    expect(clientesDe([carga('A', { clienteId: cliente }), carga('B', { clienteId: cliente }), carga('C', { clienteId: 'c9' })]))
      .toEqual([{ id: 'c1', label: 'Gary (gary@x.com)' }]);
  });
});

describe('erroresCarga', () => {
  it('marca cada campo que falta, no solo el primero', async () => {
    const { erroresCarga } = await import('./carga-form.component');
    expect(erroresCarga({ viajeId: '', clienteId: '', codigoContenedor: '', pesoToneladas: '', valorFleteUSD: '-1' })).toEqual({
      viajeId: 'Elige el viaje.',
      codigoContenedor: 'Escribe el código del contenedor (3 caracteres o más).',
      clienteId: 'Elige el cliente.',
      pesoToneladas: 'Escribe el peso en toneladas.',
      valorFleteUSD: 'El flete debe ser cero o más.',
    });
  });
});
