import { DestroyRef, inject, signal } from '@angular/core';
import { SessionApi } from './session-api';

/** Lista de la API con su estado de carga. Créala en un contexto de inyección; al destruirse cancela lo pendiente. */
export class Records<T> {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  /** `null` hasta la primera respuesta; una recarga fallida conserva lo anterior. */
  readonly items = signal<readonly T[] | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor(private readonly path: string, private readonly failure: string) {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      this.items.set(await this.api.list(this.path, this.lifetime.signal) as unknown as T[]);
    } catch {
      if (!this.lifetime.signal.aborted) this.error.set(this.failure);
    } finally {
      this.loading.set(false);
    }
  }
}
