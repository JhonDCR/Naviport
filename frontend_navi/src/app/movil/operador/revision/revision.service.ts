import { computed, inject, Injectable, signal } from '@angular/core';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { type CargaActiva, type ContenedorEnRevision, contenedoresEnRevision, mismaClave, type ResultadoRevision, type Revisado, siguienteDe } from './revision';

/** Qué contenedores faltan por revisar. Lo comparten Inicio, Escanear y la lista completa. */
@Injectable({ providedIn: 'root' })
export class RevisionService {
  private readonly api = inject(NaviportApiService);

  readonly contenedores = signal<ContenedorEnRevision[]>([]);
  readonly estado = signal<'cargando' | 'listo' | 'fallo'>('cargando');
  readonly faltan = computed(() => this.contenedores().filter(({ resultado }) => !resultado));
  readonly hechos = computed(() => this.contenedores().length - this.faltan().length);
  readonly avance = computed(() => this.contenedores().length ? this.hechos() / this.contenedores().length : 0);

  async cargar(): Promise<void> {
    try {
      const [cargas, revisados] = await Promise.all([this.api.get<CargaActiva[]>('/cargas'), this.api.get<Revisado[]>('/escaner/revisados')]);
      this.contenedores.set(contenedoresEnRevision(cargas, revisados));
      this.estado.set('listo');
    } catch {
      // Con una lista ya cargada se sigue trabajando sin señal.
      if (!this.contenedores().length) this.estado.set('fallo');
    }
  }

  /** Lo recién guardado cuenta al momento, también sin conexión. */
  marcar(codigo: string, resultado: ResultadoRevision): void {
    this.contenedores.update((lista) => lista.map((c) => (mismaClave(c.original) === mismaClave(codigo) ? { ...c, resultado } : c)));
  }

  siguiente(codigo: string): ContenedorEnRevision | null {
    return siguienteDe(codigo, this.contenedores());
  }

  buscar(codigo: string): ContenedorEnRevision | null {
    const clave = mismaClave(codigo);
    return this.contenedores().find((c) => mismaClave(c.original) === clave || mismaClave(c.codigo) === clave) ?? null;
  }
}
