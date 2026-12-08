export interface PublishedText {
  id: string;
  content: string;
  style: 'title' | 'subtitle' | 'paragraph' | 'note';
  color?: string;
  background?: string;
  width?: number;
  height?: number;
  fontSize?: number;
  maxWidthPx?: number;
  minHeightPx?: number;
  align?: 'start' | 'center' | 'end';
}

const key = (board: string) => 'naviport.published-text.v1:' + board;

export function publishBoardText(board: string, recipient: string, cards: PublishedText[]): void {
  localStorage.setItem(key(board), JSON.stringify({ recipient: recipient.trim().toLowerCase(), cards }));
}

export function assignedBoardText(board: string, email: string): PublishedText[] {
  try {
    const snapshot = JSON.parse(localStorage.getItem(key(board)) ?? 'null');
    if (!snapshot || !Array.isArray(snapshot.cards) ||
        (snapshot.recipient !== '*' && snapshot.recipient !== email.trim().toLowerCase())) return [];
    return snapshot.cards.filter((card: PublishedText) => card && typeof card.content === 'string' && typeof card.id === 'string');
  } catch { return []; }
}
