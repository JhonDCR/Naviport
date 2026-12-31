/**
 * Saludo según la hora local, neutro en género («Bienvenido» no lo es): Buenos días (5–11),
 * Buenas tardes (12–18), Buenas noches (resto).
 */
export function saludoPorHora(fecha: Date = new Date()): string {
  const hora = fecha.getHours();
  if (hora >= 5 && hora < 12) return 'Buenos días';
  if (hora >= 12 && hora < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Primer nombre para un saludo cercano sin repetir el nombre completo («Javier Mendoza» → «Javier»). */
export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? '';
}
