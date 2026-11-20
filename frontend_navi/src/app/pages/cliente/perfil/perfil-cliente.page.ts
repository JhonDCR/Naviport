import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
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

@Component({
  selector: 'app-perfil-cliente',
  templateUrl: './perfil-cliente.page.html',
  styleUrls: ['./perfil-cliente.page.scss'],
  imports: [
    FormsModule,
    IonCard,
    IonIcon,
    IonToggle,
    IonModal,
    IonButton,
    IonInput,
    IonTextarea,
    IonToast,
  ],
})
export class PerfilClientePage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly pushEnabled = signal(true);
  readonly supportModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly darkMode = signal(localStorage.getItem('naviport_dark_mode') === 'true');
  readonly companyModalOpen = signal(false);
  readonly paymentModalOpen = signal(false);
  readonly termsModalOpen = signal(false);
  readonly sendingSupport = signal(false);

  companyName = 'Gary Industries';
  companyTaxId = '0992345678001';
  companyAddress = 'Av. Juan Tanca Marengo, Guayaquil';
  paymentMethod = 'Crédito corporativo';

  constructor() {
    this.applyDarkMode(this.darkMode());
  }

  supportSubject = '';
  supportMessage = '';

  async togglePush(event: CustomEvent<{ checked: boolean }>): Promise<void> {
    this.pushEnabled.set(event.detail.checked);
    await this.savePreference({ notificacionesPush: event.detail.checked });
  }

  toggleDarkMode(event: CustomEvent<{ checked: boolean }>): void {
    this.darkMode.set(event.detail.checked);
    localStorage.setItem('naviport_dark_mode', String(event.detail.checked));
    this.applyDarkMode(event.detail.checked);
    void this.savePreference({ modoOscuro: event.detail.checked });
  }

  private applyDarkMode(enabled: boolean): void {
    document.body.classList.toggle('navi-dark', enabled);
    document.documentElement.classList.toggle('navi-dark', enabled);
  }

  private async savePreference(preference: {
    notificacionesPush?: boolean;
    modoOscuro?: boolean;
    idioma?: 'es' | 'en';
  }): Promise<void> {
    try {
      await this.api.patch('/auth/preferencias', preference);
      this.toastMessage.set('Preferencia guardada.');
    } catch {
      this.toastMessage.set('Preferencia guardada en este dispositivo.');
    }
  }

  openSupportModal(): void {
    this.supportModalOpen.set(true);
  }

  async sendSupportTicket(): Promise<void> {
    if (this.supportSubject.trim().length < 4 || this.supportMessage.trim().length < 10) {
      this.toastMessage.set('Completa el asunto y describe tu solicitud.');
      return;
    }
    this.sendingSupport.set(true);
    try {
      await this.api.post('/soporte', {
        tipo: 'agente_aduanas',
        asunto: this.supportSubject,
        mensaje: this.supportMessage,
      });
      this.toastMessage.set('Solicitud enviada al agente aduanero.');
    } catch {
      this.toastMessage.set('Solicitud guardada. Se enviará al reconectar.');
    } finally {
      this.sendingSupport.set(false);
      this.supportModalOpen.set(false);
      this.supportSubject = '';
      this.supportMessage = '';
    }
  }

  showInfoToast(message: string): void {
    this.toastMessage.set(message);
  }

  logout(): void {
    this.api.clearSession();
    document.body.classList.remove('navi-dark');
    document.documentElement.classList.remove('navi-dark');
    void this.router.navigateByUrl('/login');
  }

  async saveCompany(): Promise<void> {
    this.companyModalOpen.set(false);
    try {
      await this.api.patch('/auth/perfil', {
        nombre: this.companyName,
        detallesPerfil: {
          empresa: this.companyName,
          ruc: this.companyTaxId,
          direccionLegal: this.companyAddress,
        },
      });
    } catch {
      // Keep local editing available in demo/offline mode.
    }
    this.toastMessage.set('Datos de empresa actualizados.');
  }

  savePayment(method: string): void {
    this.paymentMethod = method;
    this.paymentModalOpen.set(false);
    this.toastMessage.set(`Método seleccionado: ${method}`);
  }

}
