/**
 * Reglas de los formularios del Operador (reportar incidente y registrar hito). Cada error se muestra bajo su campo,
 * igual que en los formularios del Cliente, en lugar de un aviso suelto que tapa la pantalla.
 */
export type CampoIncidente = 'viaje' | 'detalle';
export type CampoHito = 'contenedor' | 'estado' | 'ubicacion';

export function erroresIncidente(datos: { viajeId: string; detalle: string }): Partial<Record<CampoIncidente, string>> {
  const errores: Partial<Record<CampoIncidente, string>> = {};
  if (!datos.viajeId) errores.viaje = 'Elige el viaje del incidente.';
  if (datos.detalle.trim().length < 10) errores.detalle = 'Describe qué pasó (10 caracteres o más).';
  return errores;
}

export function erroresHito(datos: { contenedor: string; estado: string; ubicacion: string }): Partial<Record<CampoHito, string>> {
  const errores: Partial<Record<CampoHito, string>> = {};
  if (!datos.contenedor.trim()) errores.contenedor = 'Elige un contenedor o escribe su código.';
  if (datos.estado.trim().length < 3) errores.estado = 'Escribe el hito (3 caracteres o más).';
  if (datos.ubicacion.trim().length < 2) errores.ubicacion = 'Escribe la ubicación o terminal.';
  return errores;
}
