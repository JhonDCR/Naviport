import { Component, computed, input, output } from '@angular/core';
import { IonIcon, IonModal } from '@ionic/angular';
import type { DocumentoLegible } from '../../../core/contenido/indice';
import { fechaVigencia } from '../../../core/contenido/politicas';

/**
 * Hoja de lectura para políticas y manual de uso (móvil). Cerrar con la X, el gesto o «Entendido».
 * Uso: `<app-documento-sheet [documento]="abierto()" (cerrar)="abierto.set(null)" />`.
 */
@Component({
  selector: 'app-documento-sheet',
  imports: [IonIcon, IonModal],
  styleUrl: './documento-sheet.component.scss',
  template: `
    <ion-modal class="m-sheet-modal" [isOpen]="documento() !== null" (didDismiss)="cerrar.emit()"
      [initialBreakpoint]="1" [breakpoints]="[0, 1]">
      <ng-template>
        @if (documento(); as doc) {
          <article class="documento" aria-labelledby="documento-titulo">
            <header>
              <div>
                <h2 id="documento-titulo">{{ doc.titulo }}</h2>
                @if (vigencia(); as fecha) { <p class="documento-vigencia">Vigente desde el {{ fecha }}</p> }
              </div>
              <button type="button" class="documento-cerrar" aria-label="Cerrar" (click)="cerrar.emit()">
                <ion-icon name="close" />
              </button>
            </header>
            <p class="documento-entrada">{{ doc.entrada }}</p>
            @for (seccion of doc.secciones; track seccion.id) {
              <section [attr.aria-labelledby]="'doc-' + seccion.id">
                <h3 [id]="'doc-' + seccion.id">{{ seccion.titulo }}</h3>
                @for (parrafo of seccion.parrafos ?? []; track $index) { <p>{{ parrafo }}</p> }
                @if (seccion.puntos?.length) {
                  <ul>
                    @for (punto of seccion.puntos; track $index) { <li>{{ punto }}</li> }
                  </ul>
                }
                @if (ejemploDe(seccion); as ejemplo) { <p class="documento-ejemplo"><strong>Por ejemplo:</strong> {{ ejemplo }}</p> }
                @if (seccion.enlace; as enlace) {
                  <a class="documento-enlace" [href]="enlace.url" target="_blank" rel="noopener noreferrer">{{ enlace.texto }}</a>
                }
              </section>
            }
            <button type="button" class="navi-btn navi-btn--secondary navi-btn--block" (click)="cerrar.emit()">Entendido</button>
          </article>
        }
      </ng-template>
    </ion-modal>
  `,
})
export class DocumentoSheetComponent {
  readonly documento = input<DocumentoLegible | null>(null);
  readonly cerrar = output<void>();

  /** Solo las políticas traen ejemplo; el manual comparte esta hoja sin él. */
  protected ejemploDe(seccion: object): string | undefined {
    return 'ejemplo' in seccion ? (seccion.ejemplo as string) : undefined;
  }

  protected readonly vigencia = computed(() => {
    const doc = this.documento();
    return doc && 'vigente' in doc ? fechaVigencia(doc.vigente) : null;
  });
}
