import { inject, Injectable, signal } from '@angular/core';
import { type EstadoPermiso, type Permiso, PermisosService } from './permisos';

export interface SolicitudPermiso {
  permiso: Permiso;
  /** Qué vista mostrar: explicar (`por-preguntar`) o guiar a los ajustes (`denegado`). */
  estado: Extract<EstadoPermiso, 'por-preguntar' | 'denegado'>;
}

/**
 * Orquesta «explicar antes de preguntar». `asegurar` devuelve `true` solo si el permiso quedó concedido;
 * si no (rechazo, «ahora no», sin hardware) devuelve `false` y quien llama sigue con su alternativa
 * (p. ej. escribir el código a mano): el permiso nunca bloquea la app.
 *
 * La hoja visible (`PermisoSheetComponent`) lee `solicitud()`; hay una sola montada en cada shell.
 */
@Injectable({ providedIn: 'root' })
export class PermisoPromptService {
  private readonly permisos = inject(PermisosService);
  private pendiente: ((concedido: boolean) => void) | null = null;

  readonly solicitud = signal<SolicitudPermiso | null>(null);
  /** `true` mientras el diálogo del sistema está abierto: la hoja bloquea sus botones. */
  readonly esperandoSistema = signal(false);

  async asegurar(permiso: Permiso): Promise<boolean> {
    const estado = await this.permisos.estado(permiso);
    if (estado === 'concedido') return true;
    if (estado === 'no-disponible') return false;
    // Una segunda solicitud con la hoja abierta cancela la primera: evita promesas colgadas.
    this.resolver(false);
    return new Promise<boolean>((resolve) => {
      this.pendiente = resolve;
      this.solicitud.set({ permiso, estado });
    });
  }

  /** «Permitir»: muestra el diálogo del sistema. Si se rechaza, la hoja pasa a las instrucciones de ajustes. */
  async permitir(): Promise<void> {
    const actual = this.solicitud();
    if (!actual || this.esperandoSistema()) return;
    this.esperandoSistema.set(true);
    try {
      const estado = await this.permisos.solicitar(actual.permiso);
      if (estado === 'concedido') this.resolver(true);
      else if (estado === 'no-disponible') this.resolver(false);
      else this.solicitud.set({ permiso: actual.permiso, estado: 'denegado' });
    } finally {
      this.esperandoSistema.set(false);
    }
  }

  /** «Ya lo activé»: vuelve a consultar sin mostrar el diálogo del sistema. */
  async reintentar(): Promise<void> {
    const actual = this.solicitud();
    if (!actual) return;
    const estado = await this.permisos.estado(actual.permiso);
    if (estado === 'concedido') this.resolver(true);
  }

  /** «Ahora no» o cerrar con la `X`/el fondo. */
  descartar(): void {
    this.resolver(false);
  }

  private resolver(concedido: boolean): void {
    const resolve = this.pendiente;
    this.pendiente = null;
    this.solicitud.set(null);
    resolve?.(concedido);
  }
}
