import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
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
import { DeviceUiNativeService } from '../../../core/native/device-ui-native.service';
import { ChangePasswordModalComponent } from '../../../shared/components/change-password-modal/change-password-modal.component';
import { WebSessionService } from '../../../web/acceso/web-session.service';

interface ClientSupportTicket {
  _id?: string;
  codigo?: string;
  tipo?: string;
  asunto: string;
  prioridad?: 'baja' | 'media' | 'alta' | string;
  estado: 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado' | string;
  respuesta?: string;
  createdAt?: string;
}

interface ClientProfile {
  nombre?: string;
  correo?: string;
  detallesPerfil?: {
    empresa?: string;
    ruc?: string;
    direccionLegal?: string;
  };
  preferencias?: {
    notificacionesPush?: boolean;
    modoOscuro?: boolean;
  };
}

@Component({
  selector: 'app-perfil-cliente',
  templateUrl: './perfil-cliente.page.html',
  styleUrls: ['./perfil-cliente.page.scss'],
  imports: [
    FormsModule,
    IonBadge,
    IonCard,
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
export class PerfilClientePage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(NaviportApiService);
  private readonly deviceUi = inject(DeviceUiNativeService);
  private readonly webSession = inject(WebSessionService);

  readonly pushEnabled = signal(true);
  readonly supportModalOpen = signal(false);
  readonly supportTicketsOpen = signal(false);
  readonly loadingSupportTickets = signal(false);
  readonly supportTickets = signal<ClientSupportTicket[]>([]);
  readonly supportTicketsError = signal('');
  readonly toastMessage = signal<string | null>(null);
  readonly darkMode = signal(localStorage.getItem('naviport_dark_mode') === 'true');
  readonly companyModalOpen = signal(false);
  readonly termsModalOpen = signal(false);
  readonly passwordModalOpen = signal(false);
  readonly sendingSupport = signal(false);

  private readonly storedUser = this.api.getStoredUser();
  companyName = this.storedUser?.nombre?.trim() || 'Cliente NaviPort';
  companyTaxId = '';
  companyAddress = '';
  profileEmail = this.storedUser?.correo?.trim() || '';

  get companyInitial(): string {
    return this.companyName.trim().charAt(0).toUpperCase() || 'C';
  }
  constructor() {
    this.applyDarkMode(this.darkMode());
    if (this.route.snapshot.queryParamMap.get('soporte') === '1') {
      this.supportModalOpen.set(true);
    }
    void this.loadProfile();
  }

  async loadProfile(): Promise<void> {
    try {
      const profile = await this.api.get<ClientProfile>('/auth/perfil');
      this.companyName = profile.detallesPerfil?.empresa || profile.nombre || this.companyName;
      this.companyTaxId = profile.detallesPerfil?.ruc ?? '';
      this.companyAddress = profile.detallesPerfil?.direccionLegal ?? '';
      this.profileEmail = profile.correo || this.profileEmail;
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
  }

  supportSubject = '';
  supportMessage = '';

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
    void this.deviceUi.syncStatusBar(enabled);
  }

  openSupportModal(): void {
    this.supportModalOpen.set(true);
  }

  async openSupportTickets(): Promise<void> {
    this.supportTicketsOpen.set(true);
    await this.loadSupportTickets();
  }

  async loadSupportTickets(): Promise<void> {
    this.loadingSupportTickets.set(true);
    this.supportTicketsError.set('');
    try {
      const tickets = await this.api.get<ClientSupportTicket[]>('/soporte/mis-tickets');
      this.supportTickets.set(tickets);
    } catch (error) {
      this.supportTicketsError.set(
        error instanceof Error ? error.message : 'No se pudieron cargar tus tickets de soporte.',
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

  ticketPriorityLabel(priority?: string): string {
    const labels: Record<string, string> = {
      alta: 'Prioridad alta',
      media: 'Prioridad media',
      baja: 'Prioridad baja',
    };
    return priority ? (labels[priority] ?? `Prioridad ${priority}`) : 'Prioridad media';
  }

  ticketDate(date?: string): string {
    if (!date) return 'Fecha no disponible';
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime())
      ? 'Fecha no disponible'
      : new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' }).format(parsed);
  }

  async sendSupportTicket(): Promise<void> {
    if (this.sendingSupport()) return;
    if (this.supportSubject.trim().length < 4 || this.supportMessage.trim().length < 10) {
      this.toastMessage.set('Completa el asunto y describe tu solicitud.');
      return;
    }
    this.sendingSupport.set(true);
    try {
      const created = await this.api.post<ClientSupportTicket>('/soporte', {
        tipo: 'agente_aduanas',
        asunto: this.supportSubject,
        mensaje: this.supportMessage,
      });
      this.toastMessage.set(
        `Ticket${created?.codigo ? ` ${created.codigo}` : ''} enviado al agente aduanero.`,
      );
      this.supportModalOpen.set(false);
      this.supportSubject = '';
      this.supportMessage = '';
      void this.loadSupportTickets();
    } catch {
      this.toastMessage.set('No se pudo enviar la solicitud. Comprueba tu conexión e inténtalo de nuevo.');
    } finally {
      this.sendingSupport.set(false);
    }
  }

  showInfoToast(message: string): void {
    this.toastMessage.set(message);
  }

  openQuotes(): void {
    void this.router.navigateByUrl('/cliente/cotizaciones');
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

  async saveCompany(): Promise<void> {
    try {
      await this.api.patch('/auth/perfil', {
        nombre: this.companyName,
        detallesPerfil: {
          empresa: this.companyName,
          ruc: this.companyTaxId,
          direccionLegal: this.companyAddress,
        },
      });
      this.companyModalOpen.set(false);
      this.toastMessage.set('Datos de empresa actualizados en tu cuenta.');
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudieron guardar los datos: ${error.message}` : 'No se pudieron guardar los datos.',
      );
    }
  }

}
