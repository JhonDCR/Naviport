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
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonIcon,
  IonInput,
  IonModal,
  IonProgressBar,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonToast,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { CameraNativeService } from '../../../core/native/camera-native.service';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { ContainerOcrService } from './container-ocr.service';
import { ApiCargaBusqueda, ContainerSummary, summarizeContainer } from './container-lookup';
import { cameraErrorMessage, LiveCameraService } from './live-camera.service';

type InspectionState = 'ok' | 'sello_roto' | 'averia';

@Component({
  selector: 'app-scan-camara',
  templateUrl: './scan-camara.page.html',
  styleUrls: ['./scan-camara.page.scss'],
  providers: [LiveCameraService],
  imports: [
    FormsModule,
    IonBadge,
    IonIcon,
    IonModal,
    IonButton,
    IonInput,
    IonProgressBar,
    IonToast,
    IonSelect,
    IonSelectOption,
    IonTextarea,
  ],
})
export class ScanCamaraPage implements OnDestroy {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly ocr = inject(ContainerOcrService);
  private readonly cameraNative = inject(CameraNativeService);
  private readonly haptics = inject(HapticsNativeService);
  readonly camera = inject(LiveCameraService);
  private readonly liveVideo = viewChild<ElementRef<HTMLVideoElement>>('liveVideo');
  readonly cameraErrorText = computed(() => {
    const kind = this.camera.error();
    return kind ? cameraErrorMessage(kind) : '';
  });

  readonly detectedCode = signal('');
  readonly displayedCode = computed(() => this.detectedCode().replace(/^#/, ''));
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
  readonly codeSource = signal<'ocr' | 'manual' | null>(null);
  readonly photoPreview = signal<string | null>(null);
  readonly photoFile = signal<File | null>(null);
  readonly inspectionState = signal<InspectionState>('ok');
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
    switch (this.inspectionState()) {
      case 'sello_roto':
        return 'Sello roto';
      case 'averia':
        return 'Daño o avería';
      default:
        return 'Sin anomalías';
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.camera.stop();
    clearTimeout(this.lookupTimer);
    this.releasePhotoPreview();
    void this.ocr.terminate();
  }

  ionViewWillLeave(): void {
    this.camera.stop();
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (document.hidden) {
      this.resumeCameraOnVisible = this.camera.active();
      this.camera.stop();
    } else if (this.resumeCameraOnVisible) {
      this.resumeCameraOnVisible = false;
      void this.startLiveCamera();
    }
  }

  /** El permiso de cámara se pide aquí, al activarla, y no al abrir la app. */
  async startLiveCamera(): Promise<void> {
    const video = this.liveVideo()?.nativeElement;
    if (!video || this.camera.starting() || this.ocrInProgress() || this.scanCaptured()) return;
    if (await this.camera.start(video)) void this.haptics.impactLight();
  }

  async switchCamera(): Promise<void> {
    const video = this.liveVideo()?.nativeElement;
    if (video && !this.camera.starting()) await this.camera.switchCamera(video);
  }

  async toggleTorch(): Promise<void> {
    if (!(await this.camera.toggleTorch())) this.showError('La linterna no está disponible en esta cámara.');
  }

  closeLiveCamera(): void {
    this.camera.stop();
  }

  /** Congela el fotograma actual, apaga la cámara y lo pasa al OCR. */
  async readFromLiveCamera(): Promise<void> {
    if (this.ocrInProgress() || this.scanning()) return;
    const file = await this.camera.captureFrame();
    this.camera.stop();
    if (!file) {
      this.showError('No se pudo capturar la imagen. Inténtalo de nuevo.');
      return;
    }
    void this.haptics.impactLight();
    this.processPhoto(file);
  }

  goBack(): void {
    void this.router.navigateByUrl('/operador/inicio');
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
    if (this.scanning() || this.ocrInProgress() || this.scanCaptured()) return;
    this.submitError.set(null);
    this.scanning.set(true);
    try {
      const state = this.inspectionState();
      const observations = this.inspectionObservations.trim()
        || `Inspección manual: ${this.inspectionStateLabel.toLowerCase()}.`;
      const photo = this.photoFile();
      const payload = {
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

  updateDetectedCode(value: string | null | undefined): void {
    const code = (value ?? '').trim().toUpperCase().replace(/^#/, '');
    this.detectedCode.set(code ? `#${code}` : '');
    this.codeSource.set(code ? 'manual' : null);
    this.submitError.set(null);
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
    this.inspectionState.set('ok');
    this.inspectionObservations = '';
    this.scanCaptured.set(false);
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
      console.error('No se pudo procesar la foto con OCR:', error);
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
