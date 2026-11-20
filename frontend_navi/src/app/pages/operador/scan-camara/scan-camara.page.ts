import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonIcon,
  IonInput,
  IonModal,
  IonProgressBar,
  IonToast,
} from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';

@Component({
  selector: 'app-scan-camara',
  templateUrl: './scan-camara.page.html',
  styleUrls: ['./scan-camara.page.scss'],
  imports: [
    FormsModule,
    IonCard,
    IonCardContent,
    IonBadge,
    IonProgressBar,
    IonIcon,
    IonModal,
    IonButton,
    IonInput,
    IonToast,
  ],
})
export class ScanCamaraPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly detectedCode = signal('#CN-9823');
  readonly confidence = signal(85);
  readonly scanCaptured = signal(false);
  readonly manualModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly scanning = signal(false);

  manualCodeInput = 'CN-9823';

  goBack(): void {
    void this.router.navigateByUrl('/operador/inicio');
  }

  async captureScan(): Promise<void> {
    if (this.scanning()) return;
    this.scanning.set(true);
    await new Promise((resolve) => setTimeout(resolve, 900));
    this.scanCaptured.set(true);
    this.confidence.set(98);
    try {
      await this.api.post('/escaner/inspeccion-optica', {
        codigoContenedor: this.detectedCode(),
        estadoSello: 'ok',
        confianza: 98,
        observaciones: 'Inspección óptica capturada desde el visor móvil.',
      });
      this.toastMessage.set(`Lectura óptica confirmada: ${this.detectedCode()} (98% IA).`);
    } catch {
      this.toastMessage.set(`Captura registrada localmente: ${this.detectedCode()}.`);
    } finally {
      this.scanning.set(false);
    }
  }

  openManualEntry(): void {
    this.manualModalOpen.set(true);
  }

  async applyManualCode(): Promise<void> {
    const clean = this.manualCodeInput.trim().toUpperCase();
    if (clean) {
      this.detectedCode.set(clean.startsWith('#') ? clean : `#${clean}`);
      this.confidence.set(100);
      this.scanCaptured.set(true);
      try {
        await this.api.post('/escaner/inspeccion-optica', {
          codigoContenedor: this.detectedCode(),
          estadoSello: 'ok',
          confianza: 100,
          observaciones: 'Código ingresado manualmente por el operador.',
        });
        this.toastMessage.set(`Contenedor ${this.detectedCode()} validado manualmente.`);
      } catch {
        this.toastMessage.set(`Código registrado localmente: ${this.detectedCode()}.`);
      }
    }
    this.manualModalOpen.set(false);
  }
}
