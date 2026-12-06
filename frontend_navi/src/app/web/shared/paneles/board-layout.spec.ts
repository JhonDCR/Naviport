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
});
