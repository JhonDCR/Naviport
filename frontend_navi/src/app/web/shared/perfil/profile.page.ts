import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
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
  private readonly lifetime = new AbortController();
  readonly profile = signal<Profile | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly role = computed(() => roleLabels[this.profile()?.rol ?? ''] ?? 'Cuenta NaviPort');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(() => {
      const session = this.sessions.session();
      if (!session) return;
      void this.load(session.accessToken);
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
      if (!response.ok) throw new Error('No pudimos guardar el perfil. Revisa los datos.');
      const data = await readWebData(response);
      if (!isProfile(data)) throw new Error('El servidor devolvió un perfil no válido.');
      this.profile.set(data);
      this.sessions.updateAccount({ nombre: data.nombre });
      this.notice.set('Perfil actualizado.');
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof Error ? error.message : 'No pudimos guardar el perfil.');
    } finally {
      this.saving.set(false);
    }
  }

  retry(): void {
    const token = this.sessions.session()?.accessToken;
    if (token) void this.load(token);
  }

  private async load(token: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await webRequest('auth/perfil', { token, signal: this.lifetime.signal });
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!isProfile(data)) throw new Error();
      this.profile.set(data);
    } catch {
      if (!this.lifetime.signal.aborted) this.error.set('No pudimos cargar tu perfil.');
    } finally {
      this.loading.set(false);
    }
  }
}

function isProfile(value: unknown): value is Profile {
  return isRecord(value) && typeof value['nombre'] === 'string'
    && typeof value['correo'] === 'string' && typeof value['rol'] === 'string';
}
