import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { alertCircleOutline, checkmarkCircle, closeCircleOutline } from 'ionicons/icons';
import { equipment, fit, FitResult, measure } from '../equipos';

const verdicts: Record<FitResult, { label: string; tone: 'ok' | 'warn' | 'no' }> = {
  puerta: { label: 'Entra por la puerta', tone: 'ok' },
  techo: { label: 'Entra cargando por el techo', tone: 'warn' },
  plataforma: { label: 'Cabe sobre la plataforma', tone: 'warn' },
  'puerta-chica': { label: 'Cabe dentro, no pasa por la puerta', tone: 'warn' },
  'no-cabe': { label: 'No cabe', tone: 'no' },
};

/**
 * Cuerpo de la guía para preparar la carga: calculadora de encaje del bulto más grande en los seis equipos
 * del catálogo y lista de datos para el operador, que el visitante puede ir marcando.
 */
@Component({
  selector: 'app-guia-preparar',
  imports: [IonIcon, RouterLink],
  templateUrl: './guia-preparar.component.html',
  styleUrl: './guia-preparar.component.scss',
})
export class GuiaPrepararComponent {
  readonly icons = { ok: checkmarkCircle, warn: alertCircleOutline, no: closeCircleOutline };
  readonly measure = measure;
  /** Medidas del bulto en centímetros, como suele anotarlas quien embala. */
  readonly piece = signal({ length: 220, width: 120, height: 240 });

  readonly results = computed(() => {
    const { length, width, height } = this.piece();
    const valid = [length, width, height].every((value) => value > 0);
    return equipment.map((item) => {
      const verdict = valid ? verdicts[fit(item, [length * 10, width * 10, height * 10])] : null;
      return { item, verdict };
    });
  });
  readonly fitsDoor = computed(() => this.results().filter((result) => result.verdict?.tone === 'ok').length);

  readonly checklist = [
    { group: 'Medidas y peso', items: ['Largo, ancho y alto del bulto mayor, con el palé', 'Número de piezas', 'Peso total y peso del bulto mayor'] },
    { group: 'Manipulación', items: ['Por dónde debe entrar la mercancía', 'Si necesita montacargas o grúa', 'Si se puede apilar o girar'] },
    { group: 'Condiciones', items: ['Temperatura, si la carga es refrigerada', 'Mercancía peligrosa o frágil', 'Puerto de origen y fecha deseada'] },
  ];
  readonly checked = signal<ReadonlySet<string>>(new Set());
  readonly total = this.checklist.reduce((sum, group) => sum + group.items.length, 0);

  set(field: 'length' | 'width' | 'height', value: string): void {
    const number = Math.max(0, Math.min(2000, Math.round(Number(value) || 0)));
    this.piece.update((piece) => ({ ...piece, [field]: number }));
  }

  toggle(item: string): void {
    const next = new Set(this.checked());
    if (next.has(item)) next.delete(item); else next.add(item);
    this.checked.set(next);
  }
}
