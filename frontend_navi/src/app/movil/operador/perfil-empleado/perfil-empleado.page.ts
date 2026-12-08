import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonIcon,
  IonInput,
  IonModal,
  IonTextarea,
  IonToast,
  IonToggle,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { ChangePasswordModalComponent } from '../../../shared/components/change-password-modal/change-password-modal.component';
import { MobileScanRecord } from '../../mobile.models';
import { WebSessionService } from '../../../web/acceso/web-session.service';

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

interface ApiScanRecord {
  id: string;
  codigoLeido?: string;
  buqueNombre?: string;
  observaciones?: string | null;
  confianza?: number;
  estadoVerificacion?: string;
  estadoSello?: string;
  rutaArchivo?: string;
  tiempoRelativo?: string;
  fecha?: string | Date;
}

interface SupportTicket {
  _id?: string;
  codigo?: string;
  tipo: 'supervisor' | 'fallo_app' | string;
  asunto: string;
  estado: 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado' | string;
  respuesta?: string;
  createdAt?: string;
}

@Component({
  selector: 'app-perfil-empleado',
  templateUrl: './perfil-empleado.page.html',
  styleUrls: ['./perfil-empleado.page.scss'],
  imports: [
    FormsModule,
    IonCard,
    IonBadge,
    IonIcon,
    IonToggle,
    IonModal,
    IonButton,
    IonInput,
    IonTextarea,
    IonToast,
    ChangePasswordModalComponent,
  ],
})
export class PerfilEmpleadoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly webSession = inject(WebSessionService);

  readonly pushEnabled = signal(true);
  readonly supportModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly darkMode = signal(localStorage.getItem('naviport_dark_mode') === 'true');
  readonly editProfileOpen = signal(false);
  readonly scanHistoryOpen = signal(false);
  readonly shiftHistoryOpen = signal(false);
  readonly passwordModalOpen = signal(false);
  readonly supportTicketsOpen = signal(false);
  readonly loadingSupportTickets = signal(false);
  readonly supportTickets = signal<SupportTicket[]>([]);
  readonly supportTicketsError = signal('');
  readonly sending = signal(false);

  readonly currentShift = signal('Sin turno activo');
  readonly supportType = signal<'supervisor' | 'fallo_app'>('supervisor');
  private readonly storedUser = this.api.getStoredUser();
  operatorName = this.storedUser?.nombre?.trim() || 'Operador';
  operatorEmail = this.storedUser?.correo?.trim() || '';
  shiftHistory: Array<{ date: string; hours: string; status: string }> = [];
  readonly historyScans = signal<MobileScanRecord[]>([]);

  constructor() {
    this.applyDarkMode(this.darkMode());
    void this.loadProfile();
  }

  bugSubject = '';
  bugDescription = '';

  get operatorInitial(): string {
    return this.operatorName.trim().charAt(0).toUpperCase() || 'O';
  }

  async togglePush(event: CustomEvent<{ checked: boolean }>): Promise<void> {
    const previous = this.pushEnabled();
    this.pushEnabled.set(event.detail.checked);
    try {
      await this.api.patch('/auth/preferencias', { notificacionesPush: event.detail.checked });
      this.toastMessage.set('Preferencia guardada en tu cuenta.');
    } catch (error) {
      this.pushEnabled.set(previous);
      this.toastMessage.set(
        error instanceof Error ? `No se pudo guardar la preferencia: ${error.message}` : 'No se pudo guardar la preferencia.',
      );
    }
  }

  toggleDarkMode(event: CustomEvent<{ checked: boolean }>): void {
    this.darkMode.set(event.detail.checked);
    localStorage.setItem('naviport_dark_mode', String(event.detail.checked));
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
    document.body.classList.toggle('navi-dark', enabled);
    document.documentElement.classList.toggle('navi-dark', enabled);
  }

  async loadProfile(): Promise<void> {
    try {
      const profile = await this.api.get<OperatorProfile>('/auth/perfil');
      this.operatorName = profile.nombre || this.operatorName;
      this.operatorEmail = profile.correo || this.operatorEmail;
      if (typeof profile.preferencias?.notificacionesPush === 'boolean') {
        this.pushEnabled.set(profile.preferencias.notificacionesPush);
      }
      if (typeof profile.preferencias?.modoOscuro === 'boolean') {
        this.darkMode.set(profile.preferencias.modoOscuro);
        localStorage.setItem('naviport_dark_mode', String(profile.preferencias.modoOscuro));
        this.applyDarkMode(profile.preferencias.modoOscuro);
      }
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo cargar el perfil: ${error.message}` : 'No se pudo cargar el perfil.',
      );
    }

    try {
      const [turns, scans] = await Promise.all([
        this.api.get<{ turnoActivo?: OperatorShift | null; historial?: OperatorShift[] }>(
          '/auth/turnos/mi-historial',
        ),
        this.api.get<ApiScanRecord[]>('/escaner/historial?soloMios=true&limit=10'),
      ]);
      this.shiftHistory = (turns.historial ?? []).map((turn) => ({
        date: new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' }).format(new Date(turn.fechaInicio)),
        hours: turn.horarioAsignado || 'Horario sin asignar',
        status: turn.estado === 'activo' ? 'Activo' : 'Completado',
      }));
      this.currentShift.set(turns.turnoActivo?.horarioAsignado || 'Sin turno activo');
      this.historyScans.set(scans.map((scan) => {
        const code = scan.codigoLeido || 'Código desconocido';
        const verification = `${scan.estadoVerificacion ?? scan.estadoSello ?? ''}`.toLowerCase();
        return {
          id: scan.id,
          code: code.startsWith('#') ? code : `#${code}`,
          vessel: scan.buqueNombre || 'Buque asignado',
          timeAgo: scan.tiempoRelativo || 'Reciente',
          info: scan.observaciones || 'Inspección registrada',
          status: verification.includes('aver') ? 'Avería' : verification.includes('sello') ? 'Sello' : 'OK',
          confidence: scan.confianza ?? 0,
          image: this.api.getMediaUrl(scan.rutaArchivo),
        };
      }));
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo cargar el historial: ${error.message}` : 'No se pudo cargar el historial.',
      );
    }
  }

  onHistoryPhotoError(scanId: string): void {
    this.historyScans.update((items) =>
      items.map((item) => item.id === scanId ? { ...item, image: null } : item),
    );
  }

  openSupportModal(type: 'supervisor' | 'fallo_app'): void {
    this.supportType.set(type);
    this.supportModalOpen.set(true);
  }

  async openSupportTickets(): Promise<void> {
    this.supportTicketsOpen.set(true);
    this.loadingSupportTickets.set(true);
    this.supportTicketsError.set('');
    try {
      const tickets = await this.api.get<SupportTicket[]>('/soporte/mis-tickets');
      this.supportTickets.set(tickets);
    } catch (error) {
      this.supportTicketsError.set(
        error instanceof Error ? error.message : 'No se pudieron cargar tus solicitudes.',
      );
    } finally {
      this.loadingSupportTickets.set(false);
    }
  }

  ticketStateLabel(state: string): string {
    const labels: Record<string, string> = {
      abierto: 'Abierto',
      en_proceso: 'En proceso',
      resuelto: 'Resuelto',
      cerrado: 'Cerrado',
    };
    return labels[state] ?? state;
  }

  ticketDate(date?: string): string {
    if (!date) return 'Fecha no disponible';
    const timestamp = new Date(date);
    return Number.isNaN(timestamp.getTime())
      ? 'Fecha no disponible'
      : new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' }).format(timestamp);
  }

  async sendReport(): Promise<void> {
    if (this.sending()) return;
    if (this.bugSubject.trim().length < 4 || this.bugDescription.trim().length < 10) {
      this.toastMessage.set('Completa el asunto y describe el problema.');
      return;
    }
    this.sending.set(true);
    try {
      const ticket = await this.api.post<SupportTicket>('/soporte', {
        tipo: this.supportType(),
        asunto: this.bugSubject,
        mensaje: this.bugDescription,
      });
      this.toastMessage.set(
        `Ticket${ticket.codigo ? ` ${ticket.codigo}` : ''} enviado a ${
          this.supportType() === 'fallo_app' ? 'administración' : 'gerencia'
        }. Puedes seguirlo en Mis solicitudes.`,
      );
      this.supportModalOpen.set(false);
      this.bugSubject = '';
      this.bugDescription = '';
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
    try {
      await this.api.logout();
    } catch (error) {
      console.error('No se pudo revocar la sesión en el servidor:', error);
    } finally {
      const activeWebSession = this.webSession.session();
      if (activeWebSession) {
        this.webSession.expire(activeWebSession.accessToken);
      }
      await this.router.navigateByUrl(
        Capacitor.isNativePlatform() ? '/login' : '/login-movil',
        { replaceUrl: true },
      );
    }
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
