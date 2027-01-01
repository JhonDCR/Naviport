import { Component, DestroyRef, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { errorRuc } from '../../../shared/formularios-cliente';
import { IonIcon } from '@ionic/angular';
import {
  businessOutline, callOutline, eyeOffOutline, eyeOutline, keyOutline, locationOutline, lockClosedOutline, mailOutline, personOutline, shieldCheckmarkOutline,
} from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { mensajeCambioPassword } from '../../../core/mensajes-sesion';
import { OpcionConfirmarComponent } from '../seguridad/opcion-confirmar.component';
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

type FieldKey = 'nombre' | 'telefono' | 'empresa' | 'ruc' | 'direccionLegal';
type Draft = Record<FieldKey, string>;

interface ProfileField {
  key: FieldKey;
  label: string;
  max: number;
  required?: boolean;
  type?: 'tel';
  inputmode?: 'numeric';
  autocomplete?: string;
  wide?: boolean;
}

const sections: readonly { title: string; icon: string; fields: readonly ProfileField[] }[] = [
  {
    title: 'Cuenta y contacto', icon: personOutline,
    fields: [
      { key: 'nombre', label: 'Nombre o razón social', max: 120, required: true, autocomplete: 'name', wide: true },
      { key: 'telefono', label: 'Teléfono', max: 40, type: 'tel', autocomplete: 'tel' },
    ],
  },
  {
    title: 'Empresa', icon: businessOutline,
    fields: [
      { key: 'empresa', label: 'Empresa', max: 140, autocomplete: 'organization' },
      { key: 'ruc', label: 'RUC', max: 13, inputmode: 'numeric' },
      { key: 'direccionLegal', label: 'Dirección', max: 180, autocomplete: 'street-address', wide: true },
    ],
  },
];
const fields = sections.flatMap(section => section.fields);
const strengthLabels = ['', 'Débil', 'Aceptable', 'Segura'];

function toDraft(profile: Profile | null): Draft {
  const details = profile?.detallesPerfil;
  return {
    nombre: profile?.nombre ?? '', telefono: details?.telefono ?? '', empresa: details?.empresa ?? '',
    ruc: details?.ruc ?? '', direccionLegal: details?.direccionLegal ?? '',
  };
}

@Component({
  selector: 'app-profile-page',
  imports: [IonIcon, OpcionConfirmarComponent, WebSkeletonComponent],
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
  readonly passwordVisible = signal(false);
  readonly passwordType = computed(() => this.passwordVisible() ? 'text' : 'password');
  readonly newPassword = signal('');

  readonly icons = { hide: eyeOffOutline, key: keyOutline, lock: lockClosedOutline, shield: shieldCheckmarkOutline, show: eyeOutline };
  readonly sections = sections;
  readonly fieldCount = fields.length;
  /** Valores en edición; vuelven a los guardados al cargar o guardar el perfil. */
  readonly draft = linkedSignal(() => toDraft(this.profile()));
  /** Campos ya visitados: su error se muestra al salir de ellos o al intentar guardar. */
  private readonly visited = signal<ReadonlySet<FieldKey>>(new Set());
  /** Mismas reglas que la app móvil (`shared/formularios-cliente`). */
  readonly fieldErrors = computed<Partial<Record<FieldKey, string>>>(() => {
    const ruc = this.visited().has('ruc') ? errorRuc(this.draft().ruc) : '';
    return ruc ? { ruc } : {};
  });
  readonly dirty = computed(() => {
    const saved = toDraft(this.profile());
    return fields.some(({ key }) => this.draft()[key].trim() !== saved[key].trim());
  });
  readonly completed = computed(() => fields.filter(({ key }) => this.draft()[key].trim()).length);
  readonly missing = computed(() => {
    const field = fields.find(({ key }) => !this.draft()[key].trim());
    return field ? `Falta: ${field.label.toLocaleLowerCase('es')}` : '';
  });
  readonly initials = computed(() => (this.profile()?.nombre ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
    .map(word => word[0].toLocaleUpperCase('es')).join(''));
  readonly contact = computed(() => {
    const profile = this.profile();
    return [
      { icon: mailOutline, text: profile?.correo },
      { icon: callOutline, text: profile?.detallesPerfil?.telefono },
      { icon: locationOutline, text: profile?.detallesPerfil?.direccionLegal },
    ].flatMap(({ icon, text }) => text ? [{ icon, text }] : []);
  });
  readonly strength = computed(() => {
    const value = this.newPassword();
    const varied = [/[a-záéíóúñ]/, /[A-ZÁÉÍÓÚÑ]/, /\d/, /[^\p{L}\d]/u].filter(kind => kind.test(value)).length;
    const level = !value ? 0 : value.length < 8 ? 1 : value.length >= 12 && varied >= 3 ? 3 : varied >= 2 ? 2 : 1;
    return { level, label: strengthLabels[level] };
  });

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

  change(key: FieldKey, value: string): void {
    this.draft.update(draft => ({ ...draft, [key]: value }));
    this.notice.set('');
    this.error.set('');
  }

  visit(key: FieldKey): void {
    if (!this.visited().has(key)) this.visited.update(set => new Set(set).add(key));
  }

  discard(): void {
    this.visited.set(new Set());
    this.draft.set(toDraft(this.profile()));
    this.error.set('');
  }

  async save(form: HTMLFormElement): Promise<void> {
    const session = this.sessions.session();
    if (!session || this.saving() || !form.reportValidity()) return;
    this.visit('ruc');
    if (this.fieldErrors().ruc) {
      (form.elements.namedItem('ruc') as HTMLElement | null)?.focus();
      return;
    }
    const { nombre: name, ...details } = this.draft();
    const nombre = name.trim();
    const detallesPerfil = Object.fromEntries(Object.entries(details)
      .map(([key, value]) => [key, value.trim()])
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
      const payload: unknown = await response.json().catch(() => null);
      const data = isRecord(payload) && isRecord(payload['data']) ? payload['data'] : null;
      form.reset();
      this.newPassword.set('');
      this.passwordVisible.set(false);
      this.passwordNotice.set(mensajeCambioPassword(data?.['otrasSesionesCerradas'] === true));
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
