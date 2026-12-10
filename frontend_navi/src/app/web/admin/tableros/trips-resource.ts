import { effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardApiError, loadTrips } from '../../shared/paneles/board-api';
import type { Trip } from '../../shared/paneles/board-data';

const tripErrors = {
  forbidden: 'Tu cuenta no tiene permiso para consultar los viajes.',
  failed: 'No se pudieron cargar los viajes.',
} as const;

interface TripsResource {
  /** `null` mientras se cargan. */
  readonly trips: () => readonly Trip[] | null;
  readonly error: () => string;
  retry(): void;
}

/**
 * Viajes que alimentan las visualizaciones de un tablero. Se recargan al cambiar de sesión y,
 * si la sesión expiró (401), se vuelve al acceso conservando la ruta actual.
 * Debe llamarse en un contexto de inyección.
 */
export function tripsResource(): TripsResource {
  const sessions = inject(WebSessionService);
  const router = inject(Router);
  const trips = signal<Trip[] | null>(null);
  const error = signal('');
  const attempt = signal(0);

  effect(onCleanup => {
    attempt();
    const token = sessions.session()?.accessToken;
    trips.set(null);
    error.set('');
    if (!token) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    loadTrips(token, controller.signal).then(
      result => { if (!controller.signal.aborted) trips.set(result); },
      (failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof BoardApiError && failure.status === 401) {
          if (sessions.expire(token)) {
            void router.navigate(['/servicios'], { queryParams: { acceso: 'login', destino: router.url }, replaceUrl: true });
          }
          return;
        }
        error.set(failure instanceof BoardApiError && failure.status === 403 ? tripErrors.forbidden : tripErrors.failed);
        trips.set([]);
      },
    );
  });

  return { trips: trips.asReadonly(), error: error.asReadonly(), retry: () => attempt.update(value => value + 1) };
}
