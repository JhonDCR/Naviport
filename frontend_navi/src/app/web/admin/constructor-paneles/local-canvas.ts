import { signal, type WritableSignal } from '@angular/core';
import type { LocalKind } from './board-visual-catalog.component';
import type { TextFormat } from '../../shared/paneles/board-text.component';
import type { BrowserScene, CanvasBackground } from '../../shared/paneles/browser-scene';

export const textStyles = { title: 'Título', subtitle: 'Subtítulo', paragraph: 'Párrafo', note: 'Nota' } as const;
export interface CanvasCard {
  id: string;
  kind: LocalKind;
  content: string;
  style: keyof typeof textStyles;
}
export interface CanvasStyle extends TextFormat {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  diameter?: number;
}
interface CanvasData {
  geometry?: Pick<BrowserScene, 'width' | 'height' | 'items' | 'order'>;
  background?: CanvasBackground;
  cards: CanvasCard[];
  styles: Record<string, CanvasStyle>;
}
export class LocalCanvas {
  private readonly key: string;
  readonly data: WritableSignal<CanvasData>;
  readonly storageError: WritableSignal<boolean>;

  constructor(account: string, board: string) {
    this.key = 'naviport.canvas.v1:' + encodeURIComponent(account) + ':' + board;
    let initial: CanvasData = { cards: [], styles: {} };
    let failed = false;
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) ?? 'null') as CanvasData | null;
      if (saved && Array.isArray(saved.cards) && saved.styles && typeof saved.styles === 'object') initial = saved;
    } catch { failed = true; }
    this.data = signal(initial);
    this.storageError = signal(failed);
  }

  background(value: CanvasBackground): void {
    this.write({ ...this.data(), background: value });
  }
  geometry(value: CanvasData['geometry']): void {
    this.write({ ...this.data(), geometry: value });
  }
  add(kind: LocalKind): string {
    const card: CanvasCard = { id: crypto.randomUUID(), kind, content: '', style: 'paragraph' };
    this.write({ ...this.data(), cards: [...this.data().cards, card] });
    return card.id;
  }

  edit(id: string, patch: Partial<Pick<CanvasCard, 'content' | 'style'>>): void {
    this.write({ ...this.data(), cards: this.data().cards.map(card => card.id === id ? { ...card, ...patch } : card) });
  }

  remove(id: string): void {
    const styles = { ...this.data().styles };
    delete styles[id];
    this.write({ ...this.data(), styles, cards: this.data().cards.filter(card => card.id !== id) });
  }

  style(id: string, patch: CanvasStyle, persist = true): void {
    const current = this.data();
    this.write({ ...current, styles: { ...current.styles, [id]: { ...current.styles[id], ...patch } } }, persist);
  }

  private write(value: CanvasData, persist = true): void {
    this.data.set(value);
    if (!persist) return;
    try {
      localStorage.setItem(this.key, JSON.stringify(value));
      this.storageError.set(false);
    } catch { this.storageError.set(true); }
  }
}
