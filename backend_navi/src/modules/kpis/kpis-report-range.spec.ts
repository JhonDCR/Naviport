import { reportRange } from './kpis-report-range';

describe('Rango de reportes', () => {
  it('incluye el día final completo en Ecuador continental', () => {
    const result = reportRange('2026-11-30', '2026-11-30');
    expect(result.start.toISOString()).toBe('2026-11-30T05:00:00.000Z');
    expect(result.endExclusive.toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });

  it.each([['2026-02-30', '2026-03-01'], ['2026-11-30', '2026-11-01'], ['', '2026-11-01']])(
    'rechaza un rango inválido %s a %s', (from, to) => expect(() => reportRange(from, to)).toThrow(),
  );
});
