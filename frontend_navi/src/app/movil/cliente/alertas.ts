import { fechaCorta, fechaYHora } from '../../shared/fecha-corta.pipe';
import { sinDemo } from '../demo.pipe';
import { AlertaCliente, TemaAlerta } from '../mobile.models';

/** Una fila de Alertas: una alerta suelta o varias iguales del mismo día. */
export interface FilaDeAlertas {
  id: string;
  titulo: string;
  detalle: string;
  hora: string;
  sinLeer: number;
  alertas: Array<{ alerta: AlertaCliente; detalle: string }>;
}
export interface DiaDeAlertas {
  dia: string;
  filas: FilaDeAlertas[];
}

export const TEMAS: Record<TemaAlerta, { nombre: string; icono: string }> = {
  retrasos: { nombre: 'Retrasos', icono: 'time-outline' },
  envios: { nombre: 'Envíos', icono: 'boat-outline' },
  cotizaciones: { nombre: 'Precios', icono: 'pricetag-outline' },
  consultas: { nombre: 'Respuestas', icono: 'chatbubbles-outline' },
  otros: { nombre: 'Otras', icono: 'information-circle-outline' },
};

function temaDe(tipo: string, titulo: string): TemaAlerta {
  if (tipo === 'retraso' || tipo.includes('incidente')) return 'retrasos';
  if (tipo === 'arribo_proximo' || tipo === 'evento_timeline') return 'envios';
  // El servidor manda las cotizaciones como avisos de sistema: se reconocen por su título.
  if (titulo.startsWith('Cotización')) return 'cotizaciones';
  return tipo === 'soporte' ? 'consultas' : 'otros';
}

/** Dónde se resuelve una alerta del cliente; `null` si no hay nada que abrir. */
export function destinoDeAlerta({ tema, contenedor, referencia }: Pick<AlertaCliente, 'tema' | 'contenedor' | 'referencia'>): string | null {
  if (tema === 'cotizaciones') return '/cliente/cotizaciones';
  if (tema === 'consultas') return referencia ? `/cliente/consultas/${encodeURIComponent(referencia)}` : '/cliente/consultas';
  return contenedor ? `/cliente/detalle/${encodeURIComponent(contenedor)}` : null;
}

/** Lo mismo para el operador: las respuestas abren su chat y lo que habla de un contenedor lo abre para revisarlo. */
export function destinoParaOperador({ tema, contenedor, referencia }: Pick<AlertaCliente, 'tema' | 'contenedor' | 'referencia'>): string | null {
  if (tema === 'consultas') return referencia ? `/operador/consultas/${encodeURIComponent(referencia)}` : '/operador/consultas';
  return contenedor ? `/operador/escaner?codigo=${encodeURIComponent(contenedor.replace(/^#/, ''))}` : null;
}

/** Alertas tal como llegan de la API; lo que falta se sustituye, nunca se inventa una fecha. */
export function leerAlertas(datos: readonly unknown[]): AlertaCliente[] {
  if (!Array.isArray(datos)) return [];
  return datos.map((valor, i) => {
    const item = valor as Record<string, unknown>;
    const fecha = new Date(String(item['fecha'] ?? item['tiempo'] ?? item['time'] ?? ''));
    return {
      id: String(item['id'] ?? `notif-${i}`),
      title: String(item['titulo'] ?? item['title'] ?? 'Actualización'),
      detail: String(item['mensaje'] ?? item['detail'] ?? 'Hay información nueva.'),
      date: Number.isNaN(fecha.getTime()) ? null : fecha,
      unread: item['leida'] === false || item['unread'] === true,
      tema: temaDe(String(item['tipo'] ?? ''), String(item['titulo'] ?? '')),
      contenedor: typeof item['codigoContenedor'] === 'string' ? item['codigoContenedor'] : null,
      referencia: typeof item['referenciaId'] === 'string' ? item['referenciaId'] : null,
    };
  });
}

/** A partir de cuántas alertas iguales en un día se juntan en una fila. */
const MINIMO_PARA_JUNTAR = 3;

/** «9+» a partir de diez: el número exacto se lee en Alertas. */
export function cuentaCorta(total: number): string {
  return total > 9 ? '9+' : String(total);
}

/** El título del servidor en palabras del cliente. «En 0 días» significa que la fecha prevista ya se cumplió. */
export function tituloDeAlerta(titulo: string): string {
  const dias = /^Arribo estimado en (\d+) días?$/.exec(titulo)?.[1];
  if (dias) return dias === '0' ? 'Fecha de llegada cumplida' : `Llega en ${dias} ${dias === '1' ? 'día' : 'días'}`;
  const limpio = sinDemo(titulo).replace(/^Arribo próximo de /, 'Llegada próxima de ');
  // Con el contenedor en el título, el código interno del viaje sobra.
  return limpio.includes('#') ? limpio.replace(/\s*\([A-Z]+-[\w-]+\)$/, '') : limpio;
}

export function detalleDeAlerta(detalle: string): string {
  return sinDemo(detalle)
    .replace(/^Tu contenedor (\S+) llegará pronto a (.+?)\.$/, '$1, destino $2')
    .replace(/ → /g, ' – ')
    .replace(/\bETA reprogramada\b/, 'Llegada reprogramada');
}

function nombreDelDia(fecha: Date | null, ahora: number): string {
  if (!fecha) return 'Sin fecha';
  const dia = fechaCorta(fecha);
  if (dia === fechaCorta(ahora)) return 'Hoy';
  return dia === fechaCorta(ahora - 86_400_000) ? 'Ayer' : dia;
}

/** Alertas por día, de la más reciente a la más antigua; las que repiten título en un día quedan en una sola fila. */
export function alertasPorDia(alertas: readonly AlertaCliente[], ahora = Date.now()): DiaDeAlertas[] {
  const orden = [...alertas].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
  const dias = new Map<string, Map<string, AlertaCliente[]>>();
  for (const alerta of orden) {
    const dia = nombreDelDia(alerta.date, ahora);
    const titulos = dias.get(dia) ?? new Map<string, AlertaCliente[]>();
    dias.set(dia, titulos.set(alerta.title, [...(titulos.get(alerta.title) ?? []), alerta]));
  }
  return [...dias].map(([dia, titulos]) => ({
    dia,
    filas: [...titulos.values()].flatMap((iguales) =>
      iguales.length < MINIMO_PARA_JUNTAR ? iguales.map((alerta) => fila([alerta])) : [fila(iguales)],
    ),
  }));
}

function fila(alertas: AlertaCliente[]): FilaDeAlertas {
  const [primera] = alertas;
  const detalles = alertas.map((alerta) => ({ alerta, detalle: detalleDeAlerta(alerta.detail) }));
  return {
    id: primera.id,
    titulo: tituloDeAlerta(primera.title),
    detalle: alertas.length > 1 ? `${alertas.length} alertas` : detalles[0].detalle,
    hora: alertas.length > 1 || !primera.date ? '' : fechaYHora(primera.date).split(' · ')[1],
    sinLeer: alertas.filter((alerta) => alerta.unread).length,
    alertas: detalles,
  };
}
