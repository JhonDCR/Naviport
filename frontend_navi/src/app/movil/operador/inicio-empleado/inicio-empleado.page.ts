import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { PortadaComponent } from '../../../shared/components/portada/portada.component';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
} from '@ionic/angular';
import { fechaCorta } from '../../../shared/fecha-corta.pipe';
import { compartirTexto } from '../../compartir';
import { codigoVisible } from '../../demo.pipe';
import { MobileScanRecord } from '../../mobile.models';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { InspeccionesPendientesService } from '../inspecciones-pendientes.service';
import { Refrescable } from '../../refresco-de-pagina';
import { cuentaCorta, leerAlertas } from '../../cliente/alertas';
import { fechaBreve, miles } from '../../llegada';
import { mismaClave, resumenDeTurno } from '../revision/revision';
import { RevisionService } from '../revision/revision.service';
import { buqueDeViaje, horarioVisible, llegadaDeViaje, rutaDeViaje, type TurnoActivo, vistaTurno } from '../panel-operador';
import { FilaInspeccionComponent, HojaInspeccionComponent, type InspeccionVista, nombreResultado } from '../piezas/inspeccion.component';
import { erroresHito, erroresIncidente, type CampoHito, type CampoIncidente } from '../formularios-operador';

interface ApiVoyage {
  _id: string;
  codigo: string;
  estado: string;
  buqueId: string | { _id: string; nombre?: string };
  origenId?: string | { ciudad?: string; pais?: string };
  destinoId?: string | { ciudad?: string; pais?: string };
  fechas?: { salida?: string; llegadaEstimada?: string };
  velocidadNudos?: number;
  resumenCarga?: { contenedores?: number; toneladas?: number };
}

/** Casi siempre se trabaja en la misma terminal: la última escrita ya sale puesta. */
const CLAVE_UBICACION = 'naviport.operador-ubicacion';
function leerUbicacion(): string {
  try { return localStorage.getItem(CLAVE_UBICACION) ?? ''; } catch { return ''; }
}
function guardarUbicacion(ubicacion: string): void {
  try { localStorage.setItem(CLAVE_UBICACION, ubicacion); } catch { /* Sin almacenamiento se escribe cada vez. */ }
}


@Component({
  selector: 'app-inicio-empleado',
  templateUrl: './inicio-empleado.page.html',
  styleUrls: ['./inicio-empleado.page.scss'],
  imports: [AyudaComponent, PortadaComponent,
    FilaInspeccionComponent,
    HojaInspeccionComponent,
    FormsModule,
    IonIcon,
    IonModal,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonToast,
    IonToggle,
  ],
})
export class InicioEmpleadoPage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    void this.revision.cargar();
    return this.loadOperatorData();
  }

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(NaviportApiService);
  private readonly haptics = inject(HapticsNativeService);
  private readonly confirmacion = inject(ConfirmacionService);
  readonly pendientes = inject(InspeccionesPendientesService);
  readonly revision = inject(RevisionService);
  /** Inspecciones guardadas sin conexión que aún no llegan al servidor. */
  readonly pendingCount = computed(() => this.pendientes.mine().length);

  readonly shiftActive = signal(false);
  readonly operatorName = signal(this.api.getMobileUser()?.nombre?.trim() || 'Operador');
  readonly activeVoyage = signal<ApiVoyage | null>(null);
  readonly showAllScans = signal(false);
  readonly scans = signal<MobileScanRecord[]>([]);
  /** Inspección abierta en su hoja. */
  readonly selectedScan = signal<InspeccionVista | null>(null);
  readonly unreadCount = signal(0);
  readonly incidentModalOpen = signal(false);
  readonly timelineModalOpen = signal(false);
  readonly submittingTimeline = signal(false);
  /** Bloquean el doble toque mientras la petición está en curso. */
  readonly submittingIncident = signal(false);
  readonly shiftBusy = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly apiConnected = signal(false);
  readonly loading = signal(false);
  /** Ya hubo una carga completa: si la siguiente falla, los datos siguen a la vista. */
  readonly conDatos = signal(false);
  /** Horario del turno abierto. */
  readonly shiftStartedAt = signal('');
  /** Horario habitual, para mostrarlo antes de iniciar. */
  readonly profileSchedule = signal('');
  private readonly turnoActivo = signal<TurnoActivo | null>(null);
  private readonly ahora = signal(new Date());
  /** Tiempo que queda, contado con el reloj; `null` sin turno. */
  readonly turno = computed(() => {
    const activo = this.turnoActivo();
    return this.shiftActive() ? vistaTurno({ ...activo, horarioAsignado: this.shiftStartedAt() }, this.ahora()) : null;
  });
  /** Escaneos e incidentes del turno, solo si el servidor los envía. */
  readonly cuentas = computed(() => {
    const { escaneosRealizados: escaneos, incidentesReportados: incidentes } = this.turnoActivo() ?? {};
    return escaneos === undefined || incidentes === undefined ? null : { escaneos, incidentes };
  });
  /** Bajo el título: el horario y lo que queda, o qué falta para empezar. */
  readonly fraseTurno = computed(() => {
    const turno = this.turno();
    if (turno) {
      const horario = horarioVisible(this.shiftStartedAt());
      return horario ? `${horario}. ${turno.titular}` : turno.titular;
    }
    if (!this.conDatos()) return this.loading() ? 'Un momento…' : 'No pudimos cargar tu jornada';
    const habitual = horarioVisible(this.profileSchedule());
    return habitual ? `Tu horario es ${habitual}` : 'Inicia tu turno para escanear';
  });
  readonly buqueDeViaje = buqueDeViaje;
  readonly rutaDeViaje = rutaDeViaje;
  readonly llegadaDeViaje = llegadaDeViaje;
  readonly codigoVisible = codigoVisible;
  readonly codificar = encodeURIComponent;
  /** «Van 5 de 8 h». */
  readonly horasHechas = (horas: readonly number[]) => `Van ${Math.floor(horas.reduce((a, b) => a + b, 0))} de ${horas.length} h`;
  readonly cuentaCorta = cuentaCorta;
  readonly miles = miles;
  readonly voyages = signal<ApiVoyage[]>([]);
  readonly loadingVoyages = signal(false);
  readonly timelinePresets = [
    'Inspección en terminal',
    'En tránsito marítimo',
    'Arribo a puerto de destino',
    'En aduana de destino',
    'Listo para retiro',
  ] as const;

  constructor() {
    const reloj = setInterval(() => this.ahora.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(reloj));
    void this.loadOperatorData();
    void this.loadNotifications();
    void this.revision.cargar();
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const contenedor = params.get('contenedor') ?? '';
      if (params.get('hito') === '1') this.openTimelineModal(contenedor || undefined);
      else if (params.get('incidente') === '1') {
        this.incidentContainer = codigoVisible(contenedor);
        this.incidentDetail = params.get('detalle') ?? '';
        this.incidentType = 'averia';
        this.openIncidentModal();
      } else return;
      // La hoja ya está abierta: recargar la página no debe abrirla otra vez.
      void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    });
  }

  /** Solo para el número del botón; si falla, no se muestra. Las alertas se leen en su pantalla. */
  private async loadNotifications(): Promise<void> {
    try {
      this.unreadCount.set(leerAlertas(await this.api.get<unknown[]>('/cargas/notificaciones')).filter(({ unread }) => unread).length);
    } catch {
      this.unreadCount.set(0);
    }
  }

  async loadOperatorData(): Promise<void> {
    this.loading.set(true);
    try {
      const [history, shiftData, profile, voyages] = await Promise.all([
        this.api.get<{ registros?: unknown[] } | unknown[]>('/escaner/historial?soloMios=true&limit=10'),
        this.api.get<{
          turnoActivo?: TurnoActivo | null;
        }>('/auth/turnos/mi-historial'),
        this.api.get<{ nombre?: string; horarioTurno?: string }>('/auth/perfil'),
        this.api.get<ApiVoyage[]>('/viajes'),
      ]);
      this.apiConnected.set(true);
      this.operatorName.set(profile.nombre || this.api.getMobileUser()?.nombre?.trim() || 'Operador');
      this.profileSchedule.set(profile.horarioTurno?.trim() ?? '');
      const records = Array.isArray(history) ? history : history.registros ?? [];
      this.scans.set(records.map((value, index) => {
        const item = value as Record<string, unknown>;
        const rawStatus = String(item['estadoVerificacion'] ?? item['estadoSello'] ?? 'OK').toLowerCase();
        const status = rawStatus.includes('aver') ? 'Avería' : rawStatus.includes('sello') ? 'Sello' : 'OK';
        const code = String(item['codigoLeido'] ?? item['codigoContenedor'] ?? item['code'] ?? `SCAN-${index + 1}`);
        return {
          id: String(item['id'] ?? `api-scan-${index}`),
          code: code.startsWith('#') ? code : `#${code}`,
          vessel: String(item['buqueNombre'] ?? item['vessel'] ?? 'Buque asignado'),
          timeAgo: String(item['tiempoRelativo'] ?? item['timeAgo'] ?? 'Reciente'),
          info: String(item['observaciones'] ?? item['info'] ?? 'Inspección óptica registrada'),
          status,
          confidence: Number(item['confianza'] ?? item['confidence'] ?? 0),
          image: this.api.getMediaUrl(
            typeof item['rutaArchivo'] === 'string' ? item['rutaArchivo'] : null,
          ),
        };
      }));

      this.shiftActive.set(Boolean(shiftData.turnoActivo));
      this.shiftStartedAt.set(shiftData.turnoActivo?.horarioAsignado?.trim() ?? '');
      this.turnoActivo.set(shiftData.turnoActivo ?? null);
      this.ahora.set(new Date());
      const activeVoyages = voyages.filter((voyage) => voyage.estado !== 'finalizado');
      this.activeVoyage.set(
        activeVoyages.find((voyage) => ['en_ruta', 'retrasado'].includes(voyage.estado))
          ?? activeVoyages[0]
          ?? null,
      );
      this.conDatos.set(true);
    } catch (error) {
      this.apiConnected.set(false);
      // El fallo se dice en el propio panel, con «Reintentar»; aquí solo lo que pide otra acción.
      if (error instanceof NaviportApiError && error.status === 401) this.toastMessage.set('Tu sesión caducó. Inicia sesión de nuevo.');
    } finally {
      this.loading.set(false);
    }
  }

  readonly activeVoyageStatus = computed(() => {
    const status = this.activeVoyage()?.estado?.toLowerCase();
    if (!status) return 'Sin asignación';
    const labels: Record<string, string> = {
      en_ruta: 'En ruta',
      retrasado: 'Con retraso',
      programado: 'Programado',
      finalizado: 'Finalizado',
      cancelado: 'Cancelado',
    };
    return labels[status]
      ?? status.split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  });
  readonly visibleScans = computed(() =>
    this.showAllScans() ? this.scans() : this.scans().slice(0, 3),
  );

  incidentContainer = '';
  incidentVoyageId = '';
  incidentType: 'averia' | 'retraso' | 'clima' = 'averia';
  incidentSeverity: 'alta' | 'media' | 'baja' = 'media';
  incidentDetail = '';

  timelineState = 'Inspección en terminal';
  timelineLocation = leerUbicacion();
  timelineDescription = '';
  timelineCompleted = true;

  readonly tiposIncidente = [
    { valor: 'averia', nombre: 'Avería o precinto' },
    { valor: 'retraso', nombre: 'Retraso' },
    { valor: 'clima', nombre: 'Clima' },
  ] as const;
  readonly gravedades = [
    { valor: 'baja', nombre: 'Baja' },
    { valor: 'media', nombre: 'Media' },
    { valor: 'alta', nombre: 'Alta' },
  ] as const;
  /** Contenedor del hito, escrito o elegido entre los que coinciden. */
  readonly hitoContenedor = signal('');
  readonly sugeridos = computed(() => {
    const texto = mismaClave(this.hitoContenedor());
    const lista = this.revision.contenedores().filter((c) => mismaClave(c.original).includes(texto));
    return lista.some((c) => mismaClave(c.original) === texto || mismaClave(c.codigo) === texto) ? [] : lista.slice(0, 4);
  });

  /** Errores bajo cada campo: aparecen tras el primer intento de guardar y se actualizan mientras se corrige. */
  readonly incidentErrors = signal<Partial<Record<CampoIncidente, string>>>({});
  readonly timelineErrors = signal<Partial<Record<CampoHito, string>>>({});
  private incidentAttempted = false;
  private timelineAttempted = false;

  private incidentData() {
    return { viajeId: this.voyages().some((voyage) => voyage._id === this.incidentVoyageId) ? this.incidentVoyageId : '', detalle: this.incidentDetail };
  }

  private timelineData() {
    return { contenedor: this.hitoContenedor(), estado: this.timelineState, ubicacion: this.timelineLocation };
  }

  revalidateIncident(): void {
    if (this.incidentAttempted) this.incidentErrors.set(erroresIncidente(this.incidentData()));
  }

  revalidateTimeline(): void {
    if (this.timelineAttempted) this.timelineErrors.set(erroresHito(this.timelineData()));
  }

  async toggleShift(): Promise<void> {
    if (this.shiftBusy()) return;
    const next = !this.shiftActive();
    this.shiftBusy.set(true);
    try {
      if (!next && !(await this.confirmEndShift())) return;
      await this.updateShift(next);
    } finally {
      this.shiftBusy.set(false);
    }
  }

  private async updateShift(next: boolean): Promise<void> {
    const currentSchedule = this.shiftStartedAt().trim();
    try {
      const result = await this.api.patch<{ horarioTurno?: string; turnoRegistro?: TurnoActivo | null }>('/auth/turno', {
        turnoActivo: next,
        turno: 'Matutino',
        ...(currentSchedule ? { horarioTurno: currentSchedule } : {}),
      });
      this.shiftActive.set(next);
      this.shiftStartedAt.set(next ? (result.horarioTurno?.trim() ?? currentSchedule) : '');
      this.turnoActivo.set(next ? (result.turnoRegistro ?? { fechaInicio: new Date().toISOString() }) : null);
      this.ahora.set(new Date());
      void this.haptics.impactLight();
      this.toastMessage.set(
        next ? 'Turno operativo iniciado.' : 'Turno operativo finalizado.',
      );
    } catch (error) {
      void this.haptics.notifyError();
      this.toastMessage.set(
        error instanceof Error ? error.message : 'No se pudo actualizar el turno.',
      );
    }
  }

  /** Terminar el turno se confirma: es fácil tocarlo sin querer y cambia lo que ve Gerencia. */
  private async confirmEndShift(): Promise<boolean> {
    return this.confirmacion.confirmar({
      titulo: '¿Terminar el turno?',
      detalle: this.pendingCount()
        ? `Tienes ${this.pendingCount()} sin enviar: saldrán cuando vuelva la señal.`
        : this.revision.faltan().length ? `Quedan ${this.revision.faltan().length} contenedores por revisar.` : 'Gerencia dejará de verte en turno.',
      seguro: 'Seguir en turno',
      accion: 'Terminar turno',
    });
  }

  /** Para pasar el turno a quien sigue: lo hecho, lo que salió mal y lo que falta. */
  async compartirTurno(): Promise<void> {
    const resultado = await compartirTexto('Resumen del turno', resumenDeTurno({
      nombre: this.operatorName(),
      fecha: fechaBreve(fechaCorta(new Date())),
      revisados: this.cuentas()?.escaneos ?? this.scans().length,
      incidentes: this.cuentas()?.incidentes,
      problemas: this.scans().filter(({ status }) => status !== 'OK').map(({ code, status }) => ({ codigo: code, resultado: nombreResultado(status) })),
      faltan: this.revision.faltan().length,
    }));
    if (resultado === 'copiado') this.toastMessage.set('Resumen copiado. Pégalo en WhatsApp o donde quieras.');
    else if (resultado === 'fallo') this.toastMessage.set('No se pudo compartir en este teléfono.');
  }

  toggleViewAll(): void {
    this.showAllScans.update((prev) => !prev);
  }

  vista(scan: MobileScanRecord): InspeccionVista {
    return { id: scan.id, codigo: scan.code, resultado: scan.status, cuando: scan.timeAgo, detalle: scan.info, confianza: scan.confidence, imagen: scan.image ?? null };
  }

  onScanPhotoError(scanId: string): void {
    this.scans.update((items) =>
      items.map((item) => item.id === scanId ? { ...item, image: null } : item),
    );
    this.selectedScan.update((scan) => (scan?.id === scanId ? { ...scan, imagen: null } : scan));
  }

  openStatistics(): void {
    this.abrir('/operador/estadisticas');
  }

  abrir(ruta: string): void {
    void this.router.navigateByUrl(ruta);
  }

  /** Hay algo escrito en el reporte de incidente que se perdería al cerrarlo. */
  private incidentDirty(): boolean {
    return !!(this.incidentContainer.trim() || this.incidentDetail.trim());
  }

  private confirmDiscardIncident(): Promise<boolean> {
    return this.confirmacion.confirmar({
      titulo: '¿Descartar el reporte?',
      detalle: 'Se perderá lo que escribiste.',
      seguro: 'Seguir editando',
      accion: 'Descartar',
    });
  }

  /** `X` del reporte: pregunta solo si hay algo escrito. */
  async closeIncidentModal(): Promise<void> {
    if (!this.incidentDirty() || (await this.confirmDiscardIncident())) this.incidentModalOpen.set(false);
  }

  /** Gesto o fondo: Ionic consulta antes de cerrar. Un cierre ya decidido (`X`, envío) pasa directo. */
  readonly canDismissIncident = async (): Promise<boolean> =>
    !this.incidentModalOpen() || (!this.submittingIncident() && (!this.incidentDirty() || this.confirmDiscardIncident()));

  openIncidentModal(): void {
    this.incidentAttempted = false;
    this.incidentErrors.set({});
    this.incidentModalOpen.set(true);
    void this.loadIncidentVoyages();
  }

  async loadIncidentVoyages(): Promise<void> {
    this.loadingVoyages.set(true);
    try {
      const voyages = await this.api.get<ApiVoyage[]>('/viajes');
      this.voyages.set(voyages.filter((voyage) => voyage.estado !== 'finalizado'));
      this.elegirViajeDelContenedor();
      if (!this.incidentVoyageId && this.voyages().length) {
        this.incidentVoyageId = this.voyages()[0]._id;
      }
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? error.message : 'No se pudieron cargar los viajes.',
      );
    } finally {
      this.loadingVoyages.set(false);
    }
  }

  /** El código tal como lo guarda el servidor, aunque se haya escrito sin prefijo. */
  private codigoReal(escrito: string): string {
    return this.revision.buscar(escrito)?.original ?? escrito.trim();
  }

  /** El contenedor ya dice en qué viaje va. */
  elegirViajeDelContenedor(): void {
    const viajeId = this.revision.buscar(this.incidentContainer)?.viajeId;
    if (viajeId && this.voyages().some(({ _id }) => _id === viajeId)) this.incidentVoyageId = viajeId;
  }

  async submitIncident(): Promise<void> {
    if (this.submittingIncident()) return;
    const description = this.incidentDetail.trim();
    const selectedVoyage = this.voyages().find((voyage) => voyage._id === this.incidentVoyageId);
    this.incidentAttempted = true;
    const errors = erroresIncidente(this.incidentData());
    this.incidentErrors.set(errors);
    if (!selectedVoyage || Object.keys(errors).length) {
      void this.haptics.notifyWarning();
      return;
    }
    const shipId = typeof selectedVoyage.buqueId === 'string'
      ? selectedVoyage.buqueId
      : selectedVoyage.buqueId._id;
    this.submittingIncident.set(true);
    try {
      await this.api.post('/incidentes/reportar', {
        viajeId: selectedVoyage._id,
        buqueId: shipId,
        tipo: this.incidentType,
        descripcion: description,
        gravedad: this.incidentSeverity,
        codigoContenedor: this.codigoReal(this.incidentContainer) || undefined,
      });
      void this.haptics.notifySuccess();
      this.toastMessage.set(`Incidente registrado para ${selectedVoyage.codigo}.`);
      this.incidentDetail = '';
      this.incidentContainer = '';
      this.incidentModalOpen.set(false);
      await this.loadOperatorData();
    } catch (error) {
      void this.haptics.notifyError();
      this.toastMessage.set(
        error instanceof Error ? error.message : 'No se pudo registrar el incidente.',
      );
    } finally {
      this.submittingIncident.set(false);
    }
  }

  openTimelineModal(preferredContainerCode?: string): void {
    const cleanedCode = preferredContainerCode?.trim() ?? '';
    this.hitoContenedor.set(codigoVisible(cleanedCode));
    this.timelineAttempted = false;
    this.timelineErrors.set({});
    this.timelineModalOpen.set(true);
  }

  cambiarContenedorDelHito(valor: string | null | undefined): void {
    this.hitoContenedor.set(valor ?? '');
    this.revalidateTimeline();
  }

  applyTimelinePreset(preset: string): void {
    this.timelineState = preset;
    this.revalidateTimeline();
    void this.haptics.impactLight();
  }

  async submitTimelineEvent(): Promise<void> {
    if (this.submittingTimeline()) return;
    const containerRef = this.codigoReal(this.hitoContenedor());
    const estado = this.timelineState.trim();
    const ubicacion = this.timelineLocation.trim();
    const descripcion = this.timelineDescription.trim();

    this.timelineAttempted = true;
    const errors = erroresHito(this.timelineData());
    this.timelineErrors.set(errors);
    if (!containerRef || Object.keys(errors).length) {
      void this.haptics.notifyWarning();
      return;
    }

    this.submittingTimeline.set(true);
    try {
      const response = await this.api.post<{ codigoContenedor?: string }>(
        `/cargas/${encodeURIComponent(containerRef)}/eventos`,
        {
          estado,
          ubicacion,
          descripcion: descripcion || undefined,
          completado: this.timelineCompleted,
        },
      );
      void this.haptics.notifySuccess();
      const targetLabel = response?.codigoContenedor ?? containerRef;
      this.toastMessage.set(`Hito "${estado}" registrado en ${targetLabel}.`);
      this.timelineModalOpen.set(false);
      this.timelineDescription = '';
      this.hitoContenedor.set('');
      guardarUbicacion(ubicacion);
      this.timelineCompleted = true;
      void this.loadNotifications();
    } catch (error) {
      void this.haptics.notifyError();
      this.toastMessage.set(
        error instanceof Error ? error.message : 'No se pudo registrar el hito en el timeline.',
      );
    } finally {
      this.submittingTimeline.set(false);
    }
  }

  quickAction(action: 'timeline' | 'incident'): void {
    void this.haptics.impactLight();
    if (action === 'timeline') this.openTimelineModal();
    else this.openIncidentModal();
  }
}
