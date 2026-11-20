import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonBadge, IonCard, IonCardContent, IonIcon } from '@ionic/angular';

interface ScanStatistic {
  id: string;
  code: string;
  vessel: string;
  time: string;
  result: 'OK' | 'Sello' | 'Avería';
  detail: string;
  confidence: number;
}

@Component({
  selector: 'app-estadisticas-operador',
  templateUrl: './estadisticas-operador.page.html',
  styleUrls: ['./estadisticas-operador.page.scss'],
  imports: [IonCard, IonCardContent, IonBadge, IonIcon],
})
export class EstadisticasOperadorPage {
  private readonly router = inject(Router);

  readonly selectedFilter = signal<'todos' | 'ok' | 'sello' | 'averia'>('todos');
  readonly period = signal<'Hoy' | 'Semana'>('Hoy');

  readonly stats = [
    { label: 'Totales', value: 32, icon: 'qr-code-outline', tone: 'blue' },
    { label: 'Exitosos', value: 25, icon: 'checkmark-circle-outline', tone: 'green' },
    { label: 'Con novedad', value: 7, icon: 'warning-outline', tone: 'amber' },
  ];

  readonly scans = signal<ScanStatistic[]>([
    { id: '1', code: '#MSK-1234', vessel: 'Maersk Buque', time: 'Hace 8 min', result: 'OK', detail: 'Precinto íntegro', confidence: 98 },
    { id: '2', code: '#MSK-1567', vessel: 'Maersk Buque', time: 'Hace 15 min', result: 'Sello', detail: 'Sello lateral con observación', confidence: 85 },
    { id: '3', code: '#CN-9823', vessel: 'MSC Irina', time: 'Hace 32 min', result: 'OK', detail: 'Lectura OCR verificada', confidence: 96 },
    { id: '4', code: '#TCNU-4811', vessel: 'Maersk Horizon', time: 'Hace 48 min', result: 'Avería', detail: 'Golpe en panel superior', confidence: 91 },
  ]);

  readonly filteredScans = signal(this.scans());

  setFilter(filter: 'todos' | 'ok' | 'sello' | 'averia'): void {
    this.selectedFilter.set(filter);
    this.filteredScans.set(
      filter === 'todos'
        ? this.scans()
        : this.scans().filter((scan) => {
            if (filter === 'ok') return scan.result === 'OK';
            if (filter === 'sello') return scan.result === 'Sello';
            return scan.result === 'Avería';
          }),
    );
  }

  setPeriod(period: 'Hoy' | 'Semana'): void {
    this.period.set(period);
  }

  goBack(): void {
    void this.router.navigateByUrl('/operador/inicio');
  }
}
