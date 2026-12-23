import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Realce, realceMs } from './realce';

const labels = ['En ruta', 'Finalizado', 'Con retraso'];

describe('Realce', () => {
  let frames: FrameRequestCallback[] = [];
  const tick = (now: number) => { const pending = frames; frames = []; pending.forEach(run => run(now)); };

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
    vi.spyOn(performance, 'now').mockReturnValue(0);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('avanza poco a poco: lo elegido sube a 1 y el resto baja a −1', () => {
    const realce = new Realce();
    const paint = vi.fn();
    realce.animate(labels, 'En ruta', paint);
    tick(realceMs / 2);
    expect(realce.of('En ruta')).toBeGreaterThan(0);
    expect(realce.of('En ruta')).toBeLessThan(1);
    tick(realceMs);
    expect([realce.of('En ruta'), realce.of('Finalizado')]).toEqual([1, -1]);
    expect(paint).toHaveBeenCalledTimes(2);
    expect(frames).toHaveLength(0);
  });

  it('elegir otro a mitad de camino sigue desde donde iba, sin volver a empezar', () => {
    const realce = new Realce();
    realce.animate(labels, 'En ruta', vi.fn());
    tick(realceMs / 2);
    const halfway = realce.of('En ruta');
    realce.animate(labels, 'Finalizado', vi.fn());
    expect(realce.of('En ruta')).toBe(halfway);
    expect(frames).toHaveLength(1);
    tick(realceMs);
    expect([realce.of('En ruta'), realce.of('Finalizado')]).toEqual([-1, 1]);
  });

  it('sin movimiento llega de una vez, y repetir lo mismo no repinta', () => {
    const realce = new Realce();
    const paint = vi.fn();
    realce.animate(labels, 'Con retraso', paint, 0);
    realce.animate(labels, 'Con retraso', paint, 0);
    expect(realce.of('Con retraso')).toBe(1);
    expect(paint).toHaveBeenCalledTimes(1);
    realce.animate(labels, null, paint, 0);
    expect(labels.map(label => realce.of(label))).toEqual([0, 0, 0]);
  });

  it('un nombre que no está en la gráfica no atenúa nada', () => {
    const realce = new Realce();
    realce.set(labels, 'Otro');
    expect(labels.map(label => realce.of(label))).toEqual([0, 0, 0]);
  });
});
