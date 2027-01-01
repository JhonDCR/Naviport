import { Component, computed, input } from '@angular/core';
import { Equipment } from './equipos';

/** Milímetros a metros con coma decimal: 5900 → «5,90 m». */
export const meters = (value: number): string => `${(value / 1000).toFixed(2).replace('.', ',')} m`;

/** Escala común de las vistas laterales: el largo interior del de 40 pies ocupa 250 unidades. */
const scale = 250 / 12032;
const ground = 96;
const left = 20;

/**
 * Plano técnico de un contenedor: trazo y cotas amarillas en metros, con los colores de la lámina (`.plate`) que lo contiene.
 * La vista lateral dibuja todos los equipos a la misma escala; la frontal muestra la puerta abierta con su ancho y alto.
 */
@Component({
  selector: 'app-contenedor-plano',
  template: `
    @let item = equipment();
    @if (view() === 'front') {
      <svg viewBox="0 0 440 300" role="img" [attr.aria-label]="frontLabel()">
        <!-- Fondo del interior en perspectiva -->
        <path class="thin" d="M140 64 L188 112 M300 64 L252 112 M140 240 L188 192 M300 240 L252 192" />
        <rect class="thin" x="188" y="112" width="64" height="80" />
        <!-- Marco y abertura -->
        <rect class="frame" x="128" y="50" width="184" height="204" />
        <rect class="line" x="140" y="64" width="160" height="176" />
        <rect class="cast" x="126" y="48" width="8" height="8" /><rect class="cast" x="306" y="48" width="8" height="8" />
        <rect class="cast" x="126" y="248" width="8" height="8" /><rect class="cast" x="306" y="248" width="8" height="8" />
        <!-- Hojas de la puerta abiertas hacia afuera, con barras de cierre -->
        <path class="frame" d="M128 50 L62 72 L62 236 L128 254 Z" />
        <path class="frame" d="M312 50 L378 72 L378 236 L312 254 Z" />
        <path class="line" d="M84 65 V242 M106 58 V248 M356 65 V242 M334 58 V248" />
        <path class="line" d="M80 150 h8 M102 150 h8 M352 150 h8 M330 150 h8" />
        <!-- Cotas -->
        <g class="dim">
          <path d="M140 272 H300 M140 264 V280 M300 264 V280" />
          <path d="M286 64 V240 M278 64 H294 M278 240 H294" />
        </g>
        <g class="dim-label">
          <rect x="190" y="261" width="60" height="22" rx="4" /><text x="220" y="276">{{ door()[0] }}</text>
          <rect x="230" y="141" width="52" height="22" rx="4" /><text x="256" y="156">{{ door()[1] }}</text>
        </g>
        <text class="caption" x="220" y="22">PUERTA ABIERTA · ANCHO × ALTO</text>
        <line class="ground" x1="40" y1="256" x2="400" y2="256" />
      </svg>
    } @else {
      <svg [attr.viewBox]="'0 32 340 ' + (compact() ? 92 : 98)" role="img" [attr.aria-label]="sideLabel()">
        @let w = width(); @let h = height(); @let top = ground - h;
        <line class="ground" x1="8" [attr.y1]="ground + 0.75" x2="332" [attr.y2]="ground + 0.75" />
        @switch (item.access) {
          @case ('plataforma') {
            <rect class="frame" [attr.x]="left" [attr.y]="ground - 8" [attr.width]="w" height="8" />
            <rect class="frame" [attr.x]="left" [attr.y]="top" width="6" [attr.height]="h - 8" />
            <rect class="frame" [attr.x]="left + w - 6" [attr.y]="top" width="6" [attr.height]="h - 8" />
            <path class="thin" [attr.d]="'M' + left + ' ' + (ground - 4) + ' H' + (left + w)" />
            <path class="thin" [attr.d]="'M' + (left + 3) + ' ' + (top + 6) + ' V' + (ground - 10) + ' M' + (left + w - 3) + ' ' + (top + 6) + ' V' + (ground - 10)" />
          }
          @default {
            <rect class="frame" [attr.x]="left" [attr.y]="top" [attr.width]="w" [attr.height]="h"
              [attr.stroke-dasharray]="item.access === 'techo' ? '0 ' + w + ' ' + (w + 2 * h) : null" />
            @if (item.access === 'techo') {
              <path class="line" stroke-dasharray="5 4" [attr.d]="'M' + left + ' ' + top + ' H' + (left + w)" />
            }
            @if (item.family === 'Refrigerado') {
              <path class="thin" [attr.d]="panels()" />
              <rect class="frame" [attr.x]="left + w - 12" [attr.y]="top + 4" width="8" [attr.height]="h - 8" />
              <path class="thin" [attr.d]="grille()" />
            } @else {
              <path class="thin" [attr.d]="ribs()" />
            }
            <path class="line" [attr.d]="'M' + left + ' ' + (top + 3) + ' H' + (left + w) + ' M' + left + ' ' + (ground - 3) + ' H' + (left + w)" />
          }
        }
        <rect class="cast" [attr.x]="left - 1" [attr.y]="ground - 4" width="5" height="5" />
        <rect class="cast" [attr.x]="left + w - 4" [attr.y]="ground - 4" width="5" height="5" />
        @if (item.access !== 'plataforma') {
          <rect class="cast" [attr.x]="left - 1" [attr.y]="top - 1" width="5" height="5" />
          <rect class="cast" [attr.x]="left + w - 4" [attr.y]="top - 1" width="5" height="5" />
        }
        <g class="dim">
          <path [attr.d]="'M' + left + ' ' + (ground + 16) + ' H' + (left + w) + ' M' + left + ' ' + (ground + 10) + ' V' + (ground + 22) + ' M' + (left + w) + ' ' + (ground + 10) + ' V' + (ground + 22)" />
          @if (item.interior[2]) {
            <path [attr.d]="'M' + (left + w + 12) + ' ' + top + ' V' + ground + ' M' + (left + w + 6) + ' ' + top + ' H' + (left + w + 18) + ' M' + (left + w + 6) + ' ' + ground + ' H' + (left + w + 18)" />
          }
        </g>
        <g class="dim-label">
          <rect [attr.x]="left + w / 2 - 28" [attr.y]="ground + 6" width="56" height="20" rx="4" />
          <text [attr.x]="left + w / 2" [attr.y]="ground + 20">{{ length() }}</text>
          @if (item.interior[2]) {
            <rect [attr.x]="left + w + 20" [attr.y]="top + h / 2 - 10" width="52" height="20" rx="4" />
            <text [attr.x]="left + w + 46" [attr.y]="top + h / 2 + 4">{{ tall() }}</text>
          }
        </g>
      </svg>
    }
  `,
  styles: `
    :host { display: block; color: var(--lamina-tinta); }
    svg { display: block; width: 100%; height: auto; overflow: visible; font-family: inherit; }
    .frame, .line, .thin, .ground { fill: none; stroke: currentColor; stroke-linejoin: round; }
    .frame { stroke-width: 1.6; }
    .line { stroke-width: 1; }
    .thin { stroke-width: .6; opacity: .55; }
    .ground { stroke-width: 1; opacity: .35; }
    .cast { fill: currentColor; }
    .dim { fill: none; stroke: var(--lamina-cota); stroke-width: 1.6; }
    .dim-label rect { fill: var(--lamina-etiqueta); stroke: var(--lamina-cota); stroke-width: 1; }
    .dim-label text { fill: var(--lamina-tinta); font-size: 11px; font-weight: 700; text-anchor: middle; font-variant-numeric: tabular-nums; }
    .caption { fill: var(--lamina-suave); font-size: 10px; font-weight: 700; letter-spacing: .08em; text-anchor: middle; }
  `,
})
export class ContenedorPlanoComponent {
  readonly equipment = input.required<Equipment>();
  readonly view = input<'side' | 'front'>('side');
  /** Vista lateral sin el margen inferior extra (por ejemplo, al apilar varias). */
  readonly compact = input(false);
  protected readonly left = left;
  protected readonly ground = ground;

  readonly width = computed(() => Math.round(this.equipment().interior[0] * scale));
  /** Los equipos sin alto interior (plataforma) dibujan sus testeros a la altura de un estándar. */
  readonly height = computed(() => Math.round((this.equipment().interior[2] ?? 2232) * scale));
  readonly length = computed(() => meters(this.equipment().interior[0]));
  readonly tall = computed(() => meters(this.equipment().interior[2] ?? 0));
  readonly door = computed(() => (this.equipment().door ?? [0, 0]).map(meters));

  /** Corrugado vertical del costado, cada 5 unidades. */
  readonly ribs = computed(() => this.stripes(5, 'v'));
  /** Paneles lisos del refrigerado, en franjas horizontales. */
  readonly panels = computed(() => this.stripes(10, 'h'));
  readonly grille = computed(() => {
    const x = left + this.width() - 12;
    const top = ground - this.height();
    return Array.from({ length: Math.floor((this.height() - 12) / 4) }, (_, i) => `M${x + 1.5} ${top + 8 + i * 4} h5`).join(' ');
  });

  readonly sideLabel = computed(() => {
    const item = this.equipment();
    return `Vista lateral de ${item.title}: largo interior ${this.length()}` + (item.interior[2] ? `, alto interior ${this.tall()}` : '');
  });
  readonly frontLabel = computed(() => `Frente de ${this.equipment().title} con la puerta abierta: ancho ${this.door()[0]} y alto ${this.door()[1]}`);

  private stripes(step: number, direction: 'v' | 'h'): string {
    const w = this.width();
    const h = this.height();
    const top = ground - h;
    if (direction === 'v') {
      return Array.from({ length: Math.floor((w - 8) / step) }, (_, i) => `M${left + 4 + i * step} ${top + 5} V${ground - 5}`).join(' ');
    }
    return Array.from({ length: Math.floor((h - 8) / step) }, (_, i) => `M${left + 4} ${top + 6 + i * step} H${left + w - 14}`).join(' ');
  }
}
