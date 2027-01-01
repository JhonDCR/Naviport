import { Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { chevronDown } from 'ionicons/icons';

export interface Pregunta { title: string; text: string }

/** Preguntas frecuentes de una página pública: se abren en su sitio. */
@Component({
  selector: 'app-preguntas',
  imports: [IonIcon],
  styleUrl: './preguntas.component.scss',
  template: `
    <section class="guide-split" aria-labelledby="guide-questions">
      <h2 id="guide-questions">Preguntas frecuentes</h2>
      <div class="guide-faq">
        @for (pregunta of preguntas(); track pregunta.title) {
          <details>
            <summary>{{ pregunta.title }} <ion-icon [icon]="flecha" aria-hidden="true" /></summary>
            <p>{{ pregunta.text }}</p>
          </details>
        }
      </div>
    </section>
  `,
})
export class PreguntasComponent {
  readonly preguntas = input.required<readonly Pregunta[]>();
  protected readonly flecha = chevronDown;
}
