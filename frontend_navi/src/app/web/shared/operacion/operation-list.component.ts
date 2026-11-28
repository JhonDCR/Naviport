import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { WebSessionService } from '../../acceso/web-session.service';
import { readWebData, webRequest } from '../api/web-api';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { OperationSource, operationRows } from './operation-sources';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: ReturnType<typeof operationRows> };

@Component({
  selector: 'app-operation-list',
  imports: [WebSkeletonComponent],
  templateUrl: './operation-list.component.html',
  styleUrl: './operation-list.component.scss',
})
export class OperationListComponent {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly retry = signal(0);
  private readonly result = signal<{ token: string; state: ListState } | null>(null);

  readonly source = input.required<OperationSource>();
  readonly role = input.required<'admin' | 'gerente'>();
  readonly search = linkedSignal(() => this.query().get('q') ?? '');
  readonly state = computed<ListState>(() => {
    const account = this.sessions.session();
    if (account?.usuario.rol !== this.role()) {
      return { kind: 'error', message: 'Inicia sesión con una cuenta autorizada para consultar estos datos.' };
    }
    const result = this.result();
    return result?.token === account.accessToken ? result.state : { kind: 'loading' };
  });
  readonly filtered = computed(() => {
    const state = this.state();
    if (state.kind !== 'ready') return [];
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    return state.rows.filter(({ cells }) => cells.some((cell) => String(cell).toLocaleLowerCase('es-EC').includes(query)));
  });

  constructor() {
    effect((onCleanup) => {
      const account = this.sessions.session();
      const source = this.source();
      const role = this.role();
      this.retry();
      if (account?.usuario.rol !== role) return;
      const request = new AbortController();
      onCleanup(() => request.abort());
      this.result.set({ token: account.accessToken, state: { kind: 'loading' } });
      void this.load(source, account.accessToken, request.signal).then((state) => {
        if (!request.signal.aborted) this.result.set({ token: account.accessToken, state });
      });
    });
  }

  reload(): void {
    this.retry.update((value) => value + 1);
  }

  private async load(source: OperationSource, token: string, signal: AbortSignal): Promise<ListState> {
    try {
      const response = await webRequest(source.endpoint, { token, signal });
      signal.throwIfAborted();
      if (response.status === 401 && this.sessions.expire(token)) {
        void this.router.navigate(['/servicios'], {
          queryParams: { acceso: 'login', destino: this.router.url },
          replaceUrl: true,
        });
      }
      if (response.status === 401 || response.status === 403) {
        return { kind: 'error', message: 'Tu cuenta no tiene acceso a esta consulta.' };
      }
      if (!response.ok) throw new Error('API request failed');
      return { kind: 'ready', rows: operationRows(await readWebData(response), source) };
    } catch {
      return { kind: 'error', message: 'No pudimos cargar los datos. Intenta de nuevo.' };
    }
  }
}
