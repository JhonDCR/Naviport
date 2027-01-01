import { describe, expect, it } from 'vitest';
import { esDemo, sinDemo } from './demo.pipe';

describe('códigos de prueba', () => {
  it('reconoce los datos de prueba', () => {
    expect(esDemo('DEMO-CARGA-068')).toBe(true);
    expect(esDemo('#DEMO-CARGA-072')).toBe(true);
    expect(esDemo('DEMO · Coral')).toBe(true);
    expect(esDemo('#CN-9823')).toBe(false);
    expect(esDemo('Demorado · prevista el 29-nov')).toBe(false);
  });

  it('quita el prefijo sin tocar el resto', () => {
    expect(sinDemo('DEMO-CARGA-068')).toBe('CARGA-068');
    expect(sinDemo('#DEMO-CARGA-072')).toBe('#CARGA-072');
    expect(sinDemo('DEMO · Coral · Programado')).toBe('Coral · Programado');
    expect(sinDemo('Pacific Star II · Con retraso')).toBe('Pacific Star II · Con retraso');
    expect(sinDemo('Escaneo asociado a DEMO-CARGA-072')).toBe('Escaneo asociado a CARGA-072');
    expect(sinDemo('en el buque DEMO · Pelícano registra retraso')).toBe('en el buque Pelícano registra retraso');
    expect(sinDemo('DEMOLEDORA-1')).toBe('DEMOLEDORA-1');
  });

  it('limpia los sellos de las pruebas automáticas y respeta un RUC', () => {
    expect(sinDemo('Ruta QA 1795917894511 rechazo')).toBe('Ruta de prueba');
    expect(esDemo('Ruta QA 1795917894511')).toBe(true);
    expect(esDemo('Ruta QA 1795917894511')).toBe(true);
    expect(sinDemo('Itinerario y total confirmados 1795917894511')).toBe('Itinerario y total confirmados');
    expect(sinDemo('DEMO NaviPort · Repuestos para mantenimiento.')).toBe('Repuestos para mantenimiento.');
    expect(sinDemo('Factura a 1790012345001')).toBe('Factura a 1790012345001');
  });
});
