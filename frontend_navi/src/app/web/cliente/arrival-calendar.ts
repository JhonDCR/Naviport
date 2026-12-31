import type { DownloadableFile } from '../shared/ui/download-file';

function dateTime(epoch: number): string {
  return new Date(epoch).toISOString().replace(/[-:]|\.\d{3}/g, '');
}

function escapeText(value: string): string {
  return value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&');
}

const encoder = new TextEncoder();
const lineLimit = 75;

function fold(line: string): string {
  let bytes = 0;
  let result = '';
  for (const character of line) {
    const length = encoder.encode(character).length;
    if (bytes + length > lineLimit) {
      result += '\r\n ';
      bytes = 1;
    }
    result += character;
    bytes += length;
  }
  return result;
}

export function arrivalCalendar(
  shipment: { id: string; code: string; destination?: string },
  eta: number,
  now = Date.now(),
): DownloadableFile {
  const uid = encodeURIComponent(shipment.id);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NaviPort//Seguimiento web//ES',
    'BEGIN:VEVENT',
    `UID:${uid}@naviport`,
    `DTSTAMP:${dateTime(now)}`,
    `DTSTART:${dateTime(eta)}`,
    `SUMMARY:${escapeText('Arribo estimado · ' + shipment.code)}`,
    'DESCRIPTION:Fecha estimada. Consulta NaviPort para ver cualquier actualización.',
    ...(shipment.destination ? [`LOCATION:${escapeText(shipment.destination)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const suffix = shipment.code.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'envio';
  return {
    blob: new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }),
    filename: `naviport-arribo-${suffix}.ics`,
  };
}
