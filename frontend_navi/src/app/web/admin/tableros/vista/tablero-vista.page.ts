import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowBackOutline, chevronBack, chevronForward, contractOutline, downloadOutline, expandOutline, funnelOutline } from 'ionicons/icons';
import { map } from 'rxjs';
import { WebSessionService } from '../../../acceso/web-session.service';
import { BoardFilters, BoardFiltersComponent } from '../../../shared/paneles/board-filters.component';
import type { Board } from '../../../shared/paneles/board-layout';
import { BoardGridComponent } from '../../../shared/paneles/board-grid.component';
import { TimedNotice, WebToastComponent } from '../../../shared/ui/web-toast.component';
import { TableroEstadoComponent } from '../tablero-estado.component';
import { boardStatusLabels, TablerosStore } from '../tableros.store';
import { tripsResource } from '../trips-resource';

/** `/admin/tableros/:id`: tablero en lectura, con filtros y pantalla completa. */
@Component({
  selector: 'app-tablero-vista-page',
  imports: [IonIcon, RouterLink, BoardFiltersComponent, BoardGridComponent, TableroEstadoComponent, WebToastComponent],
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
  readonly icons = { arrowBackOutline, chevronBack, chevronForward, contractOutline, downloadOutline, expandOutline, funnelOutline };
  readonly filters = new BoardFilters();
  /** En el teléfono los filtros se despliegan a pedido. */
  readonly filtersOpen = signal(false);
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

  /** Tablero contiguo, en círculo; `null` si es el único. */
  sibling(step: 1 | -1): Board | null {
    const boards = this.store.boards();
    if (boards.length < 2) return null;
    return boards[(boards.findIndex(board => board.id === this.boardId()) + step + boards.length) % boards.length];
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
