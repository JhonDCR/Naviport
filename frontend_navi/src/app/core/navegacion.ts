import { Injectable, signal } from '@angular/core';

/** Cómo se muestra la navegación principal de la app móvil; lo elige cada persona en su Perfil. */
export type EstiloNavegacion = 'minimal' | 'dock' | 'pill' | 'indicador' | 'drawer';

export const CLAVE_NAVEGACION = 'naviport_estilo_navegacion';
export const ESTILO_POR_DEFECTO: EstiloNavegacion = 'indicador';

export const ESTILOS_NAVEGACION: ReadonlyArray<{ id: EstiloNavegacion; nombre: string; detalle: string }> = [
  { id: 'indicador', nombre: 'Tab Indicator', detalle: 'Línea fina sobre la pestaña activa' },
  { id: 'minimal', nombre: 'Minimal Clean', detalle: 'Solo iconos, sin texto' },
  { id: 'pill', nombre: 'Pill Highlight', detalle: 'Cápsula en la pestaña activa' },
  { id: 'dock', nombre: 'Floating Dock', detalle: 'Barra flotante de bordes suaves' },
  { id: 'drawer', nombre: 'Menú lateral', detalle: 'Oculta la barra y usa un botón de menú' },
];

function esEstilo(valor: unknown): valor is EstiloNavegacion {
  return ESTILOS_NAVEGACION.some(({ id }) => id === valor);
}

/**
 * Preferencia guardada en este dispositivo (`localStorage`), compartida por Cliente y Operador. El estilo se
 * publica también en `html[data-navegacion]` para que `movil.scss` reserve el espacio que ocupa cada uno.
 */
@Injectable({ providedIn: 'root' })
export class NavegacionService {
  readonly estilo = signal<EstiloNavegacion>(this.leer());

  constructor() {
    this.publicar(this.estilo());
  }

  elegir(estilo: EstiloNavegacion): void {
    this.estilo.set(estilo);
    this.publicar(estilo);
    try {
      localStorage.setItem(CLAVE_NAVEGACION, estilo);
    } catch {
      /* Sin almacenamiento, la elección dura lo que la pestaña. */
    }
  }

  private leer(): EstiloNavegacion {
    try {
      const guardado = localStorage.getItem(CLAVE_NAVEGACION);
      return esEstilo(guardado) ? guardado : ESTILO_POR_DEFECTO;
    } catch {
      return ESTILO_POR_DEFECTO;
    }
  }

  private publicar(estilo: EstiloNavegacion): void {
    if (typeof document !== 'undefined') document.documentElement.dataset['navegacion'] = estilo;
  }
}
