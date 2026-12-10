import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowForward, checkmarkOutline, closeOutline, openOutline } from 'ionicons/icons';
import { Equipment, equipment, equipmentSource, Family, measure } from './equipos';
import { WebFrameComponent } from './web-frame.component';

const filters: readonly { id: Family | 'Todos'; label: string }[] = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Seco', label: 'Secos' },
  { id: 'Refrigerado', label: 'Refrigerados' },
  { id: 'Especial', label: 'Especiales' },
];

/** Alto máximo del catálogo (High Cube), para dibujar todas las puertas a la misma escala. */
const tallest = 2700;
const longest = 12032;

@Component({
  selector: 'app-contenedores',
  templateUrl: './contenedores.page.html',
  styleUrl: './contenedores.page.scss',
  imports: [IonIcon, RouterLink, WebFrameComponent],
})
export class ContenedoresPage {
  readonly provider = equipmentSource;
  readonly icons = { arrowForward, checkmarkOutline, closeOutline, openOutline };
  readonly filters = filters;
  readonly measure = measure;
  readonly total = equipment.length;
  readonly family = signal<Family | 'Todos'>('Todos');
  readonly selected = signal<readonly Equipment[]>([]);
  readonly visible = computed(() => equipment.filter((item) =>
    this.family() === 'Todos' || item.family === this.family(),
  ));

  /** Largo del equipo respecto al de 40 pies, en porcentaje, para la barra de escala. */
  lengthShare(item: Equipment): number {
    return Math.round((item.interior[0] / longest) * 100);
  }

  /** Ancho y alto de la puerta como porcentaje del alto mayor del catálogo. */
  doorBox(item: Equipment): { width: number; height: number } | null {
    return item.door ? { width: (item.door[0] / tallest) * 100, height: (item.door[1] / tallest) * 100 } : null;
  }

  toggle(item: Equipment): void {
    const picks = this.selected();
    if (picks.includes(item)) {
      this.selected.set(picks.filter((entry) => entry !== item));
    } else if (picks.length < 2) {
      this.selected.set([...picks, item]);
    }
  }

  showComparison(heading: HTMLElement): void {
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    });
  }
}
