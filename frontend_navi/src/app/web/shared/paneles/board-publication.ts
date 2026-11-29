import { isBoard, type Board } from './board-layout';

interface Publication { owner: string; recipient: string; board: Board }
const key = 'naviport.published-boards.v1';
export function legacyPublications(owner: string): Publication[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(data) ? data.filter((item): item is Publication =>
      !!item && item.owner === owner && typeof item.recipient === 'string'
      && isBoard(item.board) && item.board.name !== 'Resumen de operación') : [];
  } catch { return []; }
}
