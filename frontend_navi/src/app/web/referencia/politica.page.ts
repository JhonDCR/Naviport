import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { documentTextOutline, lockClosedOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { fechaVigencia, ORDEN_POLITICAS, POLITICAS, type IdPolitica } from '../../core/contenido/politicas';
import { WebFrameComponent } from './web-frame.component';

const RUTAS: Record<IdPolitica, string> = { privacidad: '/privacidad', terminos: '/terminos', seguridad: '/seguridad' };
const ICONOS = [shieldCheckmarkOutline, documentTextOutline, lockClosedOutline];

/**
 * Políticas públicas (privacidad, términos, seguridad): resumen en tres puntos, índice fijo en escritorio
 * y secciones numeradas. El texto sale de `core/contenido/politicas.ts`, el mismo que lee la app móvil.
 */
@Component({
  selector: 'app-politica',
  imports: [IonIcon, RouterLink, WebFrameComponent],
  styleUrl: './politica.page.scss',
  template: `
    <app-web-frame>
      <header class="page-hero">
        <div>
          <nav class="otras" aria-label="Documentos">
            @for (otra of otras; track otra.id) {
              <a [routerLink]="otra.ruta" [attr.aria-current]="otra.id === politica().id ? 'page' : null">{{ otra.titulo }}</a>
            }
          </nav>
          <h1>{{ politica().titulo }}</h1>
          <p class="page-lead">{{ politica().entrada }}</p>
          <p class="vigencia">Vigente desde el {{ vigencia() }}. Se lee en {{ minutos() }} minutos.</p>
        </div>
      </header>

      <section class="block summary" aria-labelledby="policy-summary">
        <h2 id="policy-summary" class="visually-hidden">En resumen</h2>
        <ul role="list">
          @for (point of politica().resumen; track point.titulo; let i = $index) {
            <li><ion-icon [icon]="iconos[i % iconos.length]" aria-hidden="true" /><span><strong>{{ point.titulo }} </strong>{{ point.texto }}</span></li>
          }
        </ul>
      </section>

      @if (politica().tabla; as tabla) {
        <section class="block vistazo" aria-labelledby="policy-table">
          <h2 id="policy-table">{{ tabla.titulo }}</h2>
          <div class="tabla" role="table" aria-labelledby="policy-table">
            <div class="fila titulos" role="row">@for (columna of tabla.columnas; track columna) { <span role="columnheader">{{ columna }}</span> }</div>
            @for (fila of tabla.filas; track fila[0]) {
              <div class="fila" role="row">
                @for (celda of fila; track $index; let i = $index) { <span role="cell"><b class="solo-movil">{{ tabla.columnas[i] }}</b>{{ celda }}</span> }
              </div>
            }
          </div>
        </section>
      }

      <div class="block policy">
        <nav class="toc" aria-label="Contenido">
          <span>En esta página</span>
          <ol role="list">
            @for (section of politica().secciones; track section.id) {
              <li><a [href]="'#' + section.id" (click)="go($event, section.id)">{{ section.titulo }}</a></li>
            }
          </ol>
        </nav>

        <div class="policy-sections">
          @for (section of politica().secciones; track section.id; let i = $index) {
            <section [id]="section.id" [attr.aria-labelledby]="section.id + '-title'">
              <h2 [id]="section.id + '-title'"><span>{{ numero(i) }}</span>{{ section.titulo }}</h2>
              @for (parrafo of section.parrafos ?? []; track $index) { <p>{{ parrafo }}</p> }
              @if (section.puntos?.length) {
                <ul class="facts">
                  @for (punto of section.puntos; track $index) { <li>{{ punto }}</li> }
                </ul>
              }
              @if (section.ejemplo) { <p class="ejemplo"><strong>Por ejemplo</strong>{{ section.ejemplo }}</p> }
              @if (section.enlace; as enlace) {
                <a class="law" [href]="enlace.url" target="_blank" rel="noopener noreferrer">{{ enlace.texto }}</a>
              }
            </section>
          }
        </div>
      </div>
    </app-web-frame>
  `,
})
export class PoliticaPage {
  private readonly route = inject(ActivatedRoute);
  readonly iconos = ICONOS;
  readonly otras = ORDEN_POLITICAS.map(id => ({ id, titulo: POLITICAS[id].titulo, ruta: RUTAS[id] }));
  readonly politica = computed(() => POLITICAS[(this.route.snapshot.data['politica'] as IdPolitica | undefined) ?? 'privacidad']);
  readonly vigencia = computed(() => fechaVigencia(this.politica().vigente));

  /** Lectura a unas 200 palabras por minuto. */
  readonly minutos = computed(() => {
    const { secciones, resumen, tabla } = this.politica();
    return Math.max(1, Math.round(JSON.stringify([secciones, resumen, tabla ?? '']).split(/\s+/).length / 200));
  });

  numero(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }

  /** Los anclajes no funcionan dentro de ion-content: desplaza la sección a la vista y mueve el foco a su título. */
  go(event: Event, id: string): void {
    event.preventDefault();
    const target = document.getElementById(id);
    target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    const heading = target?.querySelector<HTMLElement>('h2');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
}
