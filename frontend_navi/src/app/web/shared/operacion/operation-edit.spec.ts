import { describe, expect, it } from 'vitest';
import { accountEdit, fieldError, fieldValue, gerenteShipEdit, operationPayload, portEdit, relationError, tripEdit } from './operation-edit';

describe('Formularios de operación', () => {
  it('unifica la longitud mínima de contraseña inicial en 6 caracteres', () => {
    const passwordField = accountEdit.fields.find(field => field.key === 'password');
    expect(passwordField?.min).toBe(6);
    expect(fieldError(passwordField!, '12345')).toContain('6');
    expect(fieldError(passwordField!, '123456')).toBe('');
  });

  it('expone edición restringida de estado de buques para gerencia sin creación ni eliminación', () => {
    expect(gerenteShipEdit.allowCreate).toBe(false);
    expect(gerenteShipEdit.remove).toBeUndefined();
    expect(gerenteShipEdit.fields.map(field => field.key)).toEqual(['estado', 'estadoOperativo']);
    expect(operationPayload(
      gerenteShipEdit.fields,
      { estado: 'mantenimiento', estadoOperativo: 'mantenimiento' },
      { estado: 'activo', estadoOperativo: 'en_puerto' },
    )).toEqual({ estado: 'mantenimiento', estadoOperativo: 'mantenimiento' });
  });

  it('envía ambos ejes de un puerto al editar una sola coordenada', () => {
    const original = { nombre: 'Puerto', ciudad: 'Manta', pais: 'ECU', longitud: '-80.7', latitud: '-0.9' };
    expect(operationPayload(portEdit.fields, { ...original, latitud: '-1' }, original))
      .toEqual({ coordenadas: [-80.7, -1] });
  });

  it('muestra las fechas en hora de Ecuador y envía solo las editadas, en UTC', () => {
    const fields = tripEdit.fields.filter(field => !field.createOnly);
    const original = Object.fromEntries(fields.map(field => [field.key, fieldValue(field, {
      fechas: { salida: '2026-12-01T08:17:31Z', llegadaEstimada: '2026-12-03T20:30:15Z' },
    })]));
    expect(operationPayload(fields, { ...original, fechaLlegadaEstimada: '2026-12-04T11:40' }, original))
      .toEqual({ fechaLlegadaEstimada: '2026-12-04T16:40:00.000Z' });
    expect(original['fechaSalida']).toBe('2026-12-01T03:17');
    expect(relationError({ ...original, fechaLlegadaEstimada: '2026-11-30T08:17' })).toContain('posterior');
    expect(relationError({ ...original, fechaLlegadaEstimada: original['fechaSalida'] })).toContain('posterior');
  });

  it('permite eliminar viajes solo cuando resumenCarga.contenedores es 0', () => {
    expect(tripEdit.remove?.({ estado: 'en_ruta', resumenCarga: { contenedores: 0 } })).toBe(true);
    expect(tripEdit.remove?.({ estado: 'programado', resumenCarga: { contenedores: 2 } })).toBe(false);
    expect(tripEdit.remove?.({ estado: 'finalizado' })).toBe(true);
  });

  it('requiere ambos ejes de coordenadas si se llena uno y omite coordenadas cuando ambos están vacíos', () => {
    const fields = tripEdit.fields.filter(field => !field.createOnly);
    const base = Object.fromEntries(fields.map(field => [field.key, '']));

    expect(relationError({ ...base, longitud: '-79.9', latitud: '' })).toContain('latitud');
    expect(relationError({ ...base, longitud: '', latitud: '-2.28' })).toContain('longitud');
    expect(relationError({ ...base, longitud: '', latitud: '' })).toBe('');
    expect(relationError({ ...base, longitud: '-79.9', latitud: '-2.28' })).toBe('');

    expect(operationPayload(fields, { ...base, capitanAsignado: 'Ana Ruiz', velocidadNudos: '20.5' }, base))
      .toEqual({ capitanAsignado: 'Ana Ruiz', velocidadNudos: 20.5 });

    expect(operationPayload(fields, {
      ...base,
      fechaLlegadaReal: '2026-12-05T14:00',
      ingresosEstimadosUSD: '190000',
      costoOperativoUSD: '115000',
      longitud: '-79.9',
      latitud: '-2.28',
    }, base)).toEqual({
      fechaLlegadaReal: '2026-12-05T19:00:00.000Z',
      ingresosEstimadosUSD: 190000,
      costoOperativoUSD: 115000,
      coordenadas: [-79.9, -2.28],
    });
  });

  it('dice qué falta en cada campo, no un mensaje genérico', () => {
    const field = (key: string) => [...tripEdit.fields, ...accountEdit.fields].find(item => item.key === key)!;
    expect(fieldError(field('buqueId'), '')).toBe('Elige el buque.');
    expect(fieldError(field('fechaSalida'), '')).toBe('Indica la fecha de salida.');
    expect(fieldError(field('correo'), '  ')).toBe('Escribe el correo.');
  });
});
