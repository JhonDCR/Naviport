import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { ConexionService, isNetworkError } from '../../core/conexion.service';
import { NaviportApiError, NaviportApiService } from '../../core/naviport-api.service';
import { registrarError } from '../../core/registro-errores';

export interface InspectionPayload {
  codigoContenedor: string;
  estadoSello: 'ok' | 'sello_roto' | 'averia';
  confianza: number;
  observaciones: string;
}

export interface PendingInspection {
  id: string;
  usuarioId: string;
  creadaEn: string;
  payload: InspectionPayload;
}

export const PENDING_INSPECTIONS_KEY = 'naviport_inspecciones_pendientes';
/** Espera antes de reintentar con red pero sin éxito: crece al doble en cada fallo, hasta el máximo. */
export const RETRY_BASE_MS = 30_000;
export const RETRY_MAX_MS = 5 * 60_000;

function samePayload(a: InspectionPayload, b: InspectionPayload): boolean {
  return a.codigoContenedor === b.codigoContenedor && a.estadoSello === b.estadoSello
    && a.confianza === b.confianza && a.observaciones === b.observaciones;
}

/** Fallo que se arregla solo o reintentando (red, tiempo de espera, servidor caído o saturado). */
function isTransient(error: unknown): boolean {
  if (isNetworkError(error)) return true;
  return error instanceof NaviportApiError && (error.status === 408 || error.status === 429 || error.status >= 500);
}

/**
 * Inspecciones guardadas sin conexión. Se envían solas al volver la red (o al pulsar «Enviar
 * ahora»), en el orden en que se hicieron y solo con la sesión del operador que las registró.
 * La foto no se guarda: ocupa demasiado para el almacenamiento local; el registro sí.
 *
 * Idempotencia del lado del teléfono: la misma inspección pendiente no se guarda dos veces, cada registro se
 * borra solo cuando el servidor lo confirma (o lo rechaza de forma definitiva, con un 4xx) y un fallo pasajero
 * con red se reintenta con espera creciente (30 s, 1, 2, 4 y 5 min).
 */
@Injectable({ providedIn: 'root' })
export class InspeccionesPendientesService {
  private readonly api = inject(NaviportApiService);
  private readonly conexion = inject(ConexionService);

  private readonly all = signal<PendingInspection[]>(this.read());
  readonly sending = signal(false);
  /** Resultado del último envío, para avisar al operador. */
  readonly lastResult = signal<{ sent: number; rejected: number } | null>(null);
  private failures = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.retryTimer));
    // Solo reacciona a que vuelva la red o cambie la cola; `untracked` evita que el estado interno
    // del envío (sending) vuelva a disparar el efecto y reintente sin parar mientras falte la red.
    effect(() => {
      const online = this.conexion.online();
      const count = this.mine().length;
      untracked(() => {
        if (online && count) void this.flush();
      });
    });
  }

  /** Pendientes del operador con sesión. */
  mine(): PendingInspection[] {
    const userId = this.userId();
    return userId ? this.all().filter((item) => item.usuarioId === userId) : [];
  }

  /** Guarda la inspección; si ya hay una pendiente idéntica del mismo operador, devuelve esa y no la duplica. */
  add(payload: InspectionPayload): PendingInspection | null {
    const userId = this.userId();
    if (!userId) return null;
    const existing = this.all().find((item) => item.usuarioId === userId && samePayload(item.payload, payload));
    if (existing) return existing;
    const item: PendingInspection = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      usuarioId: userId,
      creadaEn: new Date().toISOString(),
      payload,
    };
    this.save([...this.all(), item]);
    return item;
  }

  async flush(): Promise<void> {
    if (this.sending()) return;
    clearTimeout(this.retryTimer);
    const queue = this.mine();
    if (!queue.length) return;
    this.sending.set(true);
    let sent = 0;
    let rejected = 0;
    let retryLater = false;
    try {
      for (const item of queue) {
        try {
          await this.api.post('/escaner/inspeccion-optica', item.payload);
          sent++;
        } catch (error) {
          // Sin sesión: espera a que el operador vuelva a entrar, sin perder el registro.
          if (error instanceof NaviportApiError && error.status === 401) break;
          if (isTransient(error)) {
            retryLater = true;
            break;
          }
          rejected++;
          registrarError('cola-inspecciones', error, { contenedor: item.payload.codigoContenedor, creadaEn: item.creadaEn });
        }
        this.save(this.all().filter((pending) => pending.id !== item.id));
      }
    } finally {
      this.sending.set(false);
      if (sent || rejected) this.lastResult.set({ sent, rejected });
      this.failures = retryLater ? this.failures + 1 : 0;
      if (retryLater) this.scheduleRetry();
    }
  }

  /** Reintento con espera creciente; sin red no hace falta: el regreso de la conexión dispara el envío. */
  private scheduleRetry(): void {
    if (!this.conexion.online()) return;
    const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (this.failures - 1));
    this.retryTimer = setTimeout(() => void this.flush(), delay);
  }

  private userId(): string | null {
    return this.api.getMobileUser()?.id ?? null;
  }

  private read(): PendingInspection[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(PENDING_INSPECTIONS_KEY) ?? '[]') as unknown;
      return Array.isArray(parsed) ? (parsed as PendingInspection[]) : [];
    } catch {
      return [];
    }
  }

  private save(items: PendingInspection[]): void {
    this.all.set(items);
    try {
      localStorage.setItem(PENDING_INSPECTIONS_KEY, JSON.stringify(items));
    } catch {
      // Sin almacenamiento la cola vive mientras la app esté abierta.
    }
  }
}
