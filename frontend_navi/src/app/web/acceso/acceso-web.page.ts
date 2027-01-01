import { Component, ElementRef, OnDestroy, afterRenderEffect, inject, input, output, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import {
  alertCircleOutline, checkmarkCircleOutline, closeOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personOutline,
} from 'ionicons/icons';
import { VERSION_POLITICAS } from '../../core/contenido/politicas';
import { webRequest } from '../shared/api/web-api';
import { mobileHomeFor, prefersMobileUi } from '../../core/plataforma';
import { NaviportApiService } from '../../core/naviport-api.service';
import {
  AccesoRapidoComponent,
  accesoDemoDisponible,
  contrasenaDemo,
  type QuickAccount,
} from '../../shared/components/acceso-rapido/acceso-rapido.component';
import { SignOutDialogComponent } from '../shared/ui/sign-out-dialog.component';
import { WebSessionService } from './web-session.service';

export type AccessMode = 'login' | 'registro';

/** Regla de la contraseña. Al crear una cuenta además se pide un número; al iniciar sesión no, para no bloquear cuentas existentes. */
export function passwordValid(password: string, mode: AccessMode): boolean {
  return password.length >= 6 && (mode === 'login' || /\d/.test(password));
}

@Component({
  selector: 'app-acceso-web',
  templateUrl: './acceso-web.page.html',
  styleUrl: './acceso-web.page.scss',
  imports: [AccesoRapidoComponent, SignOutDialogComponent, IonIcon, ReactiveFormsModule, RouterLink],
})
export class AccesoWebPage implements OnDestroy {
  private readonly router = inject(Router);
  private readonly forms = inject(NonNullableFormBuilder);
  private readonly webSession = inject(WebSessionService);
  private readonly mobileSession = inject(NaviportApiService);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly formArea = viewChild<ElementRef<HTMLElement>>('formArea');
  private request?: AbortController;

  readonly mode = input<AccessMode | null>(null);
  readonly changeMode = output<AccessMode>();
  readonly closed = output<void>();
  readonly session = this.webSession.session;
  readonly managerDashboard = '/gerente/inicio';
  readonly passwordValid = passwordValid;
  /** Solo desarrollo: en producción no hay acceso de prueba. */
  readonly accesoDemo = accesoDemoDisponible;
  readonly form = this.forms.group({
    nombre: ['', [Validators.minLength(2), Validators.maxLength(120)]],
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: [''],
  });
  readonly showPassword = signal(false);
  /** Aceptación de los documentos: obligatoria para crear la cuenta y vacía cada vez que se abre. */
  readonly acepto = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly notice = signal('');
  readonly icons = { alertCircleOutline, checkmarkCircleOutline, closeOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personOutline };

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;

      if (!this.mode()) {
        if (dialog.open) this.dismissForNavigation();
        return;
      }

      if (!dialog.open) dialog.showModal();
      this.formArea()?.nativeElement.scrollTo({ top: 0 });
      dialog.querySelector<HTMLInputElement>('input[autofocus]')?.focus({ preventScroll: true });
    });
  }

  selectMode(mode: AccessMode): void {
    this.message.set('');
    this.notice.set('');
    this.form.controls.password.reset();
    this.showPassword.set(false);
    this.acepto.set(false);
    this.form.markAsUntouched();
    this.changeMode.emit(mode);
  }

  ngOnDestroy(): void {
    this.request?.abort();
  }

  close(): void {
    this.dismissForNavigation();
    this.closed.emit();
  }

  dismissForNavigation(): void {
    this.dialog()?.nativeElement.close();
    this.request?.abort();
    this.form.reset();
    this.acepto.set(false);
    this.message.set('');
    this.notice.set('');
    this.showPassword.set(false);
  }

  async submit(): Promise<void> {
    const mode = this.mode();
    if (this.busy() || !mode) return;
    this.message.set('');
    this.notice.set('');

    const { correo: emailField } = this.form.controls;
    emailField.setValue(emailField.value.trim());
    const { nombre, correo, password } = this.form.getRawValue();
    const missingName = mode === 'registro' && nombre.trim().length < 2;
    if (missingName || emailField.invalid || !passwordValid(password, mode)) {
      this.form.markAllAsTouched();
      const first = missingName ? 'name' : emailField.invalid ? 'email' : 'password';
      this.formArea()?.nativeElement.querySelector<HTMLInputElement>('#access-' + first)?.focus();
      return;
    }
    if (mode === 'registro' && new TextEncoder().encode(password).length > 72) {
      this.message.set('La contraseña es demasiado larga. Elige una más corta.');
      return;
    }
    if (mode === 'registro' && !this.acepto()) {
      this.message.set('Para crear tu cuenta, acepta la privacidad y los términos.');
      this.formArea()?.nativeElement.querySelector<HTMLInputElement>('#access-acepto')?.focus();
      return;
    }
    const body: Record<string, string> = mode === 'registro'
      ? { nombre: nombre.trim(), correo, password, politicasAceptadas: VERSION_POLITICAS }
      : { correo, password };
    await this.send(mode, body);
  }

  /** Acceso de prueba: entra directamente con la cuenta del rol, también desde «Crear cuenta». */
  async useDemoAccount(account: QuickAccount): Promise<void> {
    const password = contrasenaDemo();
    if (this.busy() || !this.mode() || !password) return;
    this.message.set('');
    this.notice.set('');
    this.form.markAsUntouched();
    await this.send('login', { correo: account.email, password });
  }

  async signOut(): Promise<void> {
    this.message.set('');
    try {
      await this.webSession.signOut();
      this.notice.set('Cerraste tu sesión.');
    } catch {
      this.message.set('Tu sesión local se cerró. La API no respondió.');
    }
  }

  private async send(action: AccessMode, body: Record<string, string>): Promise<void> {
    const request = new AbortController();
    this.request = request;
    this.busy.set(true);

    try {
      const response = await webRequest(`auth/${action}`, { method: 'POST', body, signal: request.signal });
      request.signal.throwIfAborted();

      if (!response.ok) {
        this.message.set(this.errorMessage(action, response.status));
        return;
      }

      this.form.controls.password.reset();
      this.showPassword.set(false);
      if (action === 'registro') {
        this.notice.set('Cuenta creada. Ingresa con tu correo y contraseña.');
        this.changeMode.emit('login');
        return;
      }

      const { data } = await response.json() as { data: Parameters<WebSessionService['start']>[0] };
      if (!data?.accessToken || !data?.usuario?.rol) throw new Error('Invalid login response');
      if (request.signal.aborted) return;
      this.webSession.start(data);
      const role = data.usuario.rol;
      const destination = this.router.parseUrl(this.router.url).queryParamMap.get('destino') ?? '';
      const clientPage = /^\/portal-cliente(?:[/?#]|$)/.test(destination) ? destination : '/portal-cliente';
      const managerPage = /^\/gerente(?:\/(?:inicio|tableros|dashboard|resumen-operativo|flota(?:\/mantenimientos)?|cargas|mantenimientos|incidentes|alertas|reportes|soporte|perfil))?(?:[?#]|$)/.test(destination)
        ? destination : this.managerDashboard;
      const adminPage = /^\/admin(?:\/(?:inicio|tableros(?:\/[0-9a-f-]{36}(?:\/editar)?)?|overview|dashboard|resumen|paneles|constructor-paneles|buques|puertos|viajes|cargas|mantenimientos|incidentes|usuarios|cotizaciones|auditoria|reportes|soporte|perfil))?(?:[?#]|$)/.test(destination)
        ? destination : '/admin';
      // El Operador no tiene panel web: en un teléfono entra a su app. El Cliente sigue en el portal, que se adapta.
      const mobileHome = role === 'operador' && prefersMobileUi() ? mobileHomeFor(role) : null;
      if (mobileHome) this.mobileSession.setSession(data.accessToken, data.usuario);
      const next = mobileHome
        ?? (role === 'cliente' ? clientPage : role === 'gerente' ? managerPage : role === 'admin' ? adminPage : null);
      if (next) {
        const navigated = await this.router.navigateByUrl(next, { replaceUrl: true }).catch(() => false);
        if (navigated) {
          this.dismissForNavigation();
        } else {
          this.message.set('Tu sesión está activa. Abre tu panel desde Mi cuenta.');
        }
      }
    } catch {
      if (!request.signal.aborted) {
        this.message.set('No pudimos conectar con NaviPort. Inténtalo de nuevo.');
      }
    } finally {
      this.request = undefined;
      this.busy.set(false);
    }
  }

  private errorMessage(action: AccessMode, status: number): string {
    if (status === 429) return 'Hubo demasiados intentos. Espera un momento y vuelve a probar.';
    if (status === 409) return 'Ese correo ya tiene una cuenta. Ingresa con su contraseña.';
    if (action === 'login' && (status === 401 || status === 403)) return 'Revisa tu correo y contraseña.';
    if (action === 'registro' && status === 400) return 'Revisa los datos del formulario.';
    return 'El servicio de acceso no está disponible. Inténtalo de nuevo.';
  }
}
