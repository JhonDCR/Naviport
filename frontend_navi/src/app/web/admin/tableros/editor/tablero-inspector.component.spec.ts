import { describe, expect, it } from 'vitest';
import { makeWidget } from '../../../shared/paneles/board-layout';
import { convertWidget } from './tablero-inspector.component';

describe('convertWidget', () => {
  it('cambia a una métrica compatible cuando la actual no lo es', () => {
    const gauge = convertWidget(makeWidget('bar', 'routes'), 'gauge');
    expect(gauge).toMatchObject({ kind: 'gauge', metric: 'occupancy' });
  });

  it('conserva la métrica si es compatible y quita los campos de KPI', () => {
    const kpi = makeWidget('kpi', 'tonnes');
    const line = convertWidget(kpi, 'line');
    expect(line.metric).toBe('tonnes');
    expect(line).not.toHaveProperty('kpiVariant');
  });

  it('quita la paleta multicolor y la capa de mapa en tipos que no las usan', () => {
    const bar = { ...makeWidget('bar', 'trips'), palette: 'multi' as const, title: 'Viajes' };
    expect(convertWidget(bar, 'scatter').palette).toBe('multi');
    const line = convertWidget(bar, 'line');
    expect(line).not.toHaveProperty('palette');
    expect(line.title).toBe('Viajes');
    expect(convertWidget({ ...makeWidget('map', 'trips'), mapStyle: 'dark' }, 'table')).not.toHaveProperty('mapStyle');
  });
});
