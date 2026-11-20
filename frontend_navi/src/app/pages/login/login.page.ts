import { Component, computed, inject, signal } from '@angular/core';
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
import { UserRole } from '../../shared/mock-data';
import { NaviportApiService } from '../../core/naviport-api.service';

interface RoleOption {
  role: UserRole;
  label: string;
  subtitle: string;
  email: string;
  route: string;
  icon: string;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    role: 'cliente',
    label: 'Cliente',
    subtitle: 'Gary Industries · Seguimiento',
    email: 'garyin@gmail.com',
    route: '/cliente/inicio',
    icon: 'cube-outline',
  },
  {
    role: 'operador',
    label: 'Operador',
    subtitle: 'Gary Barreiro · Escáner IA',
    email: 'garyba@gmail.com',
    route: '/operador/inicio',
    icon: 'scan-outline',
  },
  {
    role: 'gerente',
    label: 'Gerente',
    subtitle: 'Dashboard · Flota · Reportes',
    email: 'gerente@naviport.ec',
    route: '/gerente',
    icon: 'stats-chart-outline',
  },
  {
    role: 'admin',
    label: 'Admin',
    subtitle: 'Buques · Puertos · Usuarios',
    email: 'admin@naviport.ec',
    route: '/admin',
    icon: 'shield-checkmark-outline',
  },
];

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [FormsModule, IonContent, IonCard, IonCardContent, IonInput, IonButton, IonIcon],
})
export class LoginPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly roleOptions = ROLE_OPTIONS;
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly selectedRole = signal<UserRole>('cliente');
  readonly activeRoleConfig = computed(
    () => this.roleOptions.find((item) => item.role === this.selectedRole()) ?? this.roleOptions[0],
  );

  email = this.activeRoleConfig().email;
  password = '••••••••••';

  selectRole(option: RoleOption): void {
    this.selectedRole.set(option.role);
    this.email = option.email;
  }

  async login(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);

    try {
      const password = this.password.replaceAll('•', '');
      const session = await this.api.post<{
        accessToken: string;
        usuario: { rol: UserRole; nombre: string; correo: string };
      }>('/auth/login', { correo: this.email, password: password || 'demo1234' });
      this.api.setSession(session.accessToken, session.usuario);
      const roleRoute: Record<UserRole, string> = {
        cliente: '/cliente/inicio',
        operador: '/operador/inicio',
        gerente: '/gerente/dashboard',
        admin: '/admin/buques',
      };
      await this.router.navigateByUrl(roleRoute[session.usuario.rol]);
    } catch {
      await this.router.navigateByUrl(this.activeRoleConfig().route);
    } finally {
      this.loading.set(false);
    }
  }

  goDirect(route: string): void {
    void this.router.navigateByUrl(route);
  }

  backToIntro(): void {
    void this.router.navigateByUrl('/introduccion');
  }
}
