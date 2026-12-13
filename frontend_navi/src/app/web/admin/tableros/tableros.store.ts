import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardApiError, loadDrafts, publishDraft, saveDrafts, type Publication } from '../../shared/paneles/board-api';
import { createBoard, type Board, type BoardLayout, type BoardTemplate, type BoardWidget } from '../../shared/paneles/board-layout';

type SaveState = 'saved' | 'pending' | 'saving' | 'error';
export type BoardStatus = 'draft' | 'published' | 'changed';

export const boardStatusLabels: Record<BoardStatus, string> = {
  draft: 'Borrador',
  published: 'Publicado',
  changed: 'Cambios sin publicar',
};

const autosaveMs = 850;
const messages = {
  load: 'No se pudieron cargar los tableros.',
  save: 'No se pudieron guardar los cambios.',
  lastBoard: 'Debe quedar al menos un tablero.',
} as const;

/** JSON con claves ordenadas: compara tableros sin depender del orden de propiedades. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
}

/**
 * Estado de los tableros del administrador. Vive en `root` para que la lista y el editor compartan
 * los borradores sin recargarlos; se reinicia al cambiar de cuenta.
 *
 * - Cambios de visualizaciones: se aplican al instante y se guardan con autoguardado (850 ms).
 * - Crear, duplicar, renombrar y eliminar: se guardan antes de reflejarse; si fallan no cambian nada.
 * - Solo hay una escritura en curso; `flush()` espera hasta que el servidor tenga la última versión.
 */
@Injectable({ providedIn: 'root' })
export class TablerosStore {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private owner = '';
  private loading?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  private writing?: Promise<void>;
  private version = 0;
  private savedVersion = 0;

  readonly layout = signal<BoardLayout | null>(null);
  readonly loadError = signal('');
  readonly saveState = signal<SaveState>('saved');
  /** Textos heredados que se quitaron al cargar; se guardan sin ellos para que el servidor acepte los cambios. */
  readonly removedTexts = signal(0);
  readonly publications = signal<ReadonlyMap<string, Publication>>(new Map());
  readonly boards = computed(() => this.layout()?.boards ?? []);

  private get token(): string {
    return this.sessions.session()?.accessToken ?? '';
  }

  /** Carga los borradores de la cuenta activa una sola vez; vuelve a cargar si cambió la cuenta o tras un error. */
  ensureLoaded(): void {
    const user = this.sessions.session()?.usuario;
    const owner = user?.rol === 'admin' ? user.id || user.correo : '';
    if (owner === this.owner && (this.layout() || this.loading)) return;
    this.reset(owner);
    if (owner) void this.load();
  }

  reload(): void {
    this.reset(this.owner);
    if (this.owner) void this.load();
  }

  board(id: string): Board | undefined {
    return this.boards().find(board => board.id === id);
  }

  status(board: Board): BoardStatus {
    const publication = this.publications().get(board.id);
    if (!publication) return 'draft';
    return canonical({ name: board.name, widgets: board.widgets })
      === canonical({ name: publication.board.name, widgets: publication.board.widgets }) ? 'published' : 'changed';
  }

  async create(name: string, template: BoardTemplate): Promise<Board> {
    const board = createBoard(template, name.trim());
    await this.commitNow(layout => ({ boards: [...layout.boards, board], active: board.id }));
    return board;
  }

  async duplicate(source: Board, name: string): Promise<Board> {
    const board: Board = {
      ...source, id: crypto.randomUUID(), name: name.trim(),
      widgets: source.widgets.map(widget => ({ ...widget, id: crypto.randomUUID() })),
    };
    await this.commitNow(layout => ({ ...layout, boards: [...layout.boards, board] }));
    return board;
  }

  async rename(id: string, name: string): Promise<void> {
    await this.commitNow(layout => ({
      ...layout, boards: layout.boards.map(board => board.id === id ? { ...board, name: name.trim() } : board),
    }));
  }

  /** El backend exige al menos un tablero, así que la lista y el editor aplican la misma regla. */
  canRemove(): boolean {
    return this.boards().length > 1;
  }

  async remove(id: string): Promise<void> {
    if (!this.canRemove()) throw new Error(messages.lastBoard);
    await this.commitNow(layout => {
      const boards = layout.boards.filter(board => board.id !== id);
      return { boards, active: boards.some(board => board.id === layout.active) ? layout.active : boards[0].id };
    });
    this.publications.update(current => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }

  /** Cambio de visualizaciones con autoguardado diferido. */
  setWidgets(id: string, widgets: BoardWidget[]): void {
    const layout = this.layout();
    if (!layout) return;
    this.layout.set({ ...layout, boards: layout.boards.map(board => board.id === id ? { ...board, widgets } : board) });
    this.version++;
    this.saveState.set('pending');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), autosaveMs);
  }

  /** Guarda lo pendiente. Devuelve `false` si el servidor rechazó la última escritura. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    while (this.savedVersion < this.version) {
      this.writing ??= this.write().finally(() => { this.writing = undefined; });
      await this.writing;
      if (this.saveState() === 'error') return false;
    }
    return true;
  }

  /** Guarda y publica la versión actual para un gerente (ID y correo) o para todos (`*`). */
  async publish(board: Board, recipient: { id: string; email: string }): Promise<void> {
    if (!(await this.flush())) throw new Error(messages.save);
    const current = this.board(board.id) ?? board;
    try {
      await publishDraft(this.token, board.id, recipient.email);
    } catch (error) {
      throw this.handle(error, 'No se pudo publicar el tablero.');
    }
    this.publications.update(map => new Map(map).set(board.id, { board: structuredClone(current), recipient: recipient.id }));
  }

  private reset(owner: string): void {
    this.loading?.abort();
    this.loading = undefined;
    clearTimeout(this.timer);
    this.owner = owner;
    this.layout.set(null);
    this.loadError.set('');
    this.removedTexts.set(0);
    this.publications.set(new Map());
    this.saveState.set('saved');
    this.version = this.savedVersion = 0;
  }

  private async load(): Promise<void> {
    const controller = new AbortController();
    this.loading = controller;
    try {
      const workspace = await loadDrafts(this.token, controller.signal);
      if (controller.signal.aborted) return;
      this.layout.set(workspace.layout);
      this.publications.set(new Map(workspace.publications.map(item => [item.board.id, item])));
      if (workspace.removedTexts) {
        this.removedTexts.set(workspace.removedTexts);
        this.version++;
        void this.flush();
      }
    } catch (error) {
      if (!controller.signal.aborted) this.loadError.set(this.handle(error, messages.load).message);
    } finally {
      if (this.loading === controller) this.loading = undefined;
    }
  }

  /** Aplica un cambio estructural solo después de que el servidor lo acepta. */
  private async commitNow(change: (layout: BoardLayout) => BoardLayout): Promise<void> {
    if (!(await this.flush())) throw new Error(messages.save);
    const next = change(this.layout() ?? { boards: [], active: '' });
    this.saveState.set('saving');
    try {
      await saveDrafts(this.token, next);
    } catch (error) {
      this.saveState.set('saved');
      throw this.handle(error, messages.save);
    }
    this.layout.set(next);
    this.saveState.set('saved');
  }

  private async write(): Promise<void> {
    const layout = this.layout();
    const version = this.version;
    if (!layout) return;
    this.saveState.set('saving');
    try {
      await saveDrafts(this.token, layout);
      this.savedVersion = Math.max(this.savedVersion, version);
      this.saveState.set(this.savedVersion === this.version ? 'saved' : 'pending');
    } catch (error) {
      this.handle(error, messages.save);
      this.saveState.set('error');
    }
  }

  /** Normaliza el error y, si la sesión expiró, la cierra y vuelve al acceso. */
  private handle(error: unknown, fallback: string): Error {
    if (error instanceof BoardApiError && error.status === 401) {
      if (this.sessions.expire(this.token)) {
        void this.router.navigate(['/servicios'], { queryParams: { acceso: 'login', destino: this.router.url }, replaceUrl: true });
      }
      return new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
    }
    return new Error(error instanceof BoardApiError && error.status !== 0 ? error.message : fallback);
  }
}
