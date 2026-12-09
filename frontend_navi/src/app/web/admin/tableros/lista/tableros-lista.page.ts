import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ActionButtonComponent } from '../../../shared/ui/action-button.component';
import { WebSessionService } from '../../../acceso/web-session.service';
import { normalized } from '../../../shared/paneles/board-data';
import type { Board } from '../../../shared/paneles/board-layout';
import { WebSkeletonComponent } from '../../../shared/ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../../../shared/ui/web-toast.component';
import { TableroNombreDialogComponent } from './tablero-nombre-dialog.component';
import { boardStatusLabels, TablerosStore } from '../tableros.store';
import { DialogCloseComponent } from '../../../shared/ui/dialog-close.component';

/** `/admin/tableros`: gestor de tableros en tarjetas con estado de publicación y acciones ver, editar y eliminar. */
@Component({
  selector: 'app-tableros-lista-page',
  imports: [ActionButtonComponent, DialogCloseComponent, RouterLink, TableroNombreDialogComponent, WebSkeletonComponent, WebToastComponent],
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
  readonly notice = new TimedNotice();
  readonly query = signal('');
  readonly openMenu = signal<string | null>(null);
  readonly pendingDelete = signal<Board | null>(null);
  readonly deleteBusy = signal(false);
  readonly deleteError = signal('');
  readonly rows = computed(() => {
    const query = normalized(this.query());
    return this.store.boards().filter(board => !query || normalized(board.name).includes(query));
  });

  constructor() {
    effect(() => {
      this.sessions.session();
      this.store.ensureLoaded();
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
      this.deleteError.set(error instanceof Error ? error.message : 'No se pudo eliminar el tablero.');
    } finally {
      this.deleteBusy.set(false);
    }
  }
}
