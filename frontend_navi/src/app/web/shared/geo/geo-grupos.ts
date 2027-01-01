export interface EnPantalla { id: string; x: number; y: number }

/** Buques que se tapan entre sí en pantalla: cada grupo lo encabeza el primero de la lista que recibe. */
export function agrupar(buques: readonly EnPantalla[], distanciaPx: number): string[][] {
  const grupos: { x: number; y: number; ids: string[] }[] = [];
  for (const { id, x, y } of buques) {
    const grupo = grupos.find(otro => Math.hypot(otro.x - x, otro.y - y) < distanciaPx);
    if (grupo) grupo.ids.push(id);
    else grupos.push({ x, y, ids: [id] });
  }
  return grupos.map(({ ids }) => ids);
}
