import { describe, expect, it } from 'vitest';
import { fieldValue, operationPayload, portEdit, relationError, tripEdit } from './operation-edit';

describe('Formularios de operación', () => {
  it('envía ambos ejes de un puerto al editar una sola coordenada', () => {
    const original = { nombre: 'Puerto', ciudad: 'Manta', pais: 'ECU', longitud: '-80.7', latitud: '-0.9' };
    expect(operationPayload(portEdit.fields, { ...original, latitud: '-1' }, original))
      .toEqual({ coordenadas: [-80.7, -1] });
  });

  it('conserva las fechas sin cambios y convierte a ISO UTC solo las editadas', () => {
    const fields = tripEdit.fields.filter(field => !field.createOnly);
    const original = Object.fromEntries(fields.map(field => [field.key, fieldValue(field, {
      fechas: { salida: '2026-12-01T08:17:31Z', llegadaEstimada: '2026-12-03T20:30:15Z' },
    })]));
    expect(operationPayload(fields, { ...original, fechaLlegadaEstimada: '2026-12-04T11:40' }, original))
      .toEqual({ fechaLlegadaEstimada: '2026-12-04T11:40:00.000Z' });
    expect(relationError({ ...original, fechaLlegadaEstimada: '2026-11-30T08:17' })).toContain('posterior');
  });
});
