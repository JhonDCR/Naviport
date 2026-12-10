import { describe, expect, it } from 'vitest';
import { csvLegible } from './csv';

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
