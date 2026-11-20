import { Component, computed, inject, signal } from '@angular/core';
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
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonToast,
} from '@ionic/angular';
import { MobileHeaderComponent } from '../../../shared/components/mobile-header/mobile-header.component';
import { OPERATOR_SCANS_MOCK, ScanRecordMock } from '../../../shared/mock-data';
import { NaviportApiService } from '../../../core/naviport-api.service';

@Component({
  selector: 'app-inicio-empleado',
  templateUrl: './inicio-empleado.page.html',
  styleUrls: ['./inicio-empleado.page.scss'],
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
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonToast,
    MobileHeaderComponent,
  ],
})
export class InicioEmpleadoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly shiftActive = signal(true);
  readonly showAllScans = signal(false);
  readonly scans = signal<ScanRecordMock[]>(OPERATOR_SCANS_MOCK);
  readonly incidentModalOpen = signal(false);
  readonly toastMessage = signal<string | null>(null);
  readonly apiConnected = signal(false);
  readonly loading = signal(false);
  readonly todayGoal = signal(45);
  readonly shiftStartedAt = signal('08:00');
  readonly scanCountBase = signal(29);

  readonly quickActions = [
    { icon: 'scan-outline', label: 'Escanear', tone: 'blue', action: 'scan' },
    { icon: 'warning-outline', label: 'Incidente', tone: 'amber', action: 'incident' },
    { icon: 'time-outline', label: 'Mi turno', tone: 'navy', action: 'shift' },
  ] as const;

  constructor() {
    void this.loadOperatorData();
  }

  async loadOperatorData(): Promise<void> {
    this.loading.set(true);
    try {
      const [summary, history] = await Promise.all([
        this.api.get<{
          escaneosHoy?: number;
          turnoActivo?: boolean;
          horarioTurno?: string;
        }>('/escaner/resumen-operador'),
        this.api.get<{ registros?: unknown[] } | unknown[]>('/escaner/historial?soloMios=true&limit=10'),
      ]);
      this.apiConnected.set(true);
      if (typeof summary.escaneosHoy === 'number') {
        this.scanCountBase.set(Math.max(0, summary.escaneosHoy - this.scans().length));
      }
      if (typeof summary.turnoActivo === 'boolean') {
        this.shiftActive.set(summary.turnoActivo);
      }
      if (summary.horarioTurno) {
        this.shiftStartedAt.set(summary.horarioTurno);
      }
      const records = Array.isArray(history) ? history : history.registros ?? [];
      if (records.length) {
        this.scans.set(records.map((value, index) => {
          const item = value as Record<string, unknown>;
          const rawStatus = String(item['estadoVerificacion'] ?? item['status'] ?? 'OK').toLowerCase();
          const status = rawStatus.includes('aver') ? 'Avería' : rawStatus.includes('sello') ? 'Sello' : 'OK';
          return {
            id: String(item['id'] ?? `api-scan-${index}`),
            code: String(item['codigoContenedor'] ?? item['code'] ?? `#SCAN-${index + 1}`),
            vessel: String(item['buqueNombre'] ?? item['vessel'] ?? 'Buque asignado'),
            timeAgo: String(item['tiempoRelativo'] ?? item['timeAgo'] ?? 'Reciente'),
            info: String(item['observaciones'] ?? item['info'] ?? 'Inspección óptica registrada'),
            status,
            confidence: Number(item['confianza'] ?? item['confidence'] ?? 98),
            image: 'assets/figma/container-scan.png',
          };
        }));
      }
    } catch {
      this.apiConnected.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  readonly scanCount = computed(() => this.scanCountBase() + this.scans().length);
  readonly visibleScans = computed(() =>
    this.showAllScans() ? this.scans() : this.scans().slice(0, 2),
  );

  incidentContainer = '#MSK-1567';
  incidentType: 'Sello' | 'Avería' = 'Sello';
  incidentDetail = '';

  async toggleShift(): Promise<void> {
    const next = !this.shiftActive();
    this.shiftActive.update((prev) => !prev);
    this.toastMessage.set(
      this.shiftActive() ? 'Turno operativo reanudado (08:00 - 16:00).' : 'Turno en pausa temporal.',
    );
    try {
      await this.api.patch('/auth/turno', { turnoActivo: next, horarioTurno: 'Matutino' });
    } catch {
      this.toastMessage.set(
        this.shiftActive()
          ? 'Turno reanudado en este dispositivo.'
          : 'Turno pausado en este dispositivo.',
      );
    }
  }

  toggleViewAll(): void {
    this.showAllScans.update((prev) => !prev);
  }

  openScanner(): void {
    void this.router.navigateByUrl('/operador/escaner');
  }

  openStatistics(): void {
    void this.router.navigateByUrl('/operador/estadisticas');
  }

  openIncidentModal(): void {
    this.incidentModalOpen.set(true);
  }

  async submitIncident(): Promise<void> {
    const cleanCode = this.incidentContainer.trim() || '#MSK-9001';
    const newRecord: ScanRecordMock = {
      id: `scan-${Date.now()}`,
      code: cleanCode.startsWith('#') ? cleanCode : `#${cleanCode}`,
      vessel: 'Maersk Horizon',
      timeAgo: 'Justo ahora',
      info: this.incidentDetail.trim() || `Reporte manual de ${this.incidentType.toLowerCase()}`,
      status: this.incidentType,
      confidence: 100,
      image: 'assets/figma/container-scan.png',
    };

    this.scans.update((prev) => [newRecord, ...prev]);
    this.incidentModalOpen.set(false);
    this.incidentDetail = '';
    try {
      await this.api.post('/incidentes/reportar', {
        tipo: this.incidentType === 'Avería' ? 'averia' : 'retraso',
        descripcion: newRecord.info,
        gravedad: 'alta',
        codigoContenedor: newRecord.code,
      });
      this.toastMessage.set(`Incidente registrado para ${newRecord.code}.`);
    } catch {
      this.toastMessage.set(`Incidente registrado localmente para ${newRecord.code}.`);
    }
  }

  quickAction(action: 'scan' | 'incident' | 'shift'): void {
    if (action === 'scan') {
      this.openScanner();
    } else if (action === 'incident') {
      this.openIncidentModal();
    } else {
      void this.toggleShift();
    }
  }
}
