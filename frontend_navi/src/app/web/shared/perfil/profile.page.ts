import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';

interface ProfileDetails {
  empresa?: string;
  ruc?: string;
  direccionLegal?: string;
  telefono?: string;
}

interface Profile {
  nombre: string;
  correo: string;
  rol: string;
  detallesPerfil?: ProfileDetails;
}

const roleLabels: Readonly<Record<string, string>> = {
  cliente: 'Cliente', admin: 'Administrador', gerente: 'Gerente', operador: 'Operador',
};

@Component({
  selector: 'app-profile-page',
  imports: [WebSkeletonComponent],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
})
export class ProfilePage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly lifetime = new AbortController();
  private readonly reloadTrigger = signal(0);
  readonly profile = signal<Profile | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly passwordSaving = signal(false);
  readonly passwordError = signal('');
  readonly passwordNotice = signal('');
  readonly role = computed(() => roleLabels[this.profile()?.rol ?? ''] ?? 'Cuenta NaviPort');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      this.reloadTrigger();
      const session = this.sessions.session();
      if (!session) {
        this.loading.set(false);
        return;
      }
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.load(session.accessToken, controller.signal);
    });
  }

  async save(form: HTMLFormElement): Promise<void> {
    const session = this.sessions.session();
    if (!session || this.saving() || !form.reportValidity()) return;
    const values = new FormData(form);
    const nombre = String(values.get('nombre') ?? '').trim();
    const detallesPerfil = Object.fromEntries(['empresa', 'ruc', 'direccionLegal', 'telefono']
      .map(key => [key, String(values.get(key) ?? '').trim()])
      .filter(([, value]) => value));
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest('auth/perfil', {
        token: session.accessToken, method: 'PATCH', body: { nombre, detallesPerfil }, signal: this.lifetime.signal,
      });
      if (this.lifetime.signal.aborted) return;
      if (response.status === 401) {
        this.handleUnauthorized(session.accessToken);
        return;
      }
      if (!response.ok) throw new Error('No pudimos guardar el perfil. Revisa los datos.');
      const data = await readWebData(response);
      if (this.lifetime.signal.aborted) return;
      if (!isProfile(data)) throw new Error('El servidor devolvió un perfil no válido.');
      this.profile.set(data);
      this.sessions.updateAccount({ nombre: data.nombre });
      this.notice.set('Perfil actualizado.');
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof Error ? error.message : 'No pudimos guardar el perfil.');
    } finally {
      if (!this.lifetime.signal.aborted) this.saving.set(false);
    }
  }

  async changePassword(form: HTMLFormElement): Promise<void> {
    const session = this.sessions.session();
    if (!session || this.passwordSaving() || !form.reportValidity()) return;
    const values = new FormData(form);
    const passwordActual = String(values.get('passwordActual') ?? '');
    const passwordNueva = String(values.get('passwordNueva') ?? '');
    const confirmarPassword = String(values.get('confirmarPassword') ?? '');

    this.passwordError.set('');
    this.passwordNotice.set('');

    if (passwordActual.length < 6 || passwordNueva.length < 6) {
      this.passwordError.set('Las contraseñas deben tener al menos 6 caracteres.');
      return;
    }
    if (passwordNueva !== confirmarPassword) {
      this.passwordError.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    this.passwordSaving.set(true);
    try {
      const response = await webRequest('auth/cambiar-password', {
        token: session.accessToken,
        method: 'PATCH',
        body: { passwordActual, passwordNueva },
        signal: this.lifetime.signal,
      });
      if (this.lifetime.signal.aborted) return;
      if (response.status === 401) {
        this.handleUnauthorized(session.accessToken);
        return;
      }
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        if (this.lifetime.signal.aborted) return;
        const msg = isRecord(payload) && typeof payload['message'] === 'string'
          ? payload['message']
          : 'No pudimos actualizar tu contraseña. Verifica la contraseña actual.';
        throw new Error(msg);
      }
      form.reset();
      this.passwordNotice.set('Contraseña actualizada correctamente.');
    } catch (error) {
      if (!this.lifetime.signal.aborted) {
        this.passwordError.set(error instanceof Error ? error.message : 'No pudimos actualizar tu contraseña.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.passwordSaving.set(false);
    }
  }

  retry(): void {
    this.reloadTrigger.update(value => value + 1);
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await webRequest('auth/perfil', { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (signal.aborted) return;
      if (!isProfile(data)) throw new Error();
      this.profile.set(data);
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar tu perfil.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private handleUnauthorized(token: string): void {
    if (this.sessions.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: this.router.url },
        replaceUrl: true,
      });
    }
  }
}

function isProfile(value: unknown): value is Profile {
  return isRecord(value) && typeof value['nombre'] === 'string'
    && typeof value['correo'] === 'string' && typeof value['rol'] === 'string';
}
