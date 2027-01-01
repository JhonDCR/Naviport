import { fechaCorta } from '../../../shared/fecha-corta.pipe';
import { dia, fechaBreve } from '../../llegada';

export interface Preparativo { id: string; titulo: string; detalle: string; cuando: string; pronto: boolean }

const LISTA = [
  { id: 'manifiesto', dias: 7, titulo: 'Revisa el manifiesto', detalle: 'Que el peso y los productos estén bien.' },
  { id: 'documentos', dias: 5, titulo: 'Ten lista la factura y la lista de empaque', detalle: 'Son lo primero que se pide para retirar la carga.' },
  { id: 'aduana', dias: 3, titulo: 'Habla con tu agente de aduana', detalle: 'Confirma qué más necesita de ti.' },
  { id: 'transporte', dias: 2, titulo: 'Reserva el transporte', detalle: 'Un camión para sacar el contenedor del puerto.' },
  { id: 'bodega', dias: 1, titulo: 'Avisa a tu bodega', detalle: 'Espacio y personas para descargar.' },
] as const;

/** Qué hacer antes de que llegue la carga y hasta qué día conviene. Sin fecha de llegada no hay plazos que dar. */
export function preparativos(llegada: string, ahora = new Date()): Preparativo[] {
  const numero = dia(llegada);
  const hoy = dia(fechaCorta(ahora));
  if (numero === null || hoy === null || numero < hoy) return [];
  return LISTA.map(({ dias, ...resto }) => {
    const limite = numero - dias;
    // Mediodía de Ecuador: la fecha no cambia de día al escribirla.
    const fecha = fechaBreve(fechaCorta(new Date(limite * 86_400_000 + 17 * 3_600_000)), ahora);
    return { ...resto, cuando: limite <= hoy ? 'Ahora' : `Antes del ${fecha}`, pronto: limite <= hoy };
  });
}

const clave = (envio: string) => `naviport.preparativos.${envio}`;

export function leerHechos(envio: string): ReadonlySet<string> {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(clave(envio)) ?? '[]');
    return new Set(Array.isArray(guardado) ? guardado.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function guardarHechos(envio: string, hechos: ReadonlySet<string>): void {
  try { localStorage.setItem(clave(envio), JSON.stringify([...hechos])); } catch { /* se ve marcado hasta cerrar la pantalla */ }
}
