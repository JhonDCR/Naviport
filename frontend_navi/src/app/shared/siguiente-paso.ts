/**
 * Siguiente paso de un envío que aún no termina, para cerrar su historial con lo que falta («Arribo a Guayaquil ·
 * previsto 23 dic 2026») en lugar de terminar en el último movimiento registrado. Lo usan la web y la app móvil.
 */
export interface SiguientePaso {
  titulo: string;
  /** Fecha prevista (ms) o `null` si la naviera aún no la da. */
  fecha: number | null;
  detalle: string;
}

export interface DatosDelViaje {
  /** Estado del viaje tal como lo da la API (`programado`, `en_ruta`, `retrasado`, `finalizado`…). */
  estado: string;
  origen: string | null;
  destino: string | null;
  salida: number | null;
  llegada: number | null;
}

export function siguientePaso(viaje: DatosDelViaje): SiguientePaso | null {
  const estado = viaje.estado.toLowerCase();
  if (estado.includes('finaliz') || estado.includes('entreg')) return null;
  if (estado.includes('program') || estado.includes('planific')) {
    return {
      titulo: viaje.origen ? `Zarpe desde ${viaje.origen}` : 'Zarpe del buque',
      fecha: viaje.salida,
      detalle: 'Salida prevista del buque con tu contenedor.',
    };
  }
  return {
    titulo: viaje.destino ? `Arribo a ${viaje.destino}` : 'Arribo al puerto de destino',
    fecha: viaje.llegada,
    detalle: estado.includes('retras') || estado.includes('demor')
      ? 'El viaje va con retraso: la naviera confirmará la nueva fecha.'
      : 'Llegada estimada al puerto de destino.',
  };
}
