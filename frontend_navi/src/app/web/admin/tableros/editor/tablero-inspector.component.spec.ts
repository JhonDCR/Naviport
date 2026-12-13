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
});
