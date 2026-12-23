import { Component, inject, signal } from '@angular/core';
import { PermisoPromptService } from '../../../core/permisos/permiso-prompt.service';
import { aplicarTema, guardarTema, temaInicial } from '../../../core/tema';
import { motivoDeBloqueo, PermisosService } from '../../../core/permisos/permisos';
import { cerrarSesionMovil } from '../../../core/cierre-sesion';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBadge,
  IonIcon,
  IonInput,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonToast,
  IonToggle,
  NavController,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { fechaCorta } from '../../../shared/fecha-corta.pipe';
import {
  PRIORIDADES_CONSULTA, TIPOS_CONSULTA, errorRuc, erroresConsulta,
  type ErroresConsulta, type PrioridadConsulta, type TipoConsulta,
} from '../../../shared/formularios-cliente';
import { DeviceUiNativeService } from '../../../core/native/device-ui-native.service';
import { ChangePasswordModalComponent } from '../../../shared/components/change-password-modal/change-password-modal.component';
import { EstiloNavegacionComponent } from '../../../shared/components/estilo-navegacion/estilo-navegacion.component';
import { DocumentoSheetComponent } from '../../../shared/components/documento-sheet/documento-sheet.component';
import { documentosParaPerfil, type DocumentoLegible } from '../../../core/contenido/indice';

interface ClientSupportTicket {
  _id?: string;
  codigo?: string;
  tipo?: string;
  asunto: string;
  prioridad?: 'baja' | 'media' | 'alta' | string;
  estado: 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado' | string;
  respuesta?: string;
  createdAt?: string;
}

interface ClientProfile {
  nombre?: string;
  correo?: string;
  detallesPerfil?: {
    empresa?: string;
    ruc?: string;
    direccionLegal?: string;
  };
  preferencias?: {
    notificacionesPush?: boolean;
    modoOscuro?: boolean;
  };
}

@Component({
  selector: 'app-perfil-cliente',
  templateUrl: './perfil-cliente.page.html',
  styleUrls: ['./perfil-cliente.page.scss'],
  imports: [
    FormsModule,
    IonBadge,
    IonIcon,
    IonToggle,
    IonModal,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonToast,
    ChangePasswordModalComponent,
    EstiloNavegacionComponent, DocumentoSheetComponent,
  ],
})
export class PerfilClientePage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(NaviportApiService);
  private readonly nav = inject(NavController);
  private readonly deviceUi = inject(DeviceUiNativeService);
  private readonly permisos = inject(PermisoPromptService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly sistema = inject(PermisosService);
  /** Motivo por el que el interruptor de avisos está bloqueado (permiso denegado o sin soporte); `null` si se puede usar. */
  readonly avisosBloqueados = signal<string | null>(null);

  readonly pushEnabled = signal(true);
  readonly supportModalOpen = signal(false);
  readonly supportTicketsOpen = signal(false);
  readonly loadingSupportTickets = signal(false);
  readonly supportTickets = signal<ClientSupportTicket[]>([]);
  readonly supportTicketsError = signal('');
  readonly toastMessage = signal<string | null>(null);
  readonly darkMode = signal(temaInicial());
  readonly companyModalOpen = signal(false);
  /** Manual y políticas del bloque «Ayuda y legal». */
  readonly documentos = documentosParaPerfil('cliente');
  readonly documentoAbierto = signal<DocumentoLegible | null>(null);
  readonly passwordModalOpen = signal(false);
  readonly sendingSupport = signal(false);
  readonly supportTypes = TIPOS_CONSULTA;
  readonly supportPriorities = PRIORIDADES_CONSULTA;
  readonly supportType = signal<TipoConsulta>('consulta_general');
  readonly supportPriority = signal<PrioridadConsulta>('media');
  /** Errores de asunto y mensaje; aparecen tras el primer intento de envío. */
  readonly supportErrors = signal<ErroresConsulta>({});
  private supportAttempted = false;
  supportContainer = '';

  readonly savingCompany = signal(false);
  readonly companyErrors = signal<{ name?: string; ruc?: string }>({});
  /** Datos de empresa en edición: se copian al abrir la hoja y solo se aplican al guardar. */
  draftName = '';
  draftTaxId = '';
  draftAddress = '';

  private readonly storedUser = this.api.getMobileUser();
  companyName = this.storedUser?.nombre?.trim() || 'Cliente NaviPort';
  companyTaxId = '';
  companyAddress = '';
  profileEmail = this.storedUser?.correo?.trim() || '';

  get companyInitial(): string {
    return this.companyName.trim().charAt(0).toUpperCase() || 'C';
  }
  constructor() {
    this.applyDarkMode(this.darkMode());
    if (this.route.snapshot.queryParamMap.get('soporte') === '1') {
      this.supportModalOpen.set(true);
    }
    void this.sistema.estado('notificaciones').then((estado) => {
      const motivo = motivoDeBloqueo('notificaciones', estado, this.sistema.nativo);
      this.avisosBloqueados.set(motivo);
      if (motivo) this.pushEnabled.set(false);
    });
    void this.loadProfile();
  }

  async loadProfile(): Promise<void> {
    try {
      const profile = await this.api.get<ClientProfile>('/auth/perfil');
      this.companyName = profile.detallesPerfil?.empresa || profile.nombre || this.companyName;
      this.companyTaxId = profile.detallesPerfil?.ruc ?? '';
      this.companyAddress = profile.detallesPerfil?.direccionLegal ?? '';
      this.profileEmail = profile.correo || this.profileEmail;
      if (typeof profile.preferencias?.notificacionesPush === 'boolean') {
        this.pushEnabled.set(profile.preferencias.notificacionesPush && !this.avisosBloqueados());
      }
      // El tema no se toma del perfil: lo decide el dispositivo (ver core/tema.ts).
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? `No se pudo cargar el perfil: ${error.message}` : 'No se pudo cargar el perfil.',
      );
    }
  }

  supportSubject = '';
  supportMessage = '';

  async togglePush(event: CustomEvent<{ checked: boolean }>): Promise<void> {
    const previous = this.pushEnabled();
    const toggle = event.target as HTMLIonToggleElement;
    // Activar los avisos requiere el permiso del sistema; sin él el interruptor vuelve a apagado y no se guarda nada.
    if (event.detail.checked && !(await this.permisos.asegurar('notificaciones'))) {
      toggle.checked = false;
      this.pushEnabled.set(false);
      this.toastMessage.set('Los avisos siguen desactivados: falta el permiso de notificaciones.');
      return;
    }
    this.pushEnabled.set(event.detail.checked);
    try {
      await this.api.patch('/auth/preferencias', { notificacionesPush: event.detail.checked });
      this.toastMessage.set('Preferencia guardada en tu cuenta.');
    } catch (error) {
      this.pushEnabled.set(previous);
      toggle.checked = previous;
      this.toastMessage.set(
        error instanceof Error ? `No se pudo guardar la preferencia: ${error.message}` : 'No se pudo guardar la preferencia.',
      );
    }
  }

  toggleDarkMode(event: CustomEvent<{ checked: boolean }>): void {
    this.darkMode.set(event.detail.checked);
    guardarTema(event.detail.checked);
    this.applyDarkMode(event.detail.checked);
    void this.saveDarkModePreference(event.detail.checked);
  }

  private async saveDarkModePreference(enabled: boolean): Promise<void> {
    try {
      await this.api.patch('/auth/preferencias', { modoOscuro: enabled });
      this.toastMessage.set('Tema guardado en tu cuenta.');
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error
          ? `Tema guardado en este dispositivo; no se sincronizó: ${error.message}`
          : 'Tema guardado en este dispositivo; no se sincronizó con el servidor.',
      );
    }
  }

  private applyDarkMode(enabled: boolean): void {
    aplicarTema(enabled);
    void this.deviceUi.syncStatusBar(enabled);
  }

  openSupportModal(): void {
    this.supportErrors.set({});
    this.supportAttempted = false;
    this.supportModalOpen.set(true);
  }

  async openSupportTickets(): Promise<void> {
    this.supportTicketsOpen.set(true);
    await this.loadSupportTickets();
  }

  async loadSupportTickets(): Promise<void> {
    this.loadingSupportTickets.set(true);
    this.supportTicketsError.set('');
    try {
      const tickets = await this.api.get<ClientSupportTicket[]>('/soporte/mis-tickets');
      this.supportTickets.set(tickets);
    } catch (error) {
      this.supportTicketsError.set(
        error instanceof Error ? error.message : 'No pudimos cargar tus consultas. Revisa la conexión y vuelve a intentarlo.',
      );
    } finally {
      this.loadingSupportTickets.set(false);
    }
  }

  ticketStateLabel(state: string): string {
    const labels: Record<string, string> = {
      abierto: 'Abierto',
      en_proceso: 'En proceso',
      resuelto: 'Resuelto',
      cerrado: 'Cerrado',
    };
    return labels[state] ?? state;
  }

  ticketPriorityLabel(priority?: string): string {
    const labels: Record<string, string> = {
      alta: 'Prioridad alta',
      media: 'Prioridad media',
      baja: 'Prioridad baja',
    };
    return priority ? (labels[priority] ?? `Prioridad ${priority}`) : 'Prioridad media';
  }

  ticketDate(date?: string): string {
    if (!date) return 'Fecha no disponible';
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime())
      ? 'Fecha no disponible'
      : fechaCorta(parsed);
  }

  revalidateSupport(): void {
    if (this.supportAttempted) this.supportErrors.set(erroresConsulta({ asunto: this.supportSubject, mensaje: this.supportMessage }));
  }

  async sendSupportTicket(): Promise<void> {
    if (this.sendingSupport()) return;
    this.supportAttempted = true;
    const errors = erroresConsulta({ asunto: this.supportSubject, mensaje: this.supportMessage });
    this.supportErrors.set(errors);
    if (Object.keys(errors).length) return;
    this.sendingSupport.set(true);
    try {
      const container = this.supportContainer.trim();
      const created = await this.api.post<ClientSupportTicket>('/soporte', {
        tipo: this.supportType(),
        prioridad: this.supportPriority(),
        asunto: this.supportSubject.trim(),
        mensaje: this.supportMessage.trim(),
        ...(container ? { codigoContenedor: container } : {}),
      });
      this.toastMessage.set(
        `Recibimos tu consulta${created?.codigo ? ` ${created.codigo}` : ''}. La respuesta aparecerá en «Mis consultas».`,
      );
      this.supportModalOpen.set(false);
      this.supportSubject = '';
      this.supportMessage = '';
      this.supportContainer = '';
      this.supportType.set('consulta_general');
      this.supportPriority.set('media');
      void this.loadSupportTickets();
    } catch {
      this.toastMessage.set('No pudimos enviar tu consulta. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.sendingSupport.set(false);
    }
  }

  showInfoToast(message: string): void {
    this.toastMessage.set(message);
  }

  openQuotes(): void {
    void this.router.navigateByUrl('/cliente/cotizaciones');
  }

  async logout(): Promise<void> {
    const confirmado = await this.confirmacion.confirmar({
      titulo: '¿Cerrar sesión?',
      detalle: 'Tus envíos seguirán disponibles al volver a entrar.',
      seguro: 'Mantener sesión',
      accion: 'Cerrar sesión',
    });
    if (confirmado) await cerrarSesionMovil(this.api, this.nav);
  }

  openCompany(): void {
    this.draftName = this.companyName;
    this.draftTaxId = this.companyTaxId;
    this.draftAddress = this.companyAddress;
    this.companyErrors.set({});
    this.companyModalOpen.set(true);
  }

  /** `X` de la hoja: pasa por la misma confirmación que el gesto de cerrar. */
  async closeCompany(): Promise<void> {
    if (await this.canDismissCompany()) this.companyModalOpen.set(false);
  }

  private companyDirty(): boolean {
    return this.draftName.trim() !== this.companyName.trim()
      || this.draftTaxId.trim() !== this.companyTaxId.trim()
      || this.draftAddress.trim() !== this.companyAddress.trim();
  }

  /** Cerrar con cambios sin guardar pide confirmación; mientras se guarda no se cierra. */
  readonly canDismissCompany = async (): Promise<boolean> =>
    !this.companyModalOpen() || (!this.savingCompany() && (!this.companyDirty() || this.confirmacion.confirmar({
      titulo: '¿Descartar los cambios?',
      detalle: 'Los datos de la empresa quedarán como estaban.',
      seguro: 'Seguir editando',
      accion: 'Descartar',
    })));

  validateCompany(): boolean {
    const errors: { name?: string; ruc?: string } = {};
    if (this.draftName.trim().length < 2) errors.name = 'Escribe el nombre de la empresa.';
    const ruc = errorRuc(this.draftTaxId);
    if (ruc) errors.ruc = ruc;
    this.companyErrors.set(errors);
    return !Object.keys(errors).length;
  }

  async saveCompany(): Promise<void> {
    if (this.savingCompany() || !this.validateCompany()) return;
    const name = this.draftName.trim();
    const taxId = this.draftTaxId.trim();
    const address = this.draftAddress.trim();
    this.savingCompany.set(true);
    try {
      await this.api.patch('/auth/perfil', {
        nombre: name,
        detallesPerfil: { empresa: name, ruc: taxId, direccionLegal: address },
      });
      this.companyName = name;
      this.companyTaxId = taxId;
      this.companyAddress = address;
      this.companyModalOpen.set(false);
      this.toastMessage.set('Datos de la empresa guardados.');
    } catch {
      this.toastMessage.set('No pudimos guardar los datos. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.savingCompany.set(false);
    }
  }
}
