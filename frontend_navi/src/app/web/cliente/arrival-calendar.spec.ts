import { describe, expect, it } from 'vitest';
import { arrivalCalendar } from './arrival-calendar';

describe('Calendario de arribo', () => {
  it('usa UTC y permite importar el evento sin alterar su hora estimada', async () => {
    const eta = Date.parse('2026-12-02T13:45:00-05:00');
    const file = arrivalCalendar({ id: 'shipment-1', code: '#CN-9823', destination: 'Guayaquil, Ecuador' }, eta, 0);
    const contents = await file.blob.text();
    expect(file.filename).toBe('naviport-arribo-CN-9823.ics');
    expect(contents).toContain('DTSTART:20261202T184500Z');
    expect(contents).toContain('LOCATION:Guayaquil\\, Ecuador');
  });

  it('escapa saltos de línea y pliega los textos largos por bytes', async () => {
    const file = arrivalCalendar({ id: 'shipment-2', code: '#CN-0001', destination: 'Pórtico '.repeat(20) + '\nEND:VEVENT' }, 0);
    const contents = await file.blob.text();
    expect(contents.split('\r\n').filter((line) => line === 'END:VEVENT')).toHaveLength(1);
    for (const line of contents.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
