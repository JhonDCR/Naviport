import { erroresHito, erroresIncidente } from './formularios-operador';

describe('formularios del Operador', () => {
  it('el incidente pide viaje y una descripción útil', () => {
    expect(erroresIncidente({ viajeId: '', detalle: 'roto' })).toEqual({
      viaje: 'Elige el viaje del incidente.',
      detalle: 'Describe qué pasó (10 caracteres o más).',
    });
    expect(erroresIncidente({ viajeId: 'v1', detalle: 'Precinto roto en la puerta' })).toEqual({});
  });

  it('el hito marca todos los campos que faltan a la vez', () => {
    expect(Object.keys(erroresHito({ contenedor: ' ', estado: 'ok', ubicacion: '' }))).toEqual(['contenedor', 'estado', 'ubicacion']);
    expect(erroresHito({ contenedor: '#CN-9823', estado: 'En aduana', ubicacion: 'Guayaquil' })).toEqual({});
  });
});
