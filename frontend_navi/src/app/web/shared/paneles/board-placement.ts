import { heightSlots, type BoardWidget } from './board-layout';

/**
 * Ubicación de las visualizaciones en el lienzo: 12 columnas y filas de altura fija («slots»).
 * Cada tarjeta guarda su esquina superior izquierda (`x`, `y`); nada se compacta ni se reacomoda solo:
 * al mover o redimensionar, solo cambia la tarjeta tocada y, si choca, se busca el hueco libre más cercano.
 */
export const gridColumns = 12;

export interface Cell { x: number; y: number }
interface Rect extends Cell { w: number; h: number }

const rectOf = (widget: Pick<BoardWidget, 'width' | 'height'>, { x, y }: Cell): Rect =>
  ({ x, y, w: widget.width, h: heightSlots[widget.height] });
const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fits = (rect: Rect, placed: readonly Rect[]): boolean =>
  rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= gridColumns && placed.every(other => !overlaps(rect, other));
const hasCell = (widget: BoardWidget): widget is BoardWidget & Cell =>
  Number.isInteger(widget.x) && Number.isInteger(widget.y);
const bottomOf = (placed: readonly Rect[]): number => Math.max(0, ...placed.map(rect => rect.y + rect.h));

/** Primer hueco libre leyendo por filas desde `fromRow`. */
function firstFree(placed: readonly Rect[], w: number, h: number, fromRow = 0): Cell {
  for (let y = fromRow; ; y += 1) {
    for (let x = 0; x + w <= gridColumns; x += 1) if (fits({ x, y, w, h }, placed)) return { x, y };
  }
}

/** Hueco libre más cercano a `target` (distancia en celdas); si no hay cerca, debajo de todo. */
export function nearestFree(placed: readonly Rect[], w: number, h: number, target: Cell, radius = 24): Cell {
  const x0 = Math.min(Math.max(0, target.x), gridColumns - w);
  const y0 = Math.max(0, target.y);
  let best: Cell | null = null;
  let bestDistance = Infinity;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -gridColumns; dx <= gridColumns; dx += 1) {
      const cell = { x: x0 + dx, y: y0 + dy };
      // Mover en vertical pesa un poco menos: a igual distancia se prefiere quedar en la misma columna.
      const distance = Math.abs(dx) + Math.abs(dy) * .9;
      if (distance < bestDistance && fits({ ...cell, w, h }, placed)) {
        best = cell;
        bestDistance = distance;
      }
    }
  }
  return best ?? { x: 0, y: bottomOf(placed) };
}

/**
 * Posición de cada tarjeta. Se respetan las guardadas que caben y no chocan; las que no tienen (tableros anteriores)
 * se colocan en orden en el primer hueco, y las nuevas, debajo de las ya ubicadas.
 */
export function placeAll(widgets: readonly BoardWidget[]): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  const placed: Rect[] = [];
  const pending: BoardWidget[] = [];
  for (const widget of widgets) {
    const rect = hasCell(widget) ? rectOf(widget, widget) : null;
    if (rect && fits(rect, placed)) {
      cells.set(widget.id, { x: rect.x, y: rect.y });
      placed.push(rect);
    } else {
      pending.push(widget);
    }
  }
  const fromRow = bottomOf(placed);
  for (const widget of pending) {
    const { w, h } = rectOf(widget, { x: 0, y: 0 });
    const cell = firstFree(placed, w, h, fromRow);
    cells.set(widget.id, cell);
    placed.push({ ...cell, w, h });
  }
  return cells;
}

/** Filas que ocupa el contenido. */
export function contentRows(widgets: readonly BoardWidget[], cells: ReadonlyMap<string, Cell>): number {
  return Math.max(0, ...widgets.map(widget => (cells.get(widget.id)?.y ?? 0) + heightSlots[widget.height]));
}

/** Tarjetas con su posición fija, ordenadas por filas (orden de lectura y de la vista móvil). */
export function withCells(widgets: readonly BoardWidget[]): BoardWidget[] {
  const cells = placeAll(widgets);
  return widgets
    .map(widget => ({ ...widget, ...cells.get(widget.id) }))
    .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0));
}

/**
 * Coloca la tarjeta `id` (con el tamaño de `next`) lo más cerca posible de `target` sin tocar a las demás.
 * Devuelve la lista completa con posiciones fijas.
 */
export function placeWidget(widgets: readonly BoardWidget[], next: BoardWidget, target: Cell): BoardWidget[] {
  // Las demás quedan exactamente donde se ven ahora (también en tableros anteriores sin posiciones guardadas).
  const cells = placeAll(widgets);
  const others = widgets.filter(widget => widget.id !== next.id).map(widget => ({ ...widget, ...cells.get(widget.id) }));
  const placed = others.map(widget => rectOf(widget, widget as Cell));
  const { w, h } = rectOf(next, { x: 0, y: 0 });
  const cell = nearestFree(placed, w, h, target);
  return withCells([...others, { ...next, ...cell }]);
}

/** Primera fila libre bajo un conjunto de rectángulos: hasta ahí se puede llevar una tarjeta. */
export function rowsBelow(placed: readonly Rect[]): number {
  return bottomOf(placed);
}

/** Rectángulos de todas menos `id`, para comprobar choques durante un arrastre. */
export function obstacles(widgets: readonly BoardWidget[], cells: ReadonlyMap<string, Cell>, id: string): Rect[] {
  return widgets.filter(widget => widget.id !== id).map(widget => rectOf(widget, cells.get(widget.id) ?? { x: 0, y: 0 }));
}

/** ¿Cabe `size` en `cell` sin chocar? */
export function isFree(placed: readonly Rect[], size: Pick<BoardWidget, 'width' | 'height'>, cell: Cell): boolean {
  return fits(rectOf(size, cell), placed);
}
