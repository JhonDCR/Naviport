import { Capacitor } from '@capacitor/core';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonCheckbox,
  IonContent,
  IonIcon,
  IonInput,
  IonInputPasswordToggle,
  IonSpinner,
  ViewWillEnter,
} from '@ionic/angular';
import {
  getRoleHomeRoute,
  NaviportApiError,
  NaviportApiService,
  NaviportTimeoutError,
} from '../core/naviport-api.service';
import { prefersMobileUi } from '../core/plataforma';
import { DeviceUiNativeService } from '../core/native/device-ui-native.service';
import { sembrarTemaDeCuenta } from '../core/tema';
import { POLITICAS, type Politica, VERSION_POLITICAS } from '../core/contenido/politicas';
import { DocumentoSheetComponent } from '../shared/components/documento-sheet/documento-sheet.component';
import { esRolMovil, type UserRole, verificada } from '../core/sesion-movil';
import {
  AccesoRapidoComponent,
  accesoDemoDisponible,
  contrasenaDemo,
  type QuickAccount,
} from '../shared/components/acceso-rapido/acceso-rapido.component';

type AccessMode = 'login' | 'register';

const WEB_ROLE_LABELS: Record<string, string> = { gerente: 'Gerencia', admin: 'Administración' };

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [
    FormsModule, IonCheckbox, IonContent, IonInput, IonInputPasswordToggle, IonIcon, IonSpinner,
    AccesoRapidoComponent, DocumentoSheetComponent,
  ],
})
export class LoginPage implements OnInit, ViewWillEnter {
  /** Solo desarrollo: en producción no hay acceso de prueba. */
  readonly accesoDemo = accesoDemoDisponible;
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly deviceUi = inject(DeviceUiNativeService);

  readonly politicas = POLITICAS;
  readonly documentoAbierto = signal<Politica | null>(null);
  /** Sin marcarla no se crea la cuenta; empieza siempre vacía. */
  readonly acepto = signal(false);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly mode = signal<AccessMode>('login');
  /** Rol web que inició sesión desde la vista móvil: se avisa en lugar de abrir el panel de escritorio. */
  readonly webRole = signal<string | null>(null);
  /** En la app nativa no hay panel web que abrir. */
  readonly native = Capacitor.isNativePlatform();

  name = '';
  email = '';
  password = '';

  ngOnInit(): void {
    this.redirectIfAuthenticated();
  }

  ionViewWillEnter(): void {
    this.redirectIfAuthenticated();
  }

  private redirectIfAuthenticated(): void {
    // Solo la sesión de la app, vigente y ya verificada en este equipo: con la del portal web, un token vencido
    // o uno que la API nunca aceptó se muestra el formulario (si no, el guard la rechazaría y habría un bucle).
    // El aviso de Gerencia y Administración solo sale al iniciar sesión aquí con esas cuentas; al volver al
    // acceso se muestra el formulario.
    this.webRole.set(null);
    const session = verificada(this.api.getMobileSession());
    const homeRoute = getRoleHomeRoute(session?.user.rol);
    if (session && homeRoute) void this.router.navigateByUrl(homeRoute, { replaceUrl: true });
  }

  private isWebRoleOnMobile(role: string | undefined): boolean {
    return prefersMobileUi() && !!role && !esRolMovil(role);
  }

  /**
   * Abre el panel web aunque la pantalla sea pequeña (decisión explícita del usuario): fuerza la vista web en
   * esta pestaña con `?vista=web`; `?vista=auto` la devuelve a la detección automática. No existe en la app.
   */
  openWebPanel(): void {
    const homeRoute = getRoleHomeRoute(this.api.getWebAccount()?.rol);
    if (homeRoute) void this.router.navigate([homeRoute], { queryParams: { vista: 'web' }, replaceUrl: true });
  }

  useAnotherAccount(): void {
    this.api.clearSession();
    this.webRole.set(null);
    this.password = '';
  }

  selectMode(mode: AccessMode): void {
    this.mode.set(mode);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.password = '';
    this.acepto.set(false);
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
        if (!this.acepto()) {
          this.errorMessage.set('Para crear tu cuenta, lee y acepta la Política de privacidad y los Términos de uso.');
          return;
        }
        await this.api.post('/auth/registro', { nombre, correo, password: this.password, politicasAceptadas: VERSION_POLITICAS });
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
      this.api.startSession(session);
      if (this.isWebRoleOnMobile(session.usuario.rol)) {
        this.webRole.set(WEB_ROLE_LABELS[session.usuario.rol] ?? 'tu rol');
        return;
      }
      // Si este dispositivo nunca eligió tema, adopta el de la cuenta antes de la primera pantalla.
      const oscuro = await sembrarTemaDeCuenta(() => this.api.get('/auth/perfil'));
      if (oscuro !== null) void this.deviceUi.syncStatusBar(oscuro);
      await this.router.navigateByUrl(
        getRoleHomeRoute(session.usuario.rol) ?? '/cliente/inicio',
        { replaceUrl: true },
      );
    } catch (error) {
      if (error instanceof NaviportApiError && error.status === 409) {
        this.errorMessage.set('Ese correo ya tiene una cuenta. Inicia sesión.');
      } else if (error instanceof NaviportApiError && error.status === 401) {
        this.api.clearSession();
        this.errorMessage.set('Correo o contraseña incorrectos. Verifica tu acceso.');
      } else if (error instanceof NaviportApiError && error.status === 400) {
        this.errorMessage.set('Revisa los datos del formulario.');
      } else if (error instanceof TypeError || error instanceof NaviportTimeoutError) {
        // Fallo de red o CORS: el texto del navegador («Failed to fetch») no le sirve a quien usa la app.
        this.errorMessage.set('No hay conexión con el servidor. Revisa tu red e inténtalo otra vez.');
      } else {
        this.errorMessage.set(
          error instanceof Error ? error.message : 'No se pudo completar el acceso. Inténtalo otra vez.',
        );
      }
    } finally {
      this.loading.set(false);
    }
  }

  /** Acceso de prueba: entra con la cuenta demo del rol móvil elegido (Cliente u Operador). */
  async useDemoAccount(account: QuickAccount): Promise<void> {
    const password = contrasenaDemo();
    if (this.loading() || !password) return;
    this.mode.set('login');
    this.email = account.email;
    this.password = password;
    await this.submit();
  }

  backToIntro(): void {
    void this.router.navigateByUrl('/introduccion');
  }
}
