import {
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonIcon,
  IonInput,
  IonModal,
  IonProgressBar,
  IonTextarea,
  IonToast,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { CameraNativeService } from '../../../core/native/camera-native.service';
import { PermisoPromptService } from '../../../core/permisos/permiso-prompt.service';
import { ayudaParaPermiso } from '../../../core/permisos/permisos';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { codigoVisible } from '../../demo.pipe';
import { ContainerOcrService } from './container-ocr.service';
import { ApiCargaBusqueda, ContainerSummary, summarizeContainer } from './container-lookup';
import { cameraErrorMessage, LiveCameraService } from './live-camera.service';
import { BarcodeReaderService } from './barcode-reader.service';
import { isNetworkError } from '../../../core/conexion.service';
import { InspeccionesPendientesService, InspectionPayload } from '../inspecciones-pendientes.service';
import { registrarError } from '../../../core/registro-errores';

type InspectionState = 'ok' | 'sello_roto' | 'averia';

@Component({
  selector: 'app-scan-camara',
  templateUrl: './scan-camara.page.html',
  styleUrls: ['./scan-camara.page.scss'],
  providers: [LiveCameraService, BarcodeReaderService],
  imports: [AyudaComponent, 
    FormsModule,
    IonIcon,
    IonModal,
    IonInput,
    IonProgressBar,
    IonToast,
    IonTextarea,
  ],
})
export class ScanCamaraPage implements OnDestroy {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly ocr = inject(ContainerOcrService);
  private readonly cameraNative = inject(CameraNativeService);
  private readonly haptics = inject(HapticsNativeService);
  private readonly permisos = inject(PermisoPromptService);
  readonly camera = inject(LiveCameraService);
  readonly barcode = inject(BarcodeReaderService);
  private readonly pendientes = inject(InspeccionesPendientesService);
  private readonly liveVideo = viewChild<ElementRef<HTMLVideoElement>>('liveVideo');
  readonly cameraErrorText = computed(() => {
    const kind = this.camera.error();
    return kind ? cameraErrorMessage(kind) : '';
  });
  /** Pasos para conceder el permiso cuando se negó. */
  readonly permissionHelp = computed(() =>
    this.camera.error() === 'denied' ? ayudaParaPermiso('camara', this.cameraNative.isNative()) : '',
  );
  /** El operador decidió no usar la cámara: la guía del visor lo indica en una línea fija, sin aviso emergente. */
  readonly cameraSkipped = signal(false);
  /** La última inspección quedó guardada en el teléfono a la espera de conexión. */
  readonly savedOffline = signal(false);

  readonly detectedCode = signal('');
  readonly displayedCode = computed(() => this.detectedCode().replace(/^#/, ''));
  readonly codigoVisible = codigoVisible;
  /** Hay un código por inspeccionar. Mientras la cámara vuelve a estar abierta, el visor grande la muestra. */
  readonly conCodigo = computed(() => !!this.detectedCode() && !this.camera.active() && !this.camera.starting());
  readonly scanCaptured = signal(false);
  readonly manualModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly toastColor = signal<'success' | 'danger'>('success');
  readonly scanning = signal(false);
  readonly ocrInProgress = signal(false);
  readonly ocrStatus = signal('');
  readonly ocrProgress = signal(0);
  readonly ocrError = signal('');
  readonly ocrCandidates = signal<string[]>([]);
  readonly ocrConfidence = signal(0);
  readonly codeSource = signal<'ocr' | 'qr' | 'manual' | null>(null);
  readonly photoPreview = signal<string | null>(null);
  readonly photoFile = signal<File | null>(null);
  /** Sin elegir hasta que el operador revisa el contenedor; cambia de código, se vuelve a preguntar. */
  readonly inspectionState = signal<InspectionState | null>(null);
  /** Opciones del resultado, en el orden en que se ven; la clase da el color del elegido. */
  readonly inspectionOptions: readonly { value: InspectionState; label: string; icono: string; clase: string }[] = [
    { value: 'ok', label: 'Sin anomalías', icono: 'checkmark-circle-outline', clase: 'es-ok' },
    { value: 'sello_roto', label: 'Sello roto', icono: 'lock-open-outline', clase: 'es-sello' },
    { value: 'averia', label: 'Daño o avería', icono: 'warning-outline', clase: 'es-retraso' },
  ];
  readonly resultadoElegido = computed(() => this.inspectionOptions.find((option) => option.value === this.inspectionState()));
  readonly submitError = signal<string | null>(null);

  /** Contenedor encontrado para el código leído: ruta, estado y llegada antes de guardar la inspección. */
  readonly containerSummary = signal<ContainerSummary | null>(null);
  readonly lookupState = signal<'idle' | 'loading' | 'found' | 'missing' | 'offline'>('idle');

  manualCodeInput = '';
  inspectionObservations = '';
  private destroyed = false;
  private lookupTimer?: ReturnType<typeof setTimeout>;
  private lookupSequence = 0;
  /** La cámara se pausa al ocultar la app y se reanuda al volver. */
  private resumeCameraOnVisible = false;

  constructor() {
    // Busca la carga cuando el código deja de cambiar (al escribirlo a mano llega letra por letra).
    effect(() => {
      const code = this.displayedCode();
      clearTimeout(this.lookupTimer);
      const sequence = ++this.lookupSequence;
      this.containerSummary.set(null);
      this.inspectionState.set(null);
      if (code.length < 4) {
        this.lookupState.set('idle');
        return;
      }
      this.lookupState.set('loading');
      this.lookupTimer = setTimeout(() => void this.lookupContainer(code, sequence), 450);
    });
  }

  private async lookupContainer(code: string, sequence: number): Promise<void> {
    try {
      const results = await this.api.get<ApiCargaBusqueda[]>(`/cargas?q=${encodeURIComponent(code)}`);
      if (sequence !== this.lookupSequence || this.destroyed) return;
      const summary = summarizeContainer(Array.isArray(results) ? results : [], code);
      this.containerSummary.set(summary);
      this.lookupState.set(summary ? 'found' : 'missing');
    } catch {
      // Sin conexión la inspección puede prepararse igual; el servidor valida al guardar.
      if (sequence === this.lookupSequence && !this.destroyed) this.lookupState.set('offline');
    }
  }

  get inspectionStateLabel(): string {
    return this.resultadoElegido()?.label ?? '';
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.barcode.stop();
    this.camera.stop();
    clearTimeout(this.lookupTimer);
    this.releasePhotoPreview();
    void this.ocr.terminate();
  }

  ionViewWillLeave(): void {
    this.barcode.stop();
    this.camera.stop();
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (document.hidden) {
      this.resumeCameraOnVisible = this.camera.active();
      this.barcode.stop();
      this.camera.stop();
    } else if (this.resumeCameraOnVisible) {
      this.resumeCameraOnVisible = false;
      void this.startLiveCamera();
    }
  }

  /** El permiso de cámara se pide aquí, al activarla y con explicación previa; nunca al abrir la app. */
  async startLiveCamera(): Promise<void> {
    const video = this.liveVideo()?.nativeElement;
    if (!video || this.camera.starting() || this.ocrInProgress() || this.scanCaptured()) return;
    if (!(await this.permisos.asegurar('camara'))) {
      // Omitir el permiso es una decisión válida, no un error: nada se bloquea y la guía del visor lo dice.
      this.cameraSkipped.set(true);
      return;
    }
    this.cameraSkipped.set(false);
    if (await this.camera.start(video)) {
      void this.haptics.impactLight();
      // Con la cámara abierta, los QR y códigos de barras se leen solos; la etiqueta pintada sigue por OCR.
      void this.barcode.start(video, (code) => this.onBarcodeRead(code));
    }
  }

  private onBarcodeRead(code: string): void {
    if (this.destroyed || this.scanCaptured()) return;
    // El fotograma se copia antes de apagar la cámara: es la imagen que queda en el visor, no una foto de evidencia.
    const fotograma = this.camera.captureFrame();
    this.camera.stop();
    this.releasePhotoPreview();
    this.photoFile.set(null);
    this.ocrCandidates.set([]);
    this.ocrError.set('');
    this.submitError.set(null);
    this.detectedCode.set(`#${code}`);
    this.codeSource.set('qr');
    void fotograma.then((imagen) => {
      if (imagen && !this.destroyed && !this.photoPreview() && this.codeSource() === 'qr') this.photoPreview.set(URL.createObjectURL(imagen));
    });
    void this.haptics.notifySuccess();
    this.toastMessage.set(`Código ${code} leído. Revísalo y guarda la inspección.`);
    this.toastColor.set('success');
  }

  async switchCamera(): Promise<void> {
    const video = this.liveVideo()?.nativeElement;
    if (video && !this.camera.starting()) await this.camera.switchCamera(video);
  }

  async toggleTorch(): Promise<void> {
    if (!(await this.camera.toggleTorch())) this.showError('La linterna no está disponible en esta cámara.');
  }

  closeLiveCamera(): void {
    this.barcode.stop();
    this.camera.stop();
  }

  /** Congela el fotograma actual, apaga la cámara y lo pasa al OCR. */
  async readFromLiveCamera(): Promise<void> {
    if (this.ocrInProgress() || this.scanning()) return;
    const file = await this.camera.captureFrame();
    this.barcode.stop();
    this.camera.stop();
    if (!file) {
      this.showError('No se pudo capturar la imagen. Inténtalo de nuevo.');
      return;
    }
    void this.haptics.impactLight();
    this.processPhoto(file);
  }

  selectPhoto(input: HTMLInputElement): void {
    if (this.ocrInProgress() || this.scanning()) return;
    input.click();
  }

  async capturePhoto(galleryInput: HTMLInputElement): Promise<void> {
    if (this.ocrInProgress() || this.scanning() || this.scanCaptured()) return;
    if (!this.cameraNative.isNative()) {
      this.selectPhoto(galleryInput);
      return;
    }

    try {
      const file = await this.cameraNative.capturePhoto();
      if (!file) return;
      void this.haptics.impactLight();
      this.processPhoto(file);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      void this.haptics.notifyError();
      this.showError(
        message ? `No se pudo tomar la foto: ${message}` : 'No se pudo abrir la cámara. Revisa los permisos.',
      );
    }
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.processPhoto(file, input);
  }

  private processPhoto(file: File, input?: HTMLInputElement): void {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.showError('Selecciona una imagen JPG, PNG o WEBP.');
      if (input) input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.showError('La imagen debe pesar 5 MB o menos.');
      if (input) input.value = '';
      return;
    }
    this.camera.error.set(null);
    this.releasePhotoPreview();
    this.photoFile.set(file);
    this.photoPreview.set(URL.createObjectURL(file));
    this.detectedCode.set('');
    this.codeSource.set(null);
    this.ocrCandidates.set([]);
    this.ocrError.set('');
    this.submitError.set(null);
    this.scanCaptured.set(false);
    if (input) input.value = '';
    void this.readContainerCode(file);
  }

  async captureScan(): Promise<void> {
    const code = this.detectedCode().trim();
    if (!code) {
      this.manualModalOpen.set(true);
      this.showError('Ingresa el código del contenedor antes de registrar la inspección.');
      return;
    }
    const state = this.inspectionState();
    if (!state || this.scanning() || this.ocrInProgress() || this.scanCaptured()) return;
    this.submitError.set(null);
    this.savedOffline.set(false);
    this.scanning.set(true);
    let payload: InspectionPayload | null = null;
    try {
      const observations = this.inspectionObservations.trim()
        || `Inspección manual: ${this.inspectionStateLabel.toLowerCase()}.`;
      const photo = this.photoFile();
      payload = {
        codigoContenedor: code.startsWith('#') ? code : `#${code}`,
        estadoSello: state,
        confianza: this.codeSource() === 'ocr' ? this.ocrConfidence() : 100,
        observaciones: photo
          ? `${observations} Evidencia fotográfica adjunta desde la app móvil.`
          : observations,
      };
      if (photo) {
        const formData = new FormData();
        formData.append('foto', photo);
        formData.append('codigoContenedor', payload.codigoContenedor);
        formData.append('estadoSello', payload.estadoSello);
        formData.append('confianza', String(payload.confianza));
        formData.append('observaciones', payload.observaciones);
        await this.api.postFormData('/escaner/inspeccion-optica', formData);
      } else {
        await this.api.post('/escaner/inspeccion-optica', payload);
      }
      this.detectedCode.set(payload.codigoContenedor);
      this.scanCaptured.set(true);
      void this.haptics.notifySuccess();
      this.toastMessage.set(
        `${this.inspectionStateLabel} registrado para ${this.detectedCode()}.`,
      );
      this.toastColor.set('success');
    } catch (error) {
      if (payload && isNetworkError(error) && this.pendientes.add(payload)) {
        // Sin conexión: el registro queda en el teléfono y se envía solo al volver la red.
        this.detectedCode.set(payload.codigoContenedor);
        this.scanCaptured.set(true);
        this.savedOffline.set(true);
        void this.haptics.notifyWarning();
        this.toastMessage.set('Sin conexión: la inspección se enviará sola al volver la red.');
        this.toastColor.set('success');
        return;
      }
      const message = error instanceof Error ? error.message : 'No se pudo registrar la inspección.';
      this.submitError.set(message);
      void this.haptics.notifyError();
      this.showError(message);
    } finally {
      this.scanning.set(false);
    }
  }

  openManualEntry(): void {
    this.manualCodeInput = this.displayedCode();
    this.manualModalOpen.set(true);
  }

  selectOcrCandidate(code: string): void {
    this.detectedCode.set(`#${code}`);
    this.codeSource.set('ocr');
    this.submitError.set(null);
  }

  openTimelineForScanned(): void {
    const code = this.detectedCode().trim();
    void this.haptics.impactLight();
    void this.router.navigate(['/operador/inicio'], {
      queryParams: code ? { hito: '1', contenedor: code } : { hito: '1' },
    });
  }

  startNextInspection(): void {
    this.detectedCode.set('');
    this.codeSource.set(null);
    this.inspectionState.set(null);
    this.inspectionObservations = '';
    this.scanCaptured.set(false);
    this.savedOffline.set(false);
    this.photoFile.set(null);
    this.ocrCandidates.set([]);
    this.ocrError.set('');
    this.submitError.set(null);
    this.releasePhotoPreview();
    this.toastMessage.set('Listo para inspeccionar otro contenedor.');
    this.toastColor.set('success');
  }

  applyManualCode(): void {
    const clean = this.manualCodeInput.trim().toUpperCase().replace(/^#/, '');
    if (clean) {
      this.barcode.stop();
      this.camera.stop();
      this.detectedCode.set(`#${clean}`);
      this.codeSource.set('manual');
      this.scanCaptured.set(false);
      this.submitError.set(null);
      this.manualModalOpen.set(false);
      void this.haptics.impactLight();
      this.toastMessage.set(`Código ${this.detectedCode()} listo para inspeccionar.`);
      this.toastColor.set('success');
    } else {
      void this.haptics.notifyWarning();
      this.showError('Ingresa un código de contenedor válido.');
    }
  }

  private async readContainerCode(file: File): Promise<void> {
    this.ocrInProgress.set(true);
    this.ocrProgress.set(0);
    this.ocrStatus.set('Preparando el lector');
    try {
      const result = await this.ocr.read(file, ({ label, progress }) => {
        if (this.destroyed) return;
        this.ocrStatus.set(label);
        this.ocrProgress.set(Math.round(progress * 100));
      });
      if (this.destroyed) return;

      this.ocrCandidates.set(result.candidates);
      this.ocrConfidence.set(result.confidence);
      if (result.candidates.length) {
        this.selectOcrCandidate(result.candidates[0]);
        void this.haptics.impactLight();
        this.toastMessage.set('Revisa el código sugerido antes de guardar.');
        this.toastColor.set('success');
      } else {
        this.ocrError.set(
          'No se encontró un código. Acércate a la etiqueta, evita reflejos o escríbelo manualmente.',
        );
      }
    } catch (error) {
      if (this.destroyed) return;
      registrarError('ocr-foto', error);
      this.ocrError.set(
        'No se pudo iniciar la lectura automática. Puedes escribir el código manualmente.',
      );
    } finally {
      if (!this.destroyed) this.ocrInProgress.set(false);
    }
  }

  private showError(message: string): void {
    this.toastMessage.set(message);
    this.toastColor.set('danger');
  }

  private releasePhotoPreview(): void {
    const preview = this.photoPreview();
    if (preview) URL.revokeObjectURL(preview);
    this.photoPreview.set(null);
  }
}
