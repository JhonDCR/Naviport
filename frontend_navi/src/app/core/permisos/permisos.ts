import { inject, Injectable, InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CAMERA_PLUGIN } from '../native/camera-native.service';

/**
 * Permisos del dispositivo que usa la app. Contrato único para navegador y nativo:
 * - `por-preguntar`: nunca se pidió; el sistema todavía mostrará su diálogo.
 * - `denegado`: el usuario dijo que no. Desde aquí el sistema ya no vuelve a preguntar (en el navegador,
 *   siempre; en Android, tras el segundo rechazo), así que solo se recupera desde los ajustes.
 * - `no-disponible`: no hay hardware o API (p. ej. sin cámara, o `Notification` ausente en un WebView).
 *
 * Invariante: consultar (`estado`) nunca muestra el diálogo del sistema; solo `solicitar` lo hace, y la UI
 * debe explicar el motivo antes (ver `PermisoPromptService`). Ningún permiso bloquea el resto de la app.
 */
export type Permiso = 'camara' | 'notificaciones';
export type EstadoPermiso = 'concedido' | 'por-preguntar' | 'denegado' | 'no-disponible';

/** Puerto de notificaciones: la implementación web usa `Notification`; la nativa, el plugin de Capacitor. */
export interface NotificacionesPort {
  estado(): Promise<EstadoPermiso>;
  solicitar(): Promise<EstadoPermiso>;
}

/** Traduce el vocabulario de los plugins de Capacitor (`prompt`, `prompt-with-rationale`, `denied`, `granted`). */
export function estadoDesdePlugin(valor: string | undefined): EstadoPermiso {
  if (valor === 'granted') return 'concedido';
  if (valor === 'denied') return 'denegado';
  return 'por-preguntar';
}

const notificacionesWeb: NotificacionesPort = {
  async estado() {
    if (typeof Notification === 'undefined') return 'no-disponible';
    return Notification.permission === 'granted' ? 'concedido' : Notification.permission === 'denied' ? 'denegado' : 'por-preguntar';
  },
  async solicitar() {
    if (typeof Notification === 'undefined') return 'no-disponible';
    const resultado = await Notification.requestPermission();
    return resultado === 'granted' ? 'concedido' : resultado === 'denied' ? 'denegado' : 'por-preguntar';
  },
};

/** En nativo el plugin se carga bajo demanda: en el navegador no se descarga su código. */
const notificacionesNativas: NotificacionesPort = {
  async estado() {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return estadoDesdePlugin((await LocalNotifications.checkPermissions()).display);
  },
  async solicitar() {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return estadoDesdePlugin((await LocalNotifications.requestPermissions()).display);
  },
};

export const NOTIFICACIONES_PORT = new InjectionToken<NotificacionesPort>('NOTIFICACIONES_PORT', {
  providedIn: 'root',
  factory: () => (Capacitor.isNativePlatform() ? notificacionesNativas : notificacionesWeb),
});

/** Pasos para recuperar un permiso denegado, según dónde corre la app. */
export function ayudaParaPermiso(permiso: Permiso, nativo: boolean): string {
  const nombre = permiso === 'camara' ? 'Cámara' : 'Notificaciones';
  return nativo
    ? `Abre Ajustes › Aplicaciones › NaviPort › Permisos › ${nombre} y elige «Permitir».`
    : `Toca el icono junto a la dirección web › Permisos del sitio › ${nombre} › Permitir, y recarga.`;
}

/**
 * Motivo de una línea para mostrar un control bloqueado, o `null` si el permiso no lo bloquea.
 * Una opción bloqueada se muestra deshabilitada con este motivo, nunca seleccionable.
 */
export function motivoDeBloqueo(permiso: Permiso, estado: EstadoPermiso, nativo: boolean): string | null {
  const nombre = permiso === 'camara' ? 'la cámara' : 'las notificaciones';
  if (estado === 'no-disponible') return `Este dispositivo no admite ${nombre}.`;
  if (estado === 'denegado') {
    return nativo ? `Bloqueadas en Ajustes › NaviPort › Permisos.` : `Bloqueadas en los permisos del sitio del navegador.`;
  }
  return null;
}

@Injectable({ providedIn: 'root' })
export class PermisosService {
  private readonly camaraNativa = inject(CAMERA_PLUGIN);
  private readonly notificaciones = inject(NOTIFICACIONES_PORT);

  get nativo(): boolean {
    return Capacitor.isNativePlatform();
  }

  async estado(permiso: Permiso): Promise<EstadoPermiso> {
    try {
      return permiso === 'camara' ? await this.estadoCamara() : await this.notificaciones.estado();
    } catch {
      // Si el sistema no sabe responder, se trata como pendiente: el diálogo del sistema es la fuente de verdad.
      return 'por-preguntar';
    }
  }

  /** Muestra el diálogo del sistema. Llamar solo después de explicar el motivo. */
  async solicitar(permiso: Permiso): Promise<EstadoPermiso> {
    try {
      return permiso === 'camara' ? await this.solicitarCamara() : await this.notificaciones.solicitar();
    } catch {
      return 'denegado';
    }
  }

  private async estadoCamara(): Promise<EstadoPermiso> {
    if (this.nativo) return estadoDesdePlugin((await this.camaraNativa.checkPermissions()).camera);
    if (!navigator.mediaDevices?.getUserMedia) return 'no-disponible';
    // `Permissions API` no existe en todos los navegadores (Safari): sin ella no se puede saber sin preguntar.
    const consulta = await navigator.permissions?.query({ name: 'camera' as PermissionName }).catch(() => null);
    if (!consulta) return 'por-preguntar';
    return consulta.state === 'granted' ? 'concedido' : consulta.state === 'denied' ? 'denegado' : 'por-preguntar';
  }

  private async solicitarCamara(): Promise<EstadoPermiso> {
    if (this.nativo) {
      return estadoDesdePlugin((await this.camaraNativa.requestPermissions({ permissions: ['camera'] })).camera);
    }
    if (!navigator.mediaDevices?.getUserMedia) return 'no-disponible';
    try {
      // Abrir y cerrar enseguida basta para que el navegador pregunte; la cámara real la abre el escáner.
      const flujo = await navigator.mediaDevices.getUserMedia({ video: true });
      flujo.getTracks().forEach((pista) => pista.stop());
      return 'concedido';
    } catch (error) {
      const nombre = error instanceof Error ? error.name : '';
      if (/^(NotAllowed|PermissionDenied|Security)/.test(nombre)) return 'denegado';
      if (/^(NotFound|DevicesNotFound|OverconstrainedError)/.test(nombre)) return 'no-disponible';
      return 'por-preguntar'; // cámara ocupada u otro fallo transitorio: no es una decisión del usuario
    }
  }
}
