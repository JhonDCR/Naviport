import { describe, expect, it } from 'vitest';
import { makeWidget } from '../../../shared/paneles/board-layout';
import { convertWidget } from './tablero-inspector.component';

describe('convertWidget', () => {
  it('al pasar a texto usa un título por defecto y fija el alto compacto', () => {
    const text = convertWidget(makeWidget('bar', 'routes'), 'text');
    expect(text).toMatchObject({ kind: 'text', metric: 'trips', text: 'Título', height: 'compact' });
  });

  it('al dejar de ser texto retira sus campos y el fondo transparente', () => {
    const text = { ...makeWidget('text', 'trips'), textSize: 'large' as const, uppercase: true, font: 'mono' as const, background: 'none' as const };
    const bar = convertWidget(text, 'bar');
    for (const field of ['text', 'textSize', 'uppercase', 'font', 'background']) expect(bar).not.toHaveProperty(field);
    expect(bar.kind).toBe('bar');
  });

  it('conserva la métrica si es compatible y quita los campos de KPI', () => {
    const kpi = makeWidget('kpi', 'tonnes');
    const line = convertWidget(kpi, 'line');
    expect(line.metric).toBe('tonnes');
    expect(line).not.toHaveProperty('kpiVariant');
  });
});
