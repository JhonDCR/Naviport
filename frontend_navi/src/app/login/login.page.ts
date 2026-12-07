import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonIcon,
  IonInput,
} from '@ionic/angular';
import { UserRole } from '../shared/mock-data';
import { NaviportApiError, NaviportApiService } from '../core/naviport-api.service';
import { WebSessionService } from '../web/acceso/web-session.service';

type AccessMode = 'login' | 'register';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [FormsModule, IonContent, IonCard, IonCardContent, IonInput, IonButton, IonIcon],
})
export class LoginPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly webSession = inject(WebSessionService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly mode = signal<AccessMode>('login');

  name = '';
  email = '';
  password = '';

  selectMode(mode: AccessMode): void {
    this.mode.set(mode);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.password = '';
  }

  async submit(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      const correo = this.email.trim();
      if (this.mode() === 'register') {
        const nombre = this.name.trim();
        if (nombre.length < 2) {
          this.errorMessage.set('Escribe tu nombre o el de tu empresa.');
          return;
        }
        if (new TextEncoder().encode(this.password).length > 72) {
          this.errorMessage.set('La contraseña es demasiado larga. Elige una más corta.');
          return;
        }
        await this.api.post('/auth/registro', { nombre, correo, password: this.password });
        this.email = correo;
        this.password = '';
        this.mode.set('login');
        this.successMessage.set('Cuenta de cliente creada. Inicia sesión para continuar.');
        return;
      }

      const session = await this.api.post<{
        accessToken: string;
        usuario: { id: string; rol: UserRole; nombre: string; correo: string };
      }>('/auth/login', { correo, password: this.password });
      this.api.setSession(session.accessToken, session.usuario);
      if (session.usuario.rol === 'gerente' || session.usuario.rol === 'admin') {
        this.webSession.start(session);
      }
      const roleRoute: Record<UserRole, string> = {
        cliente: '/cliente/inicio',
        operador: '/operador/inicio',
        gerente: '/gerente/dashboard',
        admin: '/admin/buques',
      };
      await this.router.navigateByUrl(roleRoute[session.usuario.rol]);
    } catch (error) {
      if (error instanceof NaviportApiError && error.status === 409) {
        this.errorMessage.set('Ese correo ya tiene una cuenta. Inicia sesión.');
      } else if (error instanceof NaviportApiError && error.status === 401) {
        this.api.clearSession();
        this.errorMessage.set('Correo o contraseña incorrectos. Verifica tu acceso.');
      } else if (error instanceof NaviportApiError && error.status === 400) {
        this.errorMessage.set('Revisa los datos del formulario.');
      } else {
        this.errorMessage.set(
          error instanceof Error ? error.message : 'No se pudo completar el acceso. Inténtalo otra vez.',
        );
      }
    } finally {
      this.loading.set(false);
    }
  }

  backToIntro(): void {
    void this.router.navigateByUrl('/introduccion');
  }
}
