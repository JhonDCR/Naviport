import { describe, expect, it } from 'vitest';
import { csvLegible, csvTabla } from './csv';

describe('csvLegible', () => {
  it('deja el CSV listo para Excel en español', () => {
    const content = 'Codigo,Destino,Estado,Salida,IngresosUSD\n"V-1","Cali; Colombia","en_ruta","2026-12-02T16:00:00.000Z","10.5"\n"=1+1","A ""B""","retrasado","","-3"';
    expect(csvLegible(content)).toBe([
      'Viaje;Destino;Estado;Salida;Ingresos (USD)',
      'V-1;"Cali; Colombia";En ruta;02/12/2026;10,5',
      '\'=1+1;"A ""B""";Retrasado;;-3',
    ].join('\r\n'));
  });
});

describe('csvTabla', () => {
  it('convierte números y fechas para Excel', () => {
    const tabla = csvTabla('Codigo,CapacidadToneladas,Estado,Salida\n"V-1","1200.5","en_ruta","2026-12-02T16:00:00.000Z"');
    expect(tabla.headers).toEqual(['Viaje', 'Capacidad (t)', 'Estado', 'Salida']);
    expect(tabla.rows).toEqual([['V-1', 1200.5, 'En ruta', '02/12/2026']]);
  });
});
