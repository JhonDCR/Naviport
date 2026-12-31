import { describe, expect, it } from 'vitest';
import { alertText, emptyContext, mergeAlerts, type AlertContext } from './alerta';

const context: AlertContext = {
  trips: new Map([['V-1', { vessel: 'Pacific Star', route: 'Miami → Guayaquil' }]]),
  vessels: new Map([['IMO-9', 'Maersk Horizon']]),
};

describe('alertas de gerencia', () => {
  it('redacta las referencias en lenguaje de la operación', () => {
    expect(alertText('viaje_retrasado:V-1', context)).toMatchObject({
      title: 'Viaje V-1 con retraso', detail: 'Pacific Star · Miami → Guayaquil', link: { query: { q: 'Pacific Star' } },
    });
    expect(alertText('mantenimiento_vencido:IMO-9', context)).toMatchObject({ title: 'Mantenimiento vencido', detail: 'Maersk Horizon' });
    expect(alertText('incidente_averia:V-1', emptyContext)).toMatchObject({ title: 'Incidente: averia', detail: 'Viaje V-1' });
    expect(alertText('otra_cosa:X', emptyContext)).toEqual({ title: 'Otra cosa', detail: 'X', link: null });
  });

  it('une alertas vigentes y seguimiento sin repetirlas', () => {
    const alerts = mergeAlerts(
      [{ id: 'viaje_retrasado:V-1' }, { id: 'viaje_retrasado:V-2' }],
      [
        { _id: 'a', reference: 'viaje_retrasado:V-0', state: 'resuelta', updated: '2026-11-01' },
        { _id: 'b', reference: 'viaje_retrasado:V-1', state: 'en_atencion', updated: '2026-11-02' },
      ], context);

    expect(alerts.map(alert => [alert.reference, alert.state, alert.active, alert.trackingId])).toEqual([
      ['viaje_retrasado:V-2', 'nueva', true, null],
      ['viaje_retrasado:V-1', 'en_atencion', true, 'b'],
      ['viaje_retrasado:V-0', 'resuelta', false, 'a'],
    ]);
  });

  it('no da por resuelta una alerta que sigue vigente y avisa de lo que cambia al cerrarla', () => {
    const [alert] = mergeAlerts([{ id: 'viaje_retrasado:V-1' }], [{ _id: 'a', reference: 'viaje_retrasado:V-1', state: 'resuelta', updated: '2026-11-01' }], context);
    expect(alert).toMatchObject({ state: 'nueva', trackingId: null });
    expect(alert.effects.join(' ')).toContain('En ruta');
  });
});
