import { afterEach, describe, expect, it } from 'vitest';
import { createBoard } from './board-layout';
import { legacyPublications } from './board-publication';

describe('Migración de publicaciones locales', () => {
  afterEach(() => localStorage.clear());
  it('recupera solo las instantáneas válidas de la cuenta actual y omite el ejemplo anterior', () => {
    const board = createBoard('operation', 'Arribos semanales');
    const own = { owner: 'id:admin-1', recipient: 'gerente@example.test', board };
    localStorage.setItem('naviport.published-boards.v1', JSON.stringify([
      own, { ...own, owner: 'id:admin-2' }, { ...own, board: { ...board, name: 'Resumen de operación' } },
      { ...own, board: { ...board, widgets: [null] } },
    ]));
    expect(legacyPublications('id:admin-1')).toEqual([own]);
  });
});
