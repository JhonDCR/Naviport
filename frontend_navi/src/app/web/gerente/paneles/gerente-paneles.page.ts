import { Component, computed, effect, inject, signal } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { assignedBoards } from '../../shared/paneles/board-publication';
import { webRequest, readWebData } from '../../shared/api/web-api';
import { metricLabels } from '../../shared/paneles/board-layout';
import { IonIcon } from '@ionic/angular';
import { gridOutline } from 'ionicons/icons';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../../shared/paneles/board-date-filter.component';
import { BoardWidgetComponent } from '../../shared/paneles/board-widget.component';
import type { Board } from '../../shared/paneles/board-layout';
import type { Trip } from '../../shared/paneles/board-data';

@Component({
  selector: 'app-gerente-paneles',
  templateUrl: './gerente-paneles.page.html',
  styleUrl: './gerente-paneles.page.scss',
  imports: [WebSkeletonComponent, BoardDateFilterComponent, BoardWidgetComponent, IonIcon],
})
export class GerentePanelesPage {
  readonly metricLabels = metricLabels;
  private readonly sessions = inject(WebSessionService);
  readonly error = signal('');
  private readonly refresh = signal(0);
  constructor() {
    effect(onCleanup => {
      this.refresh();
      const session = this.sessions.session();
      if (session?.usuario.rol !== 'gerente') return;
      this.assignedBoards.set(assignedBoards(session.usuario.correo));
      this.trips.set(null);
      this.error.set('');
      const controller = new AbortController();
      void this.load(session.accessToken, controller.signal);
      const update = () => this.refresh.update(value => value + 1);
      window.addEventListener('storage', update);
      onCleanup(() => { controller.abort(); window.removeEventListener('storage', update); });
    });
  }
  reload(): void { this.refresh.update(value => value + 1); }
  async fullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.querySelector('.assigned-viewer')?.requestFullscreen();
    } catch { this.error.set('El navegador no permite pantalla completa.'); }
  }
  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('viajes', { token, signal });
      if (response.status === 401) this.sessions.expire(token);
      if (!response.ok) throw new Error('Request failed');
      const data = await readWebData(response);
      if (!Array.isArray(data) || !data.every(item => item && typeof item.codigo === 'string' && typeof item.estado === 'string')) throw new Error('Invalid trips');
      if (!signal.aborted) this.trips.set(data);
    } catch {
      if (!signal.aborted) this.error.set('No se pudieron cargar los datos del panel.');
    }
  }
  readonly gridOutline = gridOutline;
  readonly assignedBoards = signal<readonly Board[] | null>(null);
  readonly trips = signal<readonly Trip[] | null>(null);
  readonly selectedBoardId = signal('');
  readonly dateRange = signal<BoardDateRange>({ from: '', to: '' });

  readonly activeBoard = computed(() => {
    const boards = this.assignedBoards();
    return boards?.find((board) => board.id === this.selectedBoardId()) ?? boards?.[0] ?? null;
  });
  readonly invalidDateRange = computed(() => invalidBoardRange(this.dateRange()));

  selectBoard(id: string): void {
    if (this.assignedBoards()?.some((board) => board.id === id)) this.selectedBoardId.set(id);
  }

}
