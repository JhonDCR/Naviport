import { Component, inject, signal } from '@angular/core';
import { PermisoPromptService } from '../../../core/permisos/permiso-prompt.service';
import { aplicarTema, guardarTema, temaInicial } from '../../../core/tema';
import { DeviceUiNativeService } from '../../../core/native/device-ui-native.service';
import { motivoDeBloqueo, PermisosService } from '../../../core/permisos/permisos';
import { cerrarSesionMovil } from '../../../core/cierre-sesion';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBadge,
  IonIcon,
  IonInput,
  IonModal,
  IonTextarea,
  IonToast,
  IonToggle,
  NavController,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { ChangePasswordModalComponent } from '../../../shared/components/change-password-modal/change-password-modal.component';
import { EstiloNavegacionComponent } from '../../../shared/components/estilo-navegacion/estilo-navegacion.component';
import { DocumentoSheetComponent } from '../../../shared/components/documento-sheet/documento-sheet.component';
import { documentosParaPerfil, type DocumentoLegible } from '../../../core/contenido/indice';
import { erroresConsulta, type ErroresConsulta } from '../../../shared/formularios-cliente';
import { estadoParaCliente, isTicket } from '../../../shared/soporte/conversacion';
import { miles } from '../../llegada';

interface OperatorProfile {
  nombre?: string;
  correo?: string;
  preferencias?: {
    notificacionesPush?: boolean;
    modoOscuro?: boolean;
  };
}

interface OperatorShift {
  fechaInicio: string;
  fechaFin?: string;
  horarioAsignado?: string;
  estado: string;
}

@Component({
  selector: 'app-perfil-empleado',
  templateUrl: './perfil-empleado.page.html',
  styleUrls: ['./perfil-empleado.page.scss'],
  imports: [
    FormsModule,
    IonBadge,
    IonIcon,
    IonToggle,
    IonModal,
    IonInput,
    IonTextarea,
    IonToast,
    ChangePasswordModalComponent,
    EstiloNavegacionComponent, DocumentoSheetComponent,
  ],
})
export class PerfilEmpleadoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly nav = inject(NavController);
  private readonly permisos = inject(PermisoPromptService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly deviceUi = inject(DeviceUiNativeService);
  private readonly sistema = inject(PermisosService);
  /** Motivo por el que el interruptor de avisos está bloqueado (permiso denegado o sin soporte); `null` si se puede usar. */
  readonly avisosBloqueados = signal<string | null>(null);

  readonly pushEnabled = signal(true);
  readonly supportModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly darkMode = signal(temaInicial());
  readonly editProfileOpen = signal(false);
  readonly shiftHistoryOpen = signal(false);
  readonly passwordModalOpen = signal(false);
  /** Manual y políticas del bloque «Ayuda y legal». */
  readonly documentos = documentosParaPerfil('operador');
  readonly documentoAbierto = signal<DocumentoLegible | null>(null);
  readonly sending = signal(false);

  readonly currentShift = signal('Sin turno activo');
  readonly supportType = signal<'supervisor' | 'fallo_app'>('supervisor');
  private readonly storedUser = this.api.getMobileUser();
  operatorName = this.storedUser?.nombre?.trim() || 'Operador';
  operatorEmail = this.storedUser?.correo?.trim() || '';
  shiftHistory: Array<{ date: string; hours: string; status: string }> = [];
  /** Lo hecho hoy y en total. Es un complemento: si falla, el perfil se ve igual. */
  readonly actividad = signal<{ hoy: string; total: string; turnos: string } | null>(null);
  readonly respuestas = signal(0);

  private async loadActividad(turnos: number): Promise<void> {
    await Promise.allSettled([
      this.api.get<{ escaneosHoy?: number; totalEscaneos?: number }>('/escaner/resumen-operador').then((r) =>
        this.actividad.set({ hoy: miles(r.escaneosHoy ?? 0), total: miles(r.totalEscaneos ?? 0), turnos: miles(turnos) })),
      this.api.get<unknown[]>('/soporte/mis-tickets').then((tickets) =>
        this.respuestas.set(tickets.filter(isTicket).filter((t) => estadoParaCliente(t).label === 'Respondida').length)),
    ]);
  }

  constructor() {
    this.applyDarkMode(this.darkMode());
    void this.sistema.estado('notificaciones').then((estado) => {
      const motivo = motivoDeBloqueo('notificaciones', estado, this.sistema.nativo);
      this.avisosBloqueados.set(motivo);
      if (motivo) this.pushEnabled.set(false);
    });
    void this.loadProfile();
    if (inject(ActivatedRoute).snapshot.queryParamMap.get('soporte') === '1') this.supportModalOpen.set(true);
  }

  bugSubject = '';
  bugDescription = '';
  /** Mismas reglas que la consulta del Cliente (las del backend): error bajo cada campo tras el primer intento. */
  readonly supportErrors = signal<ErroresConsulta>({});
  private supportAttempted = false;

  revalidateSupport(): void {
    if (this.supportAttempted) this.supportErrors.set(erroresConsulta({ asunto: this.bugSubject, mensaje: this.bugDescription }));
  }

  get operatorInitial(): string {
    return this.operatorName.trim().charAt(0).toUpperCase() || 'O';
  }

  async togglePush(event: CustomEvent<{ checked: boolean }>): Promise<void> {
    const previous = this.pushEnabled();
    const toggle = event.target as HTMLIonToggleElement;
    // Activar los avisos requiere el permiso del sistema; sin él el interruptor vuelve a apagado y no se guarda nada.
    if (event.detail.checked && !(await this.permisos.asegurar('notificaciones'))) {
      toggle.checked = false;
      this.pushEnabled.set(false);
      this.toastMessage.set('Los avisos siguen desactivados: falta el permiso de notificaciones.');
      return;
    }
    this.pushEnabled.set(event.detail.checked);
    try {
      await this.api.patch('/auth/preferencias', { notificacionesPush: event.detail.checked });
      this.toastMessage.set('Preferencia guardada en tu cuenta.');
    } catch (error) {
      this.pushEnabled.set(previous);
      toggle.checked = previous;
      this.toastMessage.set(
        error instanceof Error ? `No se pudo guardar la preferencia: ${error.message}` : 'No se pudo guardar la preferencia.',
      );
    }
  }

  toggleDarkMode(event: CustomEvent<{ checked: boolean }>): void {
    this.darkMode.set(event.detail.checked);
    guardarTema(event.detail.checked);
    this.applyDarkMode(event.detail.checked);
    void this.saveDarkModePreference(event.detail.checked);
  }

  private async saveDarkModePreference(enabled: boolean): Promise<void> {
    try {
      await this.api.patch('/auth/preferencias', { modoOscuro: enabled });
      this.toastMessage.set('Tema guardado en tu cuenta.');
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error
          ? `Tema guardado en este dispositivo; no se sincronizó: ${error.message}`
          : 'Tema guardado en este dispositivo; no se sincronizó con el servidor.',
      );
    }
  }

  private applyDarkMode(enabled: boolean): void {
    aplicarTema(enabled);
    void this.deviceUi.syncStatusBar(enabled);
  }

  async loadProfile(): Promise<void> {
    try {
      const profile = await this.api.get<OperatorProfile>('/auth/perfil');
      this.operatorName = profile.nombre || this.operatorName;
      this.operatorEmail = profile.correo || this.operatorEmail;
      if (typeof profile.preferencias?.notificacionesPush === 'boolean') {
        this.pushEnabled.set(profile.preferencias.notificacionesPush && !this.avisosBloqueados());
      }
      // El tema no se toma del perfil: lo decide el dispositivo (ver core/tema.ts).
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo cargar el perfil: ${error.message}` : 'No se pudo cargar el perfil.',
      );
    }

    try {
      const turns = await this.api.get<{ turnoActivo?: OperatorShift | null; historial?: OperatorShift[] }>('/auth/turnos/mi-historial');
      this.shiftHistory = (turns.historial ?? []).map((turn) => ({
        date: new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' }).format(new Date(turn.fechaInicio)),
        hours: turn.horarioAsignado || 'Horario sin asignar',
        status: turn.estado === 'activo' ? 'Activo' : 'Completado',
      }));
      this.currentShift.set(turns.turnoActivo?.horarioAsignado || 'Sin turno activo');
      await this.loadActividad(this.shiftHistory.length);
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo cargar el historial: ${error.message}` : 'No se pudo cargar el historial.',
      );
    }
  }

  openSupportModal(type: 'supervisor' | 'fallo_app'): void {
    this.supportType.set(type);
    this.supportAttempted = false;
    this.supportErrors.set({});
    this.supportModalOpen.set(true);
  }

  abrir(ruta: string): void {
    void this.router.navigateByUrl(ruta);
  }

  async sendReport(): Promise<void> {
    if (this.sending()) return;
    this.supportAttempted = true;
    const errors = erroresConsulta({ asunto: this.bugSubject, mensaje: this.bugDescription });
    this.supportErrors.set(errors);
    if (Object.keys(errors).length) return;
    this.sending.set(true);
    try {
      const ticket = await this.api.post<{ _id?: string }>('/soporte', {
        tipo: this.supportType(),
        asunto: this.bugSubject.trim(),
        mensaje: this.bugDescription.trim(),
      });
      this.supportModalOpen.set(false);
      this.bugSubject = '';
      this.bugDescription = '';
      this.abrir(ticket._id ? `/operador/consultas/${ticket._id}` : '/operador/consultas');
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo enviar el reporte: ${error.message}` : 'No se pudo enviar el reporte.',
      );
    } finally {
      this.sending.set(false);
    }
  }

  showInfo(msg: string): void {
    this.toastMessage.set(msg);
  }

  async logout(): Promise<void> {
    const confirmado = await this.confirmacion.confirmar({
      titulo: '¿Cerrar sesión?',
      detalle: 'Tendrás que volver a ingresar en este teléfono.',
      seguro: 'Mantener sesión',
      accion: 'Cerrar sesión',
    });
    if (confirmado) await cerrarSesionMovil(this.api, this.nav);
  }

  async saveProfile(): Promise<void> {
    try {
      await this.api.patch('/auth/perfil', { nombre: this.operatorName });
      this.editProfileOpen.set(false);
      this.toastMessage.set('Perfil actualizado en tu cuenta.');
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo guardar el perfil: ${error.message}` : 'No se pudo guardar el perfil.',
      );
    }
  }
}
