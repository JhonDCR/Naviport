import { signal } from '@angular/core';
import type { BoardWidget } from '../../../shared/paneles/board-layout';

const historyLimit = 30;

/** Deshacer/rehacer de las visualizaciones de un tablero: guarda versiones completas, hasta 30 pasos. */
export class WidgetHistory {
  private readonly past = signal<readonly BoardWidget[][]>([]);
  private readonly next = signal<readonly BoardWidget[][]>([]);
  readonly canUndo = () => this.past().length > 0;
  readonly canRedo = () => this.next().length > 0;

  /** Registra la versión anterior a un cambio nuevo y descarta lo rehacible. */
  record(previous: BoardWidget[]): void {
    this.past.update(items => [...items.slice(-historyLimit + 1), previous]);
    this.next.set([]);
  }

  /** Devuelve la versión a restaurar, o `null` si no hay nada que deshacer. */
  undo(current: BoardWidget[]): BoardWidget[] | null {
    const previous = this.past().at(-1);
    if (!previous) return null;
    this.past.update(items => items.slice(0, -1));
    this.next.update(items => [...items, current]);
    return previous;
  }

  redo(current: BoardWidget[]): BoardWidget[] | null {
    const following = this.next().at(-1);
    if (!following) return null;
    this.next.update(items => items.slice(0, -1));
    this.past.update(items => [...items, current]);
    return following;
  }

  clear(): void {
    this.past.set([]);
    this.next.set([]);
  }
}
