import { describe, expect, it } from 'vitest';
import { quoteCsvCell } from './quote-share';

describe('CSV de cotizaciones', () => {
  it('neutraliza fórmulas sin modificar valores numéricos y escapa comillas', () => {
    expect(quoteCsvCell('  =1+1')).toBe('"\'  =1+1"');
    expect(quoteCsvCell(-5)).toBe('"-5"');
    expect(quoteCsvCell('Puerto "A", Manta')).toBe('"Puerto ""A"", Manta"');
  });
});
