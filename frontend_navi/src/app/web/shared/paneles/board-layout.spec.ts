import { afterEach, describe, expect, it } from 'vitest';
import { createBoard, readLayout, writeLayout } from './board-layout';

const legacyUser = 'admin@example.test';
const account = 'id:acc-001';
const otherAccount = 'id:acc-002';

describe('Borradores de paneles', () => {
  afterEach(() => localStorage.clear());

  it('migra el borrador anterior al ID de la cuenta y lo conserva si cambia el correo', () => {
    const board = createBoard('empty', 'Plan de arribos');
    const layout = { boards: [board], active: board.id };
    expect(writeLayout(legacyUser, layout)).toBe(true);

    expect(readLayout(account, legacyUser)).toEqual(layout);
    expect(readLayout(account, 'otro-correo@example.test')).toEqual(layout);
  });

  it('mantiene separados los borradores de dos cuentas', () => {
    const board = createBoard('empty', 'Seguimiento interno');
    writeLayout(account, { boards: [board], active: board.id });
    expect(readLayout(otherAccount).boards.map(({ name }) => name)).toEqual(['Operación']);
  });

  it('prepara el resumen ejecutivo con ocho widgets y puntualidad con meta del 90 %', () => {
    const board = createBoard('executive', 'Resumen ejecutivo');
    expect(board.widgets).toHaveLength(8);
    expect(board.widgets.map(widget => widget.kind)).toEqual([
      'kpi', 'kpi', 'stackedArea', 'gauge', 'dual', 'donut', 'map', 'table',
    ]);
    expect(board.widgets[0].groupMetrics).toEqual(['activeTrips', 'monthTonnes', 'ontime']);
    expect(board.widgets[1].groupMetrics).toEqual(['estimatedMargin', 'alerts']);
    expect(board.widgets[3].target).toBe(90);
    expect(board.widgets[7].metric).toBe('alerts');
  });
});
