/** La tecla Esc ya tiene dueño: hay una ventana o menú abierto, o se está escribiendo en un campo. */
export function escapeIsTaken(event: Event): boolean {
  return event.defaultPrevented
    || (event.target instanceof Element && event.target.matches('input, select, textarea, [contenteditable]'))
    || document.querySelector('dialog[open], :popover-open') !== null;
}
