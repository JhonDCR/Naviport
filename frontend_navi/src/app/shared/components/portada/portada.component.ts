import { Component, booleanAttribute, computed, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';

/** Fotos de `assets/movil`: cada pantalla usa la suya y ninguna se repite dentro de un mismo rol. */
export type FotoPortada = 'buque' | 'patio' | 'terminal' | 'grua' | 'camiones';

/**
 * Cabecera de las pantallas móviles: una foto real con un tono parejo encima (sin degradados) y una sola frase
 * grande que responde a lo que se vino a mirar. Los botones de la derecha se proyectan como contenido.
 * Debajo va un `.np-cuerpo`, que la pisa con sus esquinas redondas (theme/_np.scss).
 */
@Component({
  selector: 'app-portada',
  imports: [IonIcon],
  template: `
    <img class="foto" [src]="fuente()" alt="" aria-hidden="true" decoding="async" fetchpriority="high" />
    <header>
      @if (volver()) {
        <button type="button" class="volver" aria-label="Volver" (click)="atras.emit()"><ion-icon name="arrow-back" aria-hidden="true"></ion-icon></button>
      }
      <p>{{ linea() }}</p>
      <div class="iconos"><ng-content /></div>
    </header>
    <h1 [class.es-larga]="titulo().length > 17">{{ titulo() }}</h1>
    <p class="frase">{{ frase() }}</p>
  `,
  styleUrl: './portada.component.scss',
  host: { '[class.es-alta]': 'alta()' },
})
export class PortadaComponent {
  readonly foto = input.required<FotoPortada>();
  /** Línea pequeña de arriba: de quién o de qué es la pantalla. */
  readonly linea = input('');
  readonly titulo = input.required<string>();
  readonly frase = input('');
  /** Deja ver la foto entera; solo en Inicio de Cliente. */
  readonly alta = input(false, { transform: booleanAttribute });
  readonly volver = input(false, { transform: booleanAttribute });
  readonly atras = output<void>();

  protected readonly fuente = computed(() => `assets/movil/${this.foto()}.webp`);
}
