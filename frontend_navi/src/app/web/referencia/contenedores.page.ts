import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowForward, checkmarkOutline, closeOutline, openOutline } from 'ionicons/icons';
import { Equipment, equipment, equipmentSource, Family, measure } from './equipos';
import { ContenedorPlanoComponent, meters } from './contenedor-plano.component';
import { WebFrameComponent } from './web-frame.component';

const filters: readonly { id: Family | 'Todos'; label: string }[] = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Seco', label: 'Secos' },
  { id: 'Refrigerado', label: 'Refrigerados' },
  { id: 'Especial', label: 'Especiales' },
];


@Component({
  selector: 'app-contenedores',
  templateUrl: './contenedores.page.html',
  styleUrl: './contenedores.page.scss',
  imports: [ContenedorPlanoComponent, IonIcon, RouterLink, WebFrameComponent],
})
export class ContenedoresPage {
  readonly provider = equipmentSource;
  readonly icons = { arrowForward, checkmarkOutline, closeOutline, openOutline };
  readonly filters = filters;
  readonly measure = measure;
  readonly total = equipment.length;
  /** Lámina de la cabecera: el más corto y el más alto del catálogo, a la misma escala. */
  readonly lineup = [equipment[0], equipment[2]];
  /** Equipo de la lámina «Cómo leer las medidas». */
  readonly reference = equipment[0];
  readonly family = signal<Family | 'Todos'>('Todos');
  readonly selected = signal<readonly Equipment[]>([]);
  readonly visible = computed(() => equipment.filter((item) =>
    this.family() === 'Todos' || item.family === this.family(),
  ));

  /** Medidas en metros para las tarjetas: [2340, 2292] → «2,34 × 2,29 m». */
  inMeters(values: readonly (number | undefined)[]): string {
    return values.filter((value): value is number => value !== undefined).map((value) => meters(value).slice(0, -2)).join(' × ') + ' m';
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
