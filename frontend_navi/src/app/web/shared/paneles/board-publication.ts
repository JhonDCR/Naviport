import { createBoard, isBoard, type Board } from './board-layout';

interface Publication { owner: string; recipient: string; board: Board }
const key = 'naviport.published-boards.v1';
function publications(): Publication[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(data) ? data.filter((item): item is Publication =>
      !!item && typeof item.owner === 'string' && typeof item.recipient === 'string' && isBoard(item.board)) : [];
  } catch { return []; }
}
export function publishBoard(owner: string, board: Board, recipient: string): boolean {
  try {
    const rest = publications().filter(item => !(item.owner === owner && item.board.id === board.id));
    localStorage.setItem(key, JSON.stringify([...rest, { owner, recipient: recipient.trim().toLowerCase(), board }]));
    return true;
  } catch { return false; }
}
export function assignedBoards(account: string): Board[] {
  return publications().filter(item => item.recipient === '*' || item.recipient === account.trim().toLowerCase())
    .map(item => item.board);
}
export function ensureExample(owner: string): void {
  if (publications().length) return;
  const board = createBoard('operation', 'Resumen de operación');
  publishBoard(owner, board, '*');
}
