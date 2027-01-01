import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { chevronDownOutline } from 'ionicons/icons';

/** Botón que despliega acciones. Se cierra al elegir una, con Esc o al pulsar fuera. */
@Component({
  selector: 'app-menu',
  imports: [IonIcon],
  template: `
    <details #menu (keydown.escape)="close(true)">
      <summary #button class="g-button" [class.g-button-secondary]="secondary()" (click)="fromStart.set(button.getBoundingClientRect().right < listWidth + 8)">{{ label() }} <ion-icon [icon]="icon" aria-hidden="true" /></summary>
      <div class="options" [class.from-start]="fromStart()" [style.min-width.px]="listWidth" (click)="onChoose($event)"><ng-content /></div>
    </details>
  `,
  styles: `
    :host { position: relative; display: inline-block; }
    summary { list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary ion-icon { font-size: 1rem; transition: rotate var(--web-motion) ease-out; }
    details[open] summary ion-icon { rotate: 180deg; }
    .options { position: absolute; z-index: 8; inset: calc(100% + 6px) 0 auto auto; display: grid; padding: 6px; border: 1px solid var(--g-line); border-radius: var(--web-card-radius); background: var(--g-white); color: var(--g-ink); box-shadow: var(--web-overlay-shadow); }
    :host ::ng-deep .options > button {
      display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 8px 12px; border: 0; border-radius: var(--web-control-radius); background: none; color: inherit; font: inherit; font-size: .86rem; text-align: start; white-space: nowrap; cursor: pointer; transition: background-color var(--web-motion) ease-out;
    }
    :host ::ng-deep .options > button:hover:not(:disabled) { background: color-mix(in srgb, var(--g-ink) 7%, transparent); }
    :host ::ng-deep .options > button:disabled { opacity: .5; cursor: default; }
    :host ::ng-deep .options ion-icon { flex: none; color: var(--g-muted); font-size: 1.1rem; }
    @media (prefers-reduced-motion: no-preference) {
      .options { animation: menu-in 140ms ease-out; }
      @keyframes menu-in { from { opacity: 0; transform: translateY(-4px); } }
    }
    @media (prefers-reduced-motion: reduce) { summary ion-icon { transition: none; } }
    .options.from-start { inset-inline: 0 auto; }
  `,
  host: { '(document:click)': 'onOutside($event)' },
})
export class MenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly menu = viewChild.required<ElementRef<HTMLDetailsElement>>('menu');
  readonly label = input.required<string>();
  readonly secondary = input(false);
  readonly icon = chevronDownOutline;
  readonly listWidth = 220;
  /** La lista se alinea a la derecha del botón; si ahí no cabe, desde su izquierda. */
  readonly fromStart = signal(false);

  close(focus = false): void {
    const menu = this.menu().nativeElement;
    menu.open = false;
    if (focus) menu.querySelector('summary')?.focus();
  }

  onChoose(event: MouseEvent): void {
    if ((event.target as Element).closest('button, a')) this.close();
  }

  onOutside(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
