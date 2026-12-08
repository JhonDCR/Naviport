import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { barChartOutline, createOutline, expandOutline, eyeOutline, gridOutline, mapOutline, pieChartOutline, pulseOutline, trashOutline } from 'ionicons/icons';
import { webRequest } from '../../shared/api/web-api';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../../shared/paneles/board-date-filter.component';
import { BoardWidgetComponent } from '../../shared/paneles/board-widget.component';
import { tripRoute, tripStatusLabels, type Trip } from '../../shared/paneles/board-data';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { BoardEditorComponent } from './board-editor.component';
import { loadDrafts, publishDraft, saveDrafts } from '../../shared/paneles/board-api';
import { legacyPublications } from '../../shared/paneles/board-publication';
import { createBoard, kindLabels, readLayout, type Board, type BoardLayout, type WidgetKind } from '../../shared/paneles/board-layout';

const PANEL_MESSAGES = {
  loadFailed: 'No se pudieron cargar los viajes. Intenta actualizar de nuevo.',
  forbidden: 'Tu cuenta no tiene permiso para consultar los viajes.',
  invalidResponse: 'La respuesta de viajes no tiene el formato esperado.',
  expiredSession: '/servicios?acceso=login',
} as const;

const tripStates: Trip['estado'][] = ['en_ruta', 'programado', 'finalizado', 'retrasado'];
const updatedAtFormat = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTripList(value: unknown): value is Trip[] {
  return Array.isArray(value) && value.every((item) =>
    isRecord(item)
    && typeof item['codigo'] === 'string'
    && tripStates.some((state) => state === item['estado']),
  );
}

@Component({
  selector: 'app-constructor-paneles',
  host: { '[class.expanded]': 'fullscreenBoard()' },
  templateUrl: './constructor-paneles.page.html',
  styleUrl: './constructor-paneles.page.scss',
  imports: [BoardDateFilterComponent, BoardEditorComponent, BoardWidgetComponent, WebSkeletonComponent, IonIcon],
})
export class ConstructorPanelesPage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly editor = viewChild(BoardEditorComponent);
  private managerScroll = 0;
  private managerFocus?: HTMLElement;
  private returning = false;
  private readonly reloadRequest = signal(0);

  readonly account = computed(() => {
    const account = this.sessions.session();
    return account?.usuario.rol === 'admin' ? account : null;
  });
  readonly trips = signal<Trip[]>([]);
  readonly selectedStates = signal<Trip['estado'][]>([...tripStates]);
  readonly dateRange = signal<BoardDateRange>({ from: '', to: '' });
  readonly invalidDateRange = computed(() => invalidBoardRange(this.dateRange()));
  readonly updatedAt = signal('');
  readonly crossFilter = signal<{ label: string; codes: string[] } | null>(null);
  readonly routeFilter = signal('');
  readonly routes = computed(() => [...new Set(this.trips().map(tripRoute))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly filteredTrips = computed(() => {
    const stateSet = new Set(this.selectedStates());
    const selectedCodes = this.crossFilter()?.codes;
    const route = this.routeFilter();
    return this.trips().filter(trip =>
      stateSet.has(trip.estado) && (!route || tripRoute(trip) === route)
      && (!selectedCodes || selectedCodes.includes(trip.codigo)));
  });
  readonly tripStates = tripStates;
  readonly tripStateLabels = tripStatusLabels;
  readonly loading = signal(true);
  readonly error = signal('');
  readonly drafts = signal<BoardLayout | null>(null);
  readonly draftError = signal('');
  readonly migrationNotice = signal('');
  readonly draftRetry = signal(0);
  readonly selectedBoard = signal<string | null>(null);
  readonly fullscreenBoard = signal(false);
  readonly editBoard = signal(false);
  readonly boardActionBusy = signal(false);
  readonly boardActionMessage = signal('');
  readonly kindLabels = kindLabels;
  readonly icons = { barChartOutline, createOutline, expandOutline, eyeOutline, trashOutline };
  readonly pendingDelete = signal<Board | null>(null);

  previewIcon(kind: WidgetKind): string {
    if (kind === 'map') return mapOutline;
    if (kind === 'table' || kind === 'heatmap') return gridOutline;
    if (kind === 'pie' || kind === 'donut' || kind === 'rose') return pieChartOutline;
    if (kind === 'line' || kind === 'area' || kind === 'stackedArea') return pulseOutline;
    return barChartOutline;
  }

  openBoard(id: string, fullscreen = false, editing = false): void {
    this.managerScroll = this.host.nativeElement.querySelector('.boards-scroll')?.scrollTop ?? 0;
    this.managerFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    this.selectedBoard.set(id);
    this.editBoard.set(editing);
    if (fullscreen) this.expandBoard();
  }

  expandBoard(): void {
    this.fullscreenBoard.set(true);
    void this.host.nativeElement.requestFullscreen?.().catch(() => undefined);
  }

  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    if (this.fullscreenBoard() && document.fullscreenElement !== this.host.nativeElement) this.returnToBoards();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (event.defaultPrevented || this.host.nativeElement.querySelector('dialog[open]')) return;
    if (this.fullscreenBoard()) {
      event.preventDefault();
      void this.returnToBoards();
    }
  }

  flushEditor(): Promise<boolean> | boolean {
    return this.account() ? this.editor()?.flushChanges() ?? true : true;
  }

  async returnToBoards(): Promise<void> {
    if (this.returning || !this.selectedBoard()) return;
    this.returning = true;
    try {
      const editor = this.editor();
      if (editor && !(await editor.flushChanges())) return;
      const layout = editor?.layout();
      this.selectedBoard.set(null);
      if (layout) this.drafts.set(layout);
      this.fullscreenBoard.set(false);
      if (document.fullscreenElement === this.host.nativeElement) await document.exitFullscreen().catch(() => undefined);
      requestAnimationFrame(() => {
        const scroll = this.host.nativeElement.querySelector('.boards-scroll');
        if (scroll) scroll.scrollTop = this.managerScroll;
        this.managerFocus?.focus({ preventScroll: true });
      });
    } finally {
      this.returning = false;
    }
  }

  async addBoard(): Promise<void> {
    const current = this.drafts();
    const account = this.account();
    if (!current || !account || this.boardActionBusy()) return;
    const names = new Set(current.boards.map(item => item.name.toLocaleLowerCase('es')));
    let sequence = current.boards.length + 1;
    while (names.has(`tablero ${sequence}`)) sequence++;
    const board = createBoard('empty', `Tablero ${sequence}`);
    const layout = { boards: [...current.boards, board], active: board.id };
    await this.persistBoards(layout, board.id);
  }

  async deleteBoard(dialog: HTMLDialogElement): Promise<void> {
    const board = this.pendingDelete();
    const current = this.drafts();
    if (!board || !current || this.boardActionBusy()) return;
    const boards = current.boards.filter(item => item.id !== board.id);
    const active = current.active === board.id ? boards[0]?.id ?? '' : current.active;
    if (await this.persistBoards({ boards, active })) dialog.close();
  }

  private async persistBoards(layout: BoardLayout, openId?: string): Promise<boolean> {
    const account = this.account();
    if (!account) return false;
    this.boardActionBusy.set(true);
    this.boardActionMessage.set('');
    try {
      await saveDrafts(account.accessToken, layout);
      this.drafts.set(layout);
      if (openId) this.openBoard(openId, false, true);
      return true;
    } catch {
      this.boardActionMessage.set('No se pudieron guardar los tableros. Intenta de nuevo.');
      return false;
    } finally {
      this.boardActionBusy.set(false);
    }
  }

  constructor() {
    effect(onCleanup => {
      this.draftRetry();
      const account = this.account();
      this.drafts.set(null);
      this.draftError.set('');
      this.migrationNotice.set('');
      if (!account) return;
      const controller = new AbortController();
      const key = account.usuario.id ? 'id:' + account.usuario.id : account.usuario.correo;
      void this.loadWorkspace(account.accessToken, key, account.usuario.correo, controller.signal);
      onCleanup(() => controller.abort());
    });
    effect((onCleanup) => {
      this.reloadRequest();
      const account = this.account();
      this.trips.set([]);
      this.error.set('');
      this.crossFilter.set(null);
      this.routeFilter.set('');
      if (!account) {
        this.loading.set(false);
        return;
      }

      const controller = new AbortController();
      this.loading.set(true);
      void this.loadTrips(account.accessToken, controller.signal).finally(() => {
        if (!controller.signal.aborted) this.loading.set(false);
      });
      onCleanup(() => controller.abort());
    });
  }

  reload(): void {
    this.reloadRequest.update((request) => request + 1);
  }

  toggleState(state: Trip['estado'], checked: boolean): void {
    this.crossFilter.set(null);
    this.selectedStates.update(current => checked
      ? current.includes(state) ? current : [...current, state]
      : current.filter(value => value !== state));
  }

  readonly hasFilters = computed(() => Boolean(this.routeFilter() || this.dateRange().from || this.dateRange().to ||
    this.crossFilter() || this.selectedStates().length !== tripStates.length));

  resetFilters(): void {
    this.dateRange.set({ from: '', to: '' });
    this.routeFilter.set('');
    this.selectAllStates();
  }

  selectAllStates(): void {
    this.crossFilter.set(null);
    this.selectedStates.set([...tripStates]);
  }

  clearStates(): void {
    this.crossFilter.set(null);
    this.selectedStates.set([]);
  }

  applyCrossFilter(selection: { label: string; codes: string[] }): void {
    this.crossFilter.set(selection);
  }

  private async loadWorkspace(token: string, key: string, email: string, signal: AbortSignal): Promise<void> {
    try {
      let layout = await loadDrafts(token, signal);
      if (!layout.boards.length) {
        const legacy = readLayout(key, email, false);
        const publications = legacyPublications(key);
        const boards = new Map(legacy.boards.map(board => [board.id, board]));
        for (const item of publications) if (!boards.has(item.board.id)) boards.set(item.board.id, item.board);
        if (boards.size) {
          layout = { boards: Array.from(boards.values()), active: legacy.active || boards.keys().next().value! };
          await saveDrafts(token, layout, signal);
          const results = await Promise.allSettled(publications.map(item =>
            publishDraft(token, item.board.id, item.recipient, signal, item.board)));
          if (results.some(result => result.status === 'rejected') && !signal.aborted) {
            this.migrationNotice.set('Se importaron los borradores. Revisa los destinatarios y vuelve a publicar los paneles que falten.');
          }
        }
      }
      if (!signal.aborted) this.drafts.set(layout);
    } catch {
      if (!signal.aborted) this.draftError.set('No se pudieron cargar los borradores.');
    }
  }

  private async loadTrips(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('viajes', { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        if (this.sessions.expire(token)) void this.router.navigateByUrl(PANEL_MESSAGES.expiredSession);
        return;
      }
      if (response.status === 403) {
        this.error.set(PANEL_MESSAGES.forbidden);
        return;
      }
      if (!response.ok) {
        this.error.set(PANEL_MESSAGES.loadFailed);
        return;
      }
      const payload: unknown = await response.json();
      if (signal.aborted) return;
      const trips = isRecord(payload) ? payload['data'] : undefined;
      if (!isTripList(trips)) {
        this.error.set(PANEL_MESSAGES.invalidResponse);
        return;
      }
      this.trips.set(trips);
      this.updatedAt.set(updatedAtFormat.format(new Date()));
    } catch {
      if (!signal.aborted) this.error.set(PANEL_MESSAGES.loadFailed);
    }
  }
}
