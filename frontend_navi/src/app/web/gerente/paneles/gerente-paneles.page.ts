import { Component, computed, signal } from '@angular/core';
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
