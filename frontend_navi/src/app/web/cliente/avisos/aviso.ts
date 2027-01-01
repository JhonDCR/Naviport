import { alertCircleOutline, boatOutline, chatbubbleOutline, documentTextOutline, locationOutline, notificationsOutline } from 'ionicons/icons';
import type { Tono } from '../envio';

export { timeAgo as haceCuanto } from '../../shared/ui/format';

export interface Aviso {
  id: string;
  tipo?: string;
  titulo: string;
  mensaje: string;
  codigoContenedor?: string | null;
  /** Cotización o consulta de la que trata, cuando la hay. */
  referenciaId?: string | null;
  fecha: string;
  leida: boolean;
}

export type ClaseAviso = 'envios' | 'cotizaciones' | 'consultas' | 'otros';

interface Destino { ruta: string[]; consulta?: Record<string, string>; accion: string }

/** Los avisos de cotización comparten ID con la cotización que anuncian. */
function cotizacionDe(aviso: Aviso): string | null {
  return aviso.tipo === 'sistema' && /^Cotización (aprobada|rechazada)$/u.test(aviso.titulo)
    && /^[a-f\d]{24}$/i.test(aviso.id) ? aviso.id : null;
}

export function claseDeAviso(aviso: Aviso): ClaseAviso {
  if (cotizacionDe(aviso)) return 'cotizaciones';
  if (aviso.tipo === 'soporte') return 'consultas';
  return aviso.codigoContenedor ? 'envios' : 'otros';
}

/** Pantalla que resuelve el aviso; `null` si solo informa. */
export function destinoDeAviso(aviso: Aviso): Destino | null {
  switch (claseDeAviso(aviso)) {
    case 'cotizaciones': return { ruta: ['/portal-cliente/cotizaciones'], consulta: { solicitud: aviso.id }, accion: 'Ver la cotización' };
    case 'consultas': return { ruta: ['/portal-cliente/soporte'], consulta: { consulta: aviso.referenciaId ?? 'todas' }, accion: 'Ver la respuesta' };
    case 'envios': return { ruta: ['/portal-cliente/envios', aviso.codigoContenedor ?? ''], accion: 'Ver el envío' };
    case 'otros': return null;
  }
}

export function iconoDeAviso(aviso: Aviso): string {
  switch (claseDeAviso(aviso)) {
    case 'cotizaciones': return documentTextOutline;
    case 'consultas': return chatbubbleOutline;
    default: return ({ retraso: alertCircleOutline, arribo_proximo: boatOutline, evento_timeline: locationOutline } as Record<string, string>)[aviso.tipo ?? '']
      ?? notificationsOutline;
  }
}

export function tonoDeAviso(aviso: Aviso): Tono {
  if (aviso.tipo === 'retraso' || aviso.titulo === 'Cotización rechazada') return 'danger';
  if (aviso.titulo === 'Cotización aprobada' || aviso.tipo === 'soporte') return 'success';
  return aviso.tipo === 'arribo_proximo' ? 'info' : 'neutral';
}

/** «#CN-9823: en_altamar» → «#CN-9823: en altamar». */
export function tituloDeAviso(aviso: Aviso): string {
  return aviso.titulo.replaceAll('_', ' ');
}
