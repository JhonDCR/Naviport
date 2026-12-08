import type { BoardDateRange } from './board-date-filter.component';
import type { Trip } from './board-data';
import type { PublishedText } from './published-text';

export interface CanvasFilters {
  range: BoardDateRange;
  route: string;
  states: Trip['estado'][];
  selection?: { label: string; codes: string[] } | null;
}
export interface CanvasBackground { color?: string; image?: string }
export interface CanvasRect { x: number; y: number; width: number; height: number }
export interface BrowserScene {
  width: number;
  height: number;
  items: Record<string, CanvasRect>;
  order: string[];
  styles: Record<string, Partial<PublishedText> & { diameter?: number }>;
  cards: (Pick<PublishedText,'id'|'content'|'style'> & {kind: 'text'|'filter'})[];
  background?: CanvasBackground;
  filters?: CanvasFilters;
}
export function sceneImage(image?: string): string | null {
  if (!image || !(/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(image))) return null;
  return 'url(' + JSON.stringify(image) + ')';
}

const publicationKey = (id: string) => 'naviport.canvas.publication.v1:' + id;

export function storeScene(id: string, recipient: string, scene: BrowserScene): void {
  localStorage.setItem(publicationKey(id), JSON.stringify({ recipient:recipient.trim().toLowerCase(), scene }));
}
export function readScene(id: string, email: string): BrowserScene | null {
  try {
    const record = JSON.parse(localStorage.getItem(publicationKey(id)) ?? 'null');
    if (record?.recipient !== '*' && record?.recipient !== email.toLowerCase()) return null;
    return record?.scene?.items && Array.isArray(record.scene.cards) ? record.scene : null;
  } catch { return null; }
}

