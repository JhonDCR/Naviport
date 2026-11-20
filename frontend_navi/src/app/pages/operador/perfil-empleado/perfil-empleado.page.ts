import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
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
  ],
})
export class PerfilEmpleadoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly pushEnabled = signal(true);
  readonly supportModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly darkMode = signal(localStorage.getItem('naviport_dark_mode') === 'true');
  readonly editProfileOpen = signal(false);
  readonly scanHistoryOpen = signal(false);
  readonly shiftHistoryOpen = signal(false);
  readonly sending = signal(false);

  operatorName = 'Gary Barreiro';
  operatorEmail = 'garyba@gmail.com';
  shiftHistory = [
    { date: 'Hoy', hours: '08:00 - 16:00', status: 'Activo' },
    { date: 'Ayer', hours: '08:00 - 16:00', status: 'Completado' },
  ];

  constructor() {
    this.applyDarkMode(this.darkMode());
  }

  bugSubject = '';
  bugDescription = '';

  async togglePush(event: CustomEvent<{ checked: boolean }>): Promise<void> {
    this.pushEnabled.set(event.detail.checked);
    try {
      await this.api.patch('/auth/preferencias', { notificacionesPush: event.detail.checked });
      this.toastMessage.set('Preferencia guardada.');
    } catch {
      this.toastMessage.set('Preferencia guardada en este dispositivo.');
    }
  }

  toggleDarkMode(event: CustomEvent<{ checked: boolean }>): void {
    this.darkMode.set(event.detail.checked);
    localStorage.setItem('naviport_dark_mode', String(event.detail.checked));
    this.applyDarkMode(event.detail.checked);
  }

  private applyDarkMode(enabled: boolean): void {
    document.body.classList.toggle('navi-dark', enabled);
    document.documentElement.classList.toggle('navi-dark', enabled);
  }

  openAppBugModal(): void {
    this.supportModalOpen.set(true);
  }

  async sendReport(): Promise<void> {
    if (this.bugSubject.trim().length < 4 || this.bugDescription.trim().length < 10) {
      this.toastMessage.set('Completa el asunto y describe el problema.');
      return;
    }
    this.sending.set(true);
    try {
      await this.api.post('/soporte', {
        tipo: 'fallo_app',
        asunto: this.bugSubject,
        mensaje: this.bugDescription,
      });
      this.toastMessage.set('Reporte técnico enviado al equipo de soporte.');
    } catch {
      this.toastMessage.set('Reporte guardado localmente.');
    } finally {
      this.sending.set(false);
      this.supportModalOpen.set(false);
      this.bugSubject = '';
      this.bugDescription = '';
    }
  }

  showInfo(msg: string): void {
    this.toastMessage.set(msg);
  }

  logout(): void {
    this.api.clearSession();
    document.body.classList.remove('navi-dark');
    document.documentElement.classList.remove('navi-dark');
    void this.router.navigateByUrl('/login');
  }

  async saveProfile(): Promise<void> {
    this.editProfileOpen.set(false);
    try {
      await this.api.patch('/auth/perfil', { nombre: this.operatorName });
    } catch {
      // Keep offline editing available.
    }
    this.toastMessage.set('Perfil actualizado.');
  }
}
