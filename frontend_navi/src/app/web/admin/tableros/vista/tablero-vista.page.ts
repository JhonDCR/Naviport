import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ActionButtonComponent } from '../../../shared/ui/action-button.component';
import { map } from 'rxjs';
import { WebSessionService } from '../../../acceso/web-session.service';
import { BoardCornersButtonComponent } from '../../../shared/paneles/board-appearance';
import { BoardFilters, BoardFiltersComponent } from '../../../shared/paneles/board-filters.component';
import { BoardGridComponent } from '../../../shared/paneles/board-grid.component';
import { TimedNotice, WebToastComponent } from '../../../shared/ui/web-toast.component';
import { TableroEstadoComponent } from '../tablero-estado.component';
import { boardStatusLabels, TablerosStore } from '../tableros.store';
import { tripsResource } from '../trips-resource';

/** `/admin/tableros/:id`: tablero en lectura, con filtros y pantalla completa. */
@Component({
  selector: 'app-tablero-vista-page',
  imports: [ActionButtonComponent, RouterLink, BoardCornersButtonComponent, BoardFiltersComponent, BoardGridComponent, TableroEstadoComponent, WebToastComponent],
  templateUrl: './tablero-vista.page.html',
  styleUrl: './tablero-vista.page.scss',
})
export class TableroVistaPage {
  private readonly route = inject(ActivatedRoute);
  private readonly sessions = inject(WebSessionService);
  private readonly presentation = viewChild<ElementRef<HTMLElement>>('presentation');

  readonly store = inject(TablerosStore);
  readonly data = tripsResource();
  readonly boardId = toSignal(this.route.paramMap.pipe(map(params => params.get('id') ?? '')), { initialValue: '' });
  readonly board = computed(() => this.store.board(this.boardId()));
  readonly status = computed(() => {
    const board = this.board();
    return board ? this.store.status(board) : 'draft';
  });
  readonly statusLabels = boardStatusLabels;
  readonly filters = new BoardFilters();
  readonly notice = new TimedNotice();
  readonly presenting = signal(false);
  readonly exporting = signal(false);
  private readonly grid = viewChild(BoardGridComponent);

  constructor() {
    effect(() => {
      this.sessions.session();
      this.store.ensureLoaded();
    });
  }

  async downloadPdf(name: string): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      await this.grid()?.downloadPdf(name);
      this.notice.show('PDF descargado.');
    } catch {
      this.notice.show('No pudimos generar el PDF. Inténtalo de nuevo.');
    } finally {
      this.exporting.set(false);
    }
  }

  async toggleFullscreen(): Promise<void> {
    const element = this.presentation()?.nativeElement;
    if (!element) return;
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      this.notice.show('El navegador no permite pantalla completa.');
    }
  }

  /** Esc sale de pantalla completa sin abandonar el tablero. */
  @HostListener('document:fullscreenchange')
  syncFullscreen(): void {
    this.presenting.set(!!document.fullscreenElement && document.fullscreenElement === this.presentation()?.nativeElement);
  }
}
