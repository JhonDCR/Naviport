import { describe, expect, it } from 'vitest';
import { claseDeAviso, destinoDeAviso, haceCuanto, tituloDeAviso, type Aviso } from './aviso';

const aviso = (cambios: Partial<Aviso>): Aviso => ({ id: 'x', titulo: 'Aviso', mensaje: '', fecha: '2026-12-31T12:00:00Z', leida: false, ...cambios });

describe('avisos del Cliente', () => {
  it('lleva cada aviso a la pantalla que lo resuelve', () => {
    const cotizacion = aviso({ id: 'a'.repeat(24), tipo: 'sistema', titulo: 'Cotización aprobada' });
    expect(destinoDeAviso(cotizacion)).toMatchObject({ ruta: ['/portal-cliente/cotizaciones'], consulta: { solicitud: 'a'.repeat(24) } });
    // Una respuesta sobre un contenedor abre la consulta, no el envío.
    expect(destinoDeAviso(aviso({ tipo: 'soporte', codigoContenedor: '#CN-1', referenciaId: 't1' }))).toMatchObject({ consulta: { consulta: 't1' } });
    expect(destinoDeAviso(aviso({ tipo: 'retraso', codigoContenedor: '#CN-1' }))?.ruta).toEqual(['/portal-cliente/envios', '#CN-1']);
    expect(destinoDeAviso(aviso({ tipo: 'sistema' }))).toBeNull();
    expect(claseDeAviso(aviso({ tipo: 'sistema' }))).toBe('otros');
  });

  it('dice hace cuánto llegó, con el día de Ecuador', () => {
    const ahora = Date.parse('2026-12-31T20:00:00Z');
    expect(haceCuanto('2026-12-31T19:59:40Z', ahora)).toBe('Ahora');
    expect(haceCuanto('2026-12-31T19:40:00Z', ahora)).toBe('Hace 20 min');
    expect(haceCuanto('2026-12-31T06:00:00Z', ahora)).toBe('Hace 14 h');
    expect(haceCuanto('2026-12-31T04:00:00Z', ahora)).toBe('Ayer');
  });

  it('limpia los estados internos del título', () => expect(tituloDeAviso(aviso({ titulo: '#CN-1: en_altamar' }))).toBe('#CN-1: en altamar'));
});
