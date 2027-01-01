/** Lleva a una sección de la misma página. Los anclajes `#id` no funcionan dentro de ion-content. */
export function irA(id: string): void {
  const destino = document.getElementById(id);
  if (!destino) return;
  destino.style.scrollMarginTop = '40px';
  destino.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  destino.setAttribute('tabindex', '-1');
  destino.focus({ preventScroll: true });
}
