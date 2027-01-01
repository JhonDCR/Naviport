import { Component, ElementRef, HostListener, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { ellipsisHorizontal } from 'ionicons/icons';
import { BoardPreviewComponent } from '../../../shared/paneles/board-preview.component';
import { WebSessionService } from '../../../acceso/web-session.service';
import { normalized } from '../../../shared/paneles/board-data';
import type { Board } from '../../../shared/paneles/board-layout';
import { WebSkeletonComponent } from '../../../shared/ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../../../shared/ui/web-toast.component';
import { TableroNombreDialogComponent } from './tablero-nombre-dialog.component';
import { boardStatusLabels, TablerosStore, type BoardStatus } from '../tableros.store';
import { DialogCloseComponent } from '../../../shared/ui/dialog-close.component';

/** `/admin/tableros`: gestor de tableros en tarjetas con estado de publicación y acciones ver, editar y eliminar. */
@Component({
  selector: 'app-tableros-lista-page',
  imports: [BoardPreviewComponent, IonIcon, DialogCloseComponent, RouterLink, TableroNombreDialogComponent, WebSkeletonComponent, WebToastComponent],
  templateUrl: './tableros-lista.page.html',
  styleUrl: './tableros-lista.page.scss',
})
export class TablerosListaPage {
  private readonly router = inject(Router);
  private readonly sessions = inject(WebSessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly nameDialog = viewChild.required(TableroNombreDialogComponent);
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');

  readonly store = inject(TablerosStore);
  readonly statusLabels = boardStatusLabels;
  readonly icons = { ellipsisHorizontal };
  readonly notice = new TimedNotice();
  readonly query = signal('');
  /** Filtro por estado de publicación; `all` muestra todos. */
  readonly statusFilter = signal<'all' | BoardStatus>('all');
  readonly statusOptions = computed(() => {
    const boards = this.store.boards();
    const count = (status: BoardStatus) => boards.filter(board => this.store.status(board) === status).length;
    return [
      { value: 'all' as const, label: 'Todos', count: boards.length },
      { value: 'published' as const, label: 'Publicados', count: count('published') },
      { value: 'changed' as const, label: 'Con cambios', count: count('changed') },
      { value: 'draft' as const, label: 'Borradores', count: count('draft') },
    ].filter(option => option.value === 'all' || option.count > 0);
  });
  readonly openMenu = signal<string | null>(null);
  readonly pendingDelete = signal<Board | null>(null);
  readonly deleteBusy = signal(false);
  readonly deleteError = signal('');
  readonly rows = computed(() => {
    const query = normalized(this.query());
    const status = this.statusFilter();
    return this.store.boards().filter(board => (!query || normalized(board.name).includes(query))
      && (status === 'all' || this.store.status(board) === status));
  });

  constructor() {
    effect(() => {
      this.sessions.session();
      this.store.ensureLoaded();
    });
    // `?accion=nuevo` (desde Inicio) abre «Nuevo tablero» en cuanto hay tableros cargados.
    const route = inject(ActivatedRoute);
    effect(() => {
      if (!this.store.layout() || route.snapshot.queryParamMap.get('accion') !== 'nuevo') return;
      untracked(() => {
        void this.router.navigate([], { relativeTo: route, queryParams: { accion: null }, replaceUrl: true });
        this.create();
      });
    });
  }

  @HostListener('document:click', ['$event'])
  closeMenus(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('.row-menu')) this.openMenu.set(null);
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    const id = this.openMenu();
    if (!id) return;
    this.openMenu.set(null);
    this.host.nativeElement.querySelector<HTMLElement>(`[data-menu="${id}"]`)?.focus();
  }

  clearFilters(): void {
    this.query.set('');
    this.statusFilter.set('all');
  }

  toggleMenu(id: string): void {
    this.openMenu.update(current => current === id ? null : id);
  }

  create(): void {
    this.nameDialog().open({
      mode: 'new', name: '', boards: this.store.boards(),
      submit: async ({ name, template }) => {
        const board = await this.store.create(name, template);
        this.notice.show(`Tablero «${board.name}» creado.`);
        void this.router.navigate(['/admin/tableros', board.id, 'editar']);
      },
    });
  }

  duplicate(board: Board): void {
    this.openMenu.set(null);
    this.nameDialog().open({
      mode: 'duplicate', name: `${board.name.slice(0, 55)} (copia)`, boards: this.store.boards(),
      submit: async ({ name }) => {
        await this.store.duplicate(board, name);
        this.notice.show(`Se creó «${name}».`);
      },
    });
  }

  rename(board: Board): void {
    this.openMenu.set(null);
    this.nameDialog().open({
      mode: 'rename', name: board.name, boards: this.store.boards(), exceptId: board.id,
      submit: async ({ name }) => {
        await this.store.rename(board.id, name);
        this.notice.show('Nombre actualizado.');
      },
    });
  }

  askDelete(board: Board): void {
    this.openMenu.set(null);
    this.deleteError.set('');
    this.pendingDelete.set(board);
    this.deleteDialog().nativeElement.showModal();
  }

  async confirmDelete(): Promise<void> {
    const board = this.pendingDelete();
    if (!board || this.deleteBusy()) return;
    this.deleteBusy.set(true);
    try {
      await this.store.remove(board.id);
      this.deleteDialog().nativeElement.close();
      this.notice.show(`Tablero «${board.name}» eliminado.`);
    } catch (error) {
      this.deleteError.set(error instanceof Error ? error.message : 'No pudimos eliminar el tablero.');
    } finally {
      this.deleteBusy.set(false);
    }
  }
}
