import { Component, ElementRef, computed, signal, viewChild } from '@angular/core';
import { boardNameError, maxBoardNameLength, templateLabels, type Board, type BoardTemplate } from '../../../shared/paneles/board-layout';
import { DialogCloseComponent } from '../../../shared/ui/dialog-close.component';

type NameDialogMode = 'new' | 'duplicate' | 'rename';
interface NameDialogResult { name: string; template: BoardTemplate }
interface NameDialogConfig {
  mode: NameDialogMode;
  name: string;
  boards: readonly Board[];
  exceptId?: string;
  submit: (result: NameDialogResult) => Promise<void>;
}

const titles: Record<NameDialogMode, string> = { new: 'Nuevo tablero', duplicate: 'Duplicar tablero', rename: 'Renombrar tablero' };
const actions: Record<NameDialogMode, string> = { new: 'Crear tablero', duplicate: 'Crear copia', rename: 'Guardar nombre' };

/** Diálogo para nombrar un tablero. Valida antes de confirmar y muestra el error del servidor junto al campo. */
@Component({
  selector: 'app-tablero-nombre-dialog',
  imports: [DialogCloseComponent],
  template: `
    <dialog #dialog class="web-dialog" aria-labelledby="name-dialog-title" (cancel)="busy() ? $event.preventDefault() : undefined" (close)="config.set(null)">
      <app-dialog-close />
      @if (config(); as current) {
        <form method="dialog" (submit)="$event.preventDefault(); confirm()">
          <h2 id="name-dialog-title">{{ titles[current.mode] }}</h2>
          <label class="g-control">Nombre
            <input #nameInput type="text" required [attr.maxlength]="maxLength" [value]="name()" autocomplete="off"
              [attr.aria-invalid]="touched() && !!error()" aria-describedby="name-dialog-error"
              (input)="name.set(nameInput.value); submitError.set('')" (blur)="touched.set(true)">
          </label>
          @if (current.mode === 'new') {
            <label class="g-control">Plantilla
              <select #templateInput (change)="setTemplate(templateInput.value)">
                @for (item of templates; track item.key) {
                  <option [value]="item.key" [selected]="item.key === template()">{{ item.label }}</option>
                }
              </select>
            </label>
          }
          <p id="name-dialog-error" class="field-error" role="alert">{{ (touched() && error()) || submitError() }}</p>
          <footer>
            <button type="button" class="g-button g-button-secondary" [disabled]="busy()" (click)="dialog.close()">Descartar</button>
            <button type="submit" class="g-button" [disabled]="busy() || !!error()">{{ busy() ? 'Guardando…' : actions[current.mode] }}</button>
          </footer>
        </form>
      }
    </dialog>`,
})
export class TableroNombreDialogComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly titles = titles;
  readonly actions = actions;
  readonly maxLength = maxBoardNameLength;
  readonly templates = (Object.keys(templateLabels) as BoardTemplate[]).map(key => ({ key, label: templateLabels[key] }));
  readonly config = signal<NameDialogConfig | null>(null);
  readonly name = signal('');
  readonly template = signal<BoardTemplate>('empty');
  readonly touched = signal(false);
  readonly busy = signal(false);
  readonly submitError = signal('');
  readonly error = computed(() => {
    const config = this.config();
    return config ? boardNameError(this.name(), config.boards, config.exceptId) : '';
  });

  open(config: NameDialogConfig): void {
    this.config.set(config);
    this.name.set(config.name);
    this.template.set('empty');
    this.touched.set(!!config.name);
    this.submitError.set('');
    this.dialog().nativeElement.showModal();
  }

  setTemplate(value: string): void {
    const template = this.templates.find(item => item.key === value)?.key;
    if (template) this.template.set(template);
  }

  async confirm(): Promise<void> {
    const config = this.config();
    this.touched.set(true);
    if (!config || this.error() || this.busy()) return;
    this.busy.set(true);
    try {
      await config.submit({ name: this.name().trim(), template: this.template() });
      this.dialog().nativeElement.close();
    } catch (error) {
      this.submitError.set(error instanceof Error ? error.message : 'No pudimos guardar el nombre. Vuelve a intentarlo.');
    } finally {
      this.busy.set(false);
    }
  }
}
