/**
 * Nombre visible de cada estado de viaje, igual en todos los roles (Cliente, Operador, Gerencia y Administración)
 * y en web y móvil. El valor de la API (`retrasado`, `en_ruta`…) no se muestra nunca tal cual.
 */
export const ETIQUETAS_ESTADO_VIAJE = {
  programado: 'Programado',
  en_ruta: 'En ruta',
  retrasado: 'Con retraso',
  finalizado: 'Finalizado',
} as const;

export type EstadoViaje = keyof typeof ETIQUETAS_ESTADO_VIAJE;

/** Etiqueta del estado; si la API trae uno desconocido, lo muestra legible («en_aduana» → «En aduana»). */
export function etiquetaEstadoViaje(estado: string | null | undefined): string {
  if (!estado) return 'Sin estado';
  const conocido = (ETIQUETAS_ESTADO_VIAJE as Record<string, string>)[estado];
  if (conocido) return conocido;
  const texto = estado.replaceAll('_', ' ').trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
