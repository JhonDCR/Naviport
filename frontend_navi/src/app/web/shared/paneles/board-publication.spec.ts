import { afterEach, describe, expect, it } from 'vitest';
import { createBoard } from './board-layout';
import { assignedBoards, ensureExample, publishBoard } from './board-publication';

describe('Publicación temporal', () => {
  afterEach(() => localStorage.clear());
  it('publica una instantánea y limita la asignación al correo indicado', () => {
    const board = createBoard('empty', 'Operación');
    expect(publishBoard('admin-1', board, 'gerente@example.test')).toBe(true);
    board.name = 'Borrador cambiado';
    expect(assignedBoards('gerente@example.test')[0].name).toBe('Operación');
    expect(assignedBoards('otro@example.test')).toEqual([]);
  });
  it('actualiza sin duplicar y permite asignar a todos', () => {
    const board = createBoard('operation', 'Operación');
    publishBoard('admin-1', board, '*');
    publishBoard('admin-1', { ...board, name: 'Actualizado' }, '*');
    expect(assignedBoards('gerente@example.test').map(item => item.name)).toEqual(['Actualizado']);
  });
  it('crea un ejemplo solo una vez sin inventar viajes', () => {
    ensureExample('admin-1'); ensureExample('admin-1');
    expect(assignedBoards('gerente@example.test')).toHaveLength(1);
  });
});
