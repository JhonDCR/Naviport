import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { gridOutline } from 'ionicons/icons';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { BoardWidgetComponent } from '../../shared/paneles/board-widget.component';
import type { Board } from '../../shared/paneles/board-layout';
import type { Trip } from '../../shared/paneles/board-data';

@Component({
  selector: 'app-gerente-paneles',
  templateUrl: './gerente-paneles.page.html',
  styleUrl: './gerente-paneles.page.scss',
  imports: [WebSkeletonComponent, BoardWidgetComponent, IonIcon],
})
export class GerentePanelesPage {
  readonly gridOutline = gridOutline;
  readonly assignedBoards = signal<readonly Board[] | null>(null);
  readonly trips = signal<readonly Trip[] | null>(null);
  readonly selectedBoardId = signal('');
  readonly from = signal('');
  readonly to = signal('');

  readonly activeBoard = computed(() => {
    const boards = this.assignedBoards();
    return boards?.find((board) => board.id === this.selectedBoardId()) ?? boards?.[0] ?? null;
  });
  readonly invalidDateRange = computed(() => {
    const start = this.from();
    const end = this.to();
    return !!start && !!end && start > end;
  });

  selectBoard(id: string): void {
    if (this.assignedBoards()?.some((board) => board.id === id)) this.selectedBoardId.set(id);
  }

  setFrom(value: string): void {
    this.from.set(value);
  }

  setTo(value: string): void {
    this.to.set(value);
  }

  clearDates(): void {
    this.from.set('');
    this.to.set('');
  }
}
