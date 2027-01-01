import { Component, inject, signal } from '@angular/core';
import { PermisoPromptService } from '../../../core/permisos/permiso-prompt.service';
import { aplicarTema, guardarTema, temaInicial } from '../../../core/tema';
import { motivoDeBloqueo, PermisosService } from '../../../core/permisos/permisos';
import { cerrarSesionMovil } from '../../../core/cierre-sesion';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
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
import {
  PRIORIDADES_CONSULTA, TIPOS_CONSULTA, errorRuc, erroresConsulta,
  type ErroresConsulta, type PrioridadConsulta, type TipoConsulta,
} from '../../../shared/formularios-cliente';
import { DeviceUiNativeService } from '../../../core/native/device-ui-native.service';
import { ChangePasswordModalComponent } from '../../../shared/components/change-password-modal/change-password-modal.component';
import { EstiloNavegacionComponent } from '../../../shared/components/estilo-navegacion/estilo-navegacion.component';
import { DocumentoSheetComponent } from '../../../shared/components/documento-sheet/documento-sheet.component';
import { estadoParaCliente, isTicket } from '../../../shared/soporte/conversacion';
import { compartirTexto } from '../../compartir';
import { miles } from '../../llegada';
import { documentosParaPerfil, type DocumentoLegible } from '../../../core/contenido/indice';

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
      this.supportContainer = this.route.snapshot.queryParamMap.get('contenedor') ?? '';
      this.supportModalOpen.set(true);
    }
    void this.loadActividad();
    void this.sistema.estado('notificaciones').then((estado) => {
      const motivo = motivoDeBloqueo('notificaciones', estado, this.sistema.nativo);
      this.avisosBloqueados.set(motivo);
      if (motivo) this.pushEnabled.set(false);
    });
    void this.loadProfile();
  }

  /** Envíos, toneladas y respuestas nuevas. Son un complemento: si fallan, el perfil se ve igual. */
  readonly actividad = signal<{ enCurso: number; completados: number; toneladas: string } | null>(null);
  readonly respuestas = signal(0);

  private async loadActividad(): Promise<void> {
    await Promise.allSettled([
      this.api.get<{ enCurso?: number; completados?: number; toneladasTotales?: number }>('/cargas/resumen-cliente').then((r) =>
        this.actividad.set({ enCurso: r.enCurso ?? 0, completados: r.completados ?? 0, toneladas: miles(Math.round(r.toneladasTotales ?? 0)) })),
      this.api.get<unknown[]>('/soporte/mis-tickets').then((tickets) =>
        this.respuestas.set(tickets.filter(isTicket).filter((t) => estadoParaCliente(t).label === 'Respondida').length)),
    ]);
  }

  async compartirEmpresa(): Promise<void> {
    if (!this.companyTaxId) {
      this.toastMessage.set('Completa primero los datos de tu empresa.');
      this.openCompany();
      return;
    }
    const texto = [this.companyName, `RUC ${this.companyTaxId}`, this.companyAddress, this.profileEmail].filter(Boolean).join('\n');
    const resultado = await compartirTexto(this.companyName, texto);
    if (resultado === 'copiado') this.toastMessage.set('Datos copiados. Pégalos donde los necesites.');
    if (resultado === 'fallo') this.toastMessage.set('No se pudo compartir en este teléfono.');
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

  openSupportTickets(): void {
    void this.router.navigateByUrl('/cliente/consultas');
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
      const created = await this.api.post<{ _id?: string; codigo?: string } | null>('/soporte', {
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
      if (created?._id) await this.router.navigateByUrl(`/cliente/consultas/${created._id}`);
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
