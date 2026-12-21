import { Injectable, signal } from '@angular/core';

/**
 * Confirmación de una acción sensible (cerrar sesión, terminar turno, descartar lo escrito).
 * Siempre dos salidas: la segura (`seguro`, por defecto «Volver») y la acción explícita (`accion`, con su verbo).
 * Cerrar con la `X`, el fondo o el gesto equivale a la salida segura.
 */
export interface Confirmacion {
  /** Una línea: la pregunta. */
  titulo: string;
  /** Como mucho una línea de contexto: qué pasa si se confirma. */
  detalle?: string;
  accion: string;
  seguro?: string;
  /** `peligro` pinta la acción en rojo (cierra o pierde algo); `normal`, en el color principal. */
  tono?: 'peligro' | 'normal';
}

@Injectable({ providedIn: 'root' })
export class ConfirmacionService {
  private pendiente: ((confirmado: boolean) => void) | null = null;
  readonly actual = signal<Confirmacion | null>(null);

  /** Abre la hoja (`ConfirmSheetComponent`, una por shell) y resuelve `true` solo con la acción explícita. */
  confirmar(confirmacion: Confirmacion): Promise<boolean> {
    this.resolver(false); // una nueva pregunta descarta la anterior: ninguna promesa queda colgada
    return new Promise<boolean>((resolve) => {
      this.pendiente = resolve;
      this.actual.set({ seguro: 'Volver', tono: 'peligro', ...confirmacion });
    });
  }

  aceptar(): void {
    this.resolver(true);
  }

  cancelar(): void {
    this.resolver(false);
  }

  private resolver(confirmado: boolean): void {
    const resolve = this.pendiente;
    this.pendiente = null;
    this.actual.set(null);
    resolve?.(confirmado);
  }
}
