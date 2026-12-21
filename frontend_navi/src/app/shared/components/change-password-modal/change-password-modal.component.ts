import { Component, inject, input, output, signal } from '@angular/core';
import { mensajeCambioPassword } from '../../../core/mensajes-sesion';
import { FormsModule } from '@angular/forms';
import {
  IonIcon,
  IonInput,
  IonModal,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';

@Component({
  selector: 'app-change-password-modal',
  templateUrl: './change-password-modal.component.html',
  styleUrls: ['./change-password-modal.component.scss'],
  imports: [FormsModule, IonIcon, IonInput, IonModal],
})
export class ChangePasswordModalComponent {
  private readonly api = inject(NaviportApiService);

  readonly isOpen = input(false);
  readonly isOpenChange = output<boolean>();
  readonly notify = output<string>();
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';

  async submit(): Promise<void> {
    this.errorMessage.set(null);
    if (this.newPassword.length < 6) {
      this.errorMessage.set('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.errorMessage.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    this.saving.set(true);
    try {
      const resultado = await this.api.patch<{ otrasSesionesCerradas?: boolean } | null>('/auth/cambiar-password', {
        passwordActual: this.currentPassword,
        passwordNueva: this.newPassword,
      });
      this.currentPassword = '';
      this.newPassword = '';
      this.confirmPassword = '';
      this.isOpenChange.emit(false);
      this.notify.emit(mensajeCambioPassword(resultado?.otrasSesionesCerradas));
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'No se pudo actualizar la contraseña.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    this.errorMessage.set(null);
    this.currentPassword = '';
    this.newPassword = '';
    this.confirmPassword = '';
    this.isOpenChange.emit(false);
  }
}
