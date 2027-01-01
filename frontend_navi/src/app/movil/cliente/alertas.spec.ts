import { describe, expect, it } from 'vitest';
import { AlertaCliente } from '../mobile.models';
import { alertasPorDia, cuentaCorta, detalleDeAlerta, tituloDeAlerta } from './alertas';

const ahora = Date.parse('2026-12-22T18:00:00Z');
const alerta = (id: string, title: string, fecha: string | null, unread = true): AlertaCliente => ({
  id, title, detail: `Tu contenedor DEMO-CARGA-00${id} llegará pronto a Balboa.`, date: fecha ? new Date(fecha) : null, unread, tema: 'envios', contenedor: null, referencia: null,
});

describe('Alertas del Cliente', () => {
  it('ordena por día y junta las repetidas sin perder ninguna', () => {
    const dias = alertasPorDia([
      alerta('1', 'Cotización aprobada', '2026-11-29T02:09:00Z'),
      alerta('2', 'Arribo estimado en 0 días', '2026-12-22T17:00:00Z'),
      alerta('3', 'Arribo estimado en 0 días', '2026-12-22T17:00:00Z', false),
      alerta('4', 'Arribo estimado en 0 días', '2026-12-22T17:00:00Z'),
      alerta('5', 'Viaje retrasado (V-2026-014)', '2026-12-21T17:00:00Z'),
      alerta('6', 'Sin día', null),
    ], ahora);
    expect(dias.map(({ dia }) => dia)).toEqual(['Hoy', 'Ayer', '28 nov 2026', 'Sin fecha']);
    expect(dias[0].filas).toHaveLength(1);
    expect(dias[0].filas[0]).toMatchObject({ titulo: 'Fecha de llegada cumplida', detalle: '3 alertas', sinLeer: 2, hora: '' });
    expect(dias[0].filas[0].alertas.map(({ detalle }) => detalle)).toContain('CARGA-002, destino Balboa');
    expect(dias[2].filas[0].hora).toBe('21:09');
  });

  it('deja separadas dos alertas iguales', () => {
    const [hoy] = alertasPorDia([alerta('1', 'A', '2026-12-22T17:00:00Z'), alerta('2', 'A', '2026-12-22T16:00:00Z')], ahora);
    expect(hoy.filas).toHaveLength(2);
  });

  it('dice los textos del servidor en palabras del cliente', () => {
    expect(tituloDeAlerta('Arribo estimado en 1 días')).toBe('Llega en 1 día');
    expect(tituloDeAlerta('Alerta de ruta en #CN-7741 (V-2026-014)')).toBe('Alerta de ruta en #CN-7741');
    expect(tituloDeAlerta('Viaje retrasado (V-2026-014)')).toBe('Viaje retrasado (V-2026-014)');
    expect(detalleDeAlerta('Miami → Guayaquil. ETA reprogramada.')).toBe('Miami – Guayaquil. Llegada reprogramada.');
    expect([cuentaCorta(9), cuentaCorta(82)]).toEqual(['9', '9+']);
  });
});
