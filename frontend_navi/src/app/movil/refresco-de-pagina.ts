import { signal } from '@angular/core';

/** Pantalla móvil que sabe recargar sus datos al deslizar hacia abajo. */
export interface Refrescable {
  refrescar(): Promise<void>;
}

export function esRefrescable(value: unknown): value is Refrescable {
  return !!value && typeof (value as Partial<Refrescable>).refrescar === 'function';
}

/**
 * Las pantallas viven dentro del `ion-content` del shell, así que el `ion-refresher` también:
 * el shell lo conecta con la pantalla activa y lo desactiva en las que no tienen nada que recargar.
 */
export class RefrescoDePagina {
  readonly disponible = signal(false);
  private pagina: Refrescable | null = null;

  activar(component: unknown): void {
    this.pagina = esRefrescable(component) ? component : null;
    this.disponible.set(this.pagina !== null);
  }

  desactivar(): void {
    this.pagina = null;
    this.disponible.set(false);
  }

  async refrescar(event: Event): Promise<void> {
    try {
      await this.pagina?.refrescar();
    } finally {
      await (event.target as { complete?: () => Promise<void> } | null)?.complete?.();
    }
  }
}
