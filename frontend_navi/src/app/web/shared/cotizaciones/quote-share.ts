export function quoteCsvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
