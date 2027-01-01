import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { alPedirConfirmacion, isRecord, readWebData, webRequest } from '../api/web-api';

/** Lo mismo que exige el servidor: pasado este tiempo desde que entró o confirmó, pide la contraseña. */
const vigenciaMs = 15 * 60_000;

export interface Peticion {
  titulo: string;
  aviso: string;
  /** Sin contraseña solo avisa de las consecuencias. */
  clave: boolean;
  /** Nuevo valor de la opción del perfil: se guarda con la misma contraseña. */
  activar?: boolean;
}

/** Momento en que empezó la sesión, según su token. */
function inicioDe(token: string | undefined): number {
  try {
    const datos = JSON.parse(atob((token ?? '').split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as { iat?: unknown };
    return typeof datos.iat === 'number' ? datos.iat * 1000 : 0;
  } catch {
    return 0;
  }
}

/** Pregunta a Administración quién es antes de un cambio delicado. En los demás roles no interviene. */
@Injectable({ providedIn: 'root' })
export class ConfirmarIdentidad {
  private readonly session = inject(WebSessionService).session;
  private readonly token = computed(() => this.session()?.accessToken);
  /** Opción del perfil de Administración; `null` hasta consultarla. */
  readonly activa = linkedSignal<string | undefined, boolean | null>({ source: this.token, computation: () => null });
  private readonly ultima = linkedSignal({ source: this.token, computation: token => inicioDe(token) });
  private resolver?: (confirmado: boolean) => void;
  private enCurso?: Promise<boolean>;
  readonly peticion = signal<Peticion | null>(null);

  constructor() {
    // El servidor rechazó un cambio porque pasó demasiado tiempo: se confirma y se reintenta solo.
    alPedirConfirmacion(() => this.pedir({ clave: true, titulo: 'Confirma que eres tú', aviso: 'Pasó un rato desde la última vez que confirmaste tu contraseña.' }));
  }

  /**
   * Antes de abrir una edición. Con la opción activa pide la contraseña: siempre si hay `aviso`; si no, cuando ya pasó
   * un rato. Con la opción apagada solo muestra el aviso, salvo `soloClave`.
   */
  async antesDe(titulo: string, aviso = '', soloClave = false): Promise<boolean> {
    if (this.session()?.usuario.rol !== 'admin') return true;
    if (!await this.consultar()) return !aviso || soloClave || this.pedir({ titulo, aviso, clave: false });
    if (!aviso && Date.now() - this.ultima() < vigenciaMs) return true;
    return this.pedir({ clave: true, titulo, aviso: aviso || 'Pasó un rato desde la última vez que confirmaste tu contraseña.' });
  }

  /** Enciende o apaga la opción; las dos cosas exigen la contraseña. */
  cambiarOpcion(activar: boolean): Promise<boolean> {
    return this.pedir({
      clave: true, activar, titulo: activar ? 'Activar la confirmación' : 'Desactivar la confirmación',
      aviso: activar ? 'Desde ahora pediremos tu contraseña antes de cambiar algo que ya está en marcha.' : 'Cualquiera que use tu sesión abierta podrá cambiar datos sin tu contraseña.',
    });
  }

  /** Lee la opción una vez por sesión. Si falla, decide el servidor al guardar. */
  async consultar(): Promise<boolean> {
    const [token, conocida] = [this.token(), this.activa()];
    if (conocida !== null || !token) return conocida ?? false;
    try {
      const response = await webRequest('auth/perfil', { token });
      const perfil = response.ok ? await readWebData(response) : null;
      const preferencias = isRecord(perfil) ? perfil['preferencias'] : null;
      if (!isRecord(perfil)) return false;
      const activa = isRecord(preferencias) && preferencias['confirmarCambios'] === true;
      if (this.token() === token) this.activa.set(activa);
      return activa;
    } catch {
      return false;
    }
  }

  responder(confirmado: boolean): void {
    const peticion = this.peticion();
    if (confirmado && peticion?.clave) this.ultima.set(Date.now());
    if (confirmado && peticion?.activar !== undefined) this.activa.set(peticion.activar);
    this.peticion.set(null);
    this.enCurso = undefined;
    this.resolver?.(confirmado);
    this.resolver = undefined;
  }

  private pedir(peticion: Peticion): Promise<boolean> {
    return this.enCurso ??= new Promise<boolean>(resolve => {
      this.resolver = resolve;
      this.peticion.set(peticion);
    });
  }
}
