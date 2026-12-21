import { ErrorHandler, Injectable } from '@angular/core';

/** Un error con lo necesario para rastrearlo: dónde ocurrió, cuándo y en qué pantalla. */
export interface ErrorRegistrado {
  cuando: string;
  origen: string;
  mensaje: string;
  ruta: string;
  contexto?: Record<string, string | number | boolean | null>;
}

const MAXIMO = 30;
const recientes: ErrorRegistrado[] = [];

function mensajeDe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function rutaActual(): string {
  return typeof location === 'undefined' ? '' : location.pathname;
}

/**
 * Registro central de errores. Escribe en la consola con un prefijo común (`[NaviPort] origen`) y guarda los
 * últimos en memoria para revisarlos en el dispositivo (`erroresRecientes()` desde las herramientas de depuración).
 * El contexto no debe llevar tokens ni datos personales: solo método, ruta de la API, estado y similares.
 */
export function registrarError(origen: string, error: unknown, contexto?: ErrorRegistrado['contexto']): ErrorRegistrado {
  const registro: ErrorRegistrado = { cuando: new Date().toISOString(), origen, mensaje: mensajeDe(error), ruta: rutaActual(), contexto };
  recientes.push(registro);
  if (recientes.length > MAXIMO) recientes.shift();
  console.error(`[NaviPort] ${origen} · ${registro.ruta}`, contexto ?? '', error);
  return registro;
}

export function erroresRecientes(): readonly ErrorRegistrado[] {
  return [...recientes];
}

/** Errores que nadie capturó (plantillas, efectos, promesas de Angular): pasan por el registro central. */
@Injectable()
export class NaviportErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    registrarError('sin-capturar', error);
  }
}
