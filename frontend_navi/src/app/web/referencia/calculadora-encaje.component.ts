import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { alertCircleOutline, checkmarkCircle, closeCircleOutline } from 'ionicons/icons';
import { equipment, fit, FitResult, measure } from './equipos';

const verdicts: Record<FitResult, { label: string; tone: 'ok' | 'warn' | 'no' }> = {
  puerta: { label: 'Entra por la puerta', tone: 'ok' },
  techo: { label: 'Entra cargando por el techo', tone: 'warn' },
  plataforma: { label: 'Cabe sobre la plataforma', tone: 'warn' },
  'puerta-chica': { label: 'Cabe dentro, no pasa por la puerta', tone: 'warn' },
  'no-cabe': { label: 'No cabe', tone: 'no' },
};

/** Compara el bulto más grande del visitante con la puerta y el interior de los seis equipos del catálogo. */
@Component({
  selector: 'app-calculadora-encaje',
  imports: [IonIcon],
  templateUrl: './calculadora-encaje.component.html',
  styleUrl: './calculadora-encaje.component.scss',
})
export class CalculadoraEncajeComponent {
  readonly icons = { ok: checkmarkCircle, warn: alertCircleOutline, no: closeCircleOutline };
  readonly measure = measure;
  /** Medidas del bulto en centímetros, como suele anotarlas quien embala. */
  readonly piece = signal({ length: 220, width: 120, height: 240 });

  readonly results = computed(() => {
    const { length, width, height } = this.piece();
    const valid = [length, width, height].every((value) => value > 0);
    return equipment.map((item) => ({ item, verdict: valid ? verdicts[fit(item, [length * 10, width * 10, height * 10])] : null }));
  });
  readonly fitsDoor = computed(() => this.results().filter((result) => result.verdict?.tone === 'ok').length);

  set(field: 'length' | 'width' | 'height', value: string): void {
    const number = Math.max(0, Math.min(2000, Math.round(Number(value) || 0)));
    this.piece.update((piece) => ({ ...piece, [field]: number }));
  }
}
