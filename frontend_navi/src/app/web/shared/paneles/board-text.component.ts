import { Component, input, output } from '@angular/core';
import type { PublishedText } from './published-text';

export type TextFormat = Pick<PublishedText, 'color' | 'background' | 'fontSize' | 'maxWidthPx' | 'minHeightPx' | 'align'>;

@Component({
  selector: 'app-board-text',
  template: `
    <div class="surface" [style.color]="format()?.color" [style.background]="format()?.background"
      [style.--text-size]="format()?.fontSize ? format()!.fontSize + 'px' : null"
      [style.width.px]="format()?.maxWidthPx" [style.min-height.px]="format()?.minHeightPx"
      [style.text-align]="format()?.align">
      <p [attr.data-text]="variant()" [class.mirror]="editing()" [attr.aria-hidden]="editing() || null">{{ content() || (editing() ? 'Escribe aquí…' : '') }}{{ content().endsWith('\\n') ? '\u200b' : '' }}</p>
      @if (editing()) {
        <textarea aria-label="Contenido del texto" [attr.data-text]="variant()" placeholder="Escribe aquí…"
          #field [value]="content()" (input)="changed.emit(field.value)"></textarea>
      }
    </div>`,
  styleUrl: './_board-text.scss',
})
export class BoardTextComponent {
  readonly content = input.required<string>();
  readonly variant = input.required<PublishedText['style']>();
  readonly format = input<TextFormat>();
  readonly editing = input(false);
  readonly changed = output<string>();
}
