/** Duración del resalte al elegir o quitar un elemento de una gráfica. */
export const realceMs = 220;

const easeOut = (progress: number): number => 1 - (1 - progress) ** 3;

/**
 * Cuánto destaca cada elemento de una gráfica: 1, elegido; 0, normal; −1, atenuado porque se eligió otro.
 * El cambio avanza poco a poco y, si se elige otro a mitad de camino, continúa desde donde iba.
 */
export class Realce {
  private levels = new Map<string, number>();
  private target = new Map<string, number>();
  private frame = 0;

  of(label: string): number {
    return this.levels.get(label) ?? 0;
  }

  /** Fija el destino sin animar; se usa cuando la gráfica se dibuja de nuevo. */
  set(labels: readonly string[], active: string | null): void {
    this.stop();
    this.target = this.levelsFor(labels, active);
    this.levels = new Map(this.target);
  }

  /** Avanza hasta el destino y pide un repintado en cada paso. */
  animate(labels: readonly string[], active: string | null, paint: () => void, duration = realceMs): void {
    const target = this.levelsFor(labels, active);
    if (labels.every(label => target.get(label) === (this.target.get(label) ?? 0))) return;
    this.stop();
    this.target = target;
    const from = new Map(labels.map(label => [label, this.of(label)]));
    const started = performance.now();
    const step = (now: number) => {
      const progress = duration > 0 ? Math.min(1, Math.max(0, now - started) / duration) : 1;
      const eased = easeOut(progress);
      this.levels = new Map(labels.map(label => {
        const start = from.get(label) ?? 0;
        return [label, start + ((target.get(label) ?? 0) - start) * eased];
      }));
      paint();
      this.frame = progress < 1 ? requestAnimationFrame(step) : 0;
    };
    if (duration > 0) this.frame = requestAnimationFrame(step);
    else step(started);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private levelsFor(labels: readonly string[], active: string | null): Map<string, number> {
    const chosen = active !== null && labels.includes(active);
    return new Map(labels.map(label => [label, !chosen ? 0 : label === active ? 1 : -1]));
  }
}
