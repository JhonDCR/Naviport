import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { downloadFile, type DownloadableFile } from '../ui/download-file';
import { DialogCloseComponent } from '../ui/dialog-close.component';

@Component({
  selector: 'app-report-preview',
  imports: [DialogCloseComponent],
  template: `
    <dialog #dialog class="report-preview" aria-labelledby="report-preview-title" (close)="onClose()">
      <header>
        <h2 id="report-preview-title">Vista previa del PDF</h2>
        <div>
          <button type="button" class="g-button g-button-secondary" (click)="print()">Imprimir</button>
          <button type="button" class="g-button" (click)="download()">Descargar PDF</button>
          <app-dialog-close inline outside />
        </div>
      </header>
      @if (preview(); as document) {
        <iframe #frame [src]="document" title="Reporte operativo de NaviPort"></iframe>
      }
    </dialog>
  `,
  styles: `
    .report-preview {
      box-sizing: border-box;
      width: min(960px, calc(100% - 24px)); height: min(820px, calc(100dvh - 24px));
      max-width: none; max-height: none; padding: 0; overflow: hidden;
      border: 1px solid var(--web-line); border-radius: 16px;
      background: var(--g-white); color: var(--g-ink); box-shadow: var(--web-overlay-shadow);
    }
    .report-preview[open] { display: grid; grid-template-rows: auto minmax(0, 1fr); }
    .report-preview::backdrop { background: rgb(7 14 24 / 68%); }
    header, header div { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
    header { justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--web-line); }
    h2 { margin: 0; font-size: var(--web-subheading); }
    iframe { width: 100%; height: 100%; border: 0; }
  `,
})
export class ReportPreviewComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private document: DownloadableFile | null = null;
  private objectUrl: string | null = null;
  readonly preview = signal<SafeResourceUrl | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release());
  }

  open(file: DownloadableFile): void {
    this.release();
    this.document = file;
    this.objectUrl = URL.createObjectURL(file.blob);
    this.preview.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  /** Imprime el PDF tal como se ve; si el visor no lo permite, lo abre en una pestaña para imprimirlo allí. */
  print(): void {
    try {
      const view = this.frame()?.nativeElement.contentWindow;
      if (!view) throw new Error('Sin visor');
      view.focus();
      view.print();
    } catch {
      if (this.objectUrl) window.open(this.objectUrl, '_blank', 'noopener');
    }
  }

  download(): void {
    if (this.document) downloadFile(this.document);
  }

  onClose(): void {
    if (!this.dialog().nativeElement.open) this.release();
  }

  private release(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    this.document = null;
    this.preview.set(null);
  }
}
