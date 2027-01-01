import { DestroyRef, Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { WebSessionService } from '../acceso/web-session.service';
import { readWebData, webRequest } from '../shared/api/web-api';
import type { Aviso } from './avisos/aviso';

/** Cada cuánto se buscan avisos nuevos con la pestaña a la vista. */
const cadaMs = 45_000;

/**
 * Avisos de la cuenta activa: una sola lista para la campana y la página de Avisos, así lo que se lee en una
 * queda leído en la otra. Mientras la pestaña está a la vista se actualiza sola.
 */
@Injectable({ providedIn: 'root' })
export class AvisosPendientes {
  private readonly session = inject(WebSessionService).session;
  private readonly token = computed(() => this.session()?.accessToken);
  /** `null` hasta la primera respuesta. */
  readonly avisos = linkedSignal<string | undefined, readonly Aviso[] | null>({ source: this.token, computation: () => null });
  readonly count = computed(() => this.avisos()?.filter(item => !item.leida).length ?? 0);
  readonly error = signal('');
  /** Sube con cada marca de leído: una consulta que salió antes no debe deshacerla. */
  private cambios = 0;

  /** Publica una lista recién consultada por otra pantalla. */
  publicar(avisos: readonly Aviso[]): void {
    this.avisos.set([...avisos].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha)));
  }

  /** Consulta al entrar, al volver a la pestaña y cada cierto tiempo, hasta que `destroy` termine. */
  seguir(destroy: DestroyRef): void {
    const refrescar = () => { if (document.visibilityState === 'visible') void this.load(); };
    const reloj = setInterval(refrescar, cadaMs);
    document.addEventListener('visibilitychange', refrescar);
    destroy.onDestroy(() => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', refrescar);
    });
  }

  async load(signal?: AbortSignal): Promise<void> {
    const token = this.token();
    if (!token) return;
    const antes = this.cambios;
    try {
      const response = await webRequest('cargas/notificaciones', { token, signal });
      const data = response.ok ? await readWebData(response) : null;
      if (Array.isArray(data) && this.token() === token && antes === this.cambios) this.publicar(data as Aviso[]);
    } catch { /* Sin conexión se conserva la última lista. */ }
  }

  /** Marca al instante y, si el servidor no lo confirma, lo deshace y lo dice. */
  async leer(aviso: Aviso): Promise<void> {
    if (!aviso.leida) await this.marcar(item => item.id === aviso.id, `cargas/notificaciones/${encodeURIComponent(aviso.id)}/leer`);
  }

  async leerTodos(): Promise<void> {
    if (this.count()) await this.marcar(() => true, 'cargas/notificaciones/leer-todas');
  }

  private async marcar(cuales: (aviso: Aviso) => boolean, path: string): Promise<void> {
    const token = this.token();
    if (!token) return;
    const marcados = new Set((this.avisos() ?? []).filter(item => !item.leida && cuales(item)).map(item => item.id));
    const poner = (leida: boolean) => this.avisos.update(lista => lista?.map(item => marcados.has(item.id) ? { ...item, leida } : item) ?? null);
    this.cambios++;
    this.error.set('');
    poner(true);
    try {
      const response = await webRequest(path, { token, method: 'PATCH' });
      if (!response.ok) throw new Error();
    } catch {
      if (this.token() !== token) return;
      poner(false);
      this.error.set('No pudimos marcarlo como leído. Inténtalo de nuevo.');
    } finally {
      this.cambios++;
    }
  }
}
