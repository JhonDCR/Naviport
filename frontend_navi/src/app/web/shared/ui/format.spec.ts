import { describe, expect, it } from 'vitest';
import { daysFromToday, formatDate, formatMoney, formatNumber, formatPercent, formatTonnes, plural, relativeDay } from './format';

describe('format', () => {
  it('usa coma decimal y muestra una raya cuando falta el dato', () => {
    expect(formatNumber(1234.56)).toMatch(/^1\.?234,6$/);
    expect(formatPercent(47.94)).toBe('47,9 %');
    expect(formatTonnes(null)).toBe('—');
    expect(formatMoney(2645)).toMatch(/2\.?645,00/);
    expect(formatDate('no es fecha')).toBe('—');
  });

  it('cuenta los días en hora de Ecuador', () => {
    const now = Date.parse('2026-12-10T03:00:00Z'); // 9 dic, 22:00 en Guayaquil
    expect(daysFromToday(Date.parse('2026-12-10T04:30:00Z'), now)).toBe(0);
    expect(relativeDay('2026-12-10T06:00:00Z', now)).toBe('mañana');
    expect(relativeDay('2026-12-02T15:00:00Z', now)).toBe('hace 7 días');
  });

  it('concuerda el sustantivo con la cantidad', () => {
    expect(plural(1, 'viaje', 'viajes')).toBe('1 viaje');
    expect(plural(0, 'viaje', 'viajes')).toBe('0 viajes');
  });
});
