import { afterEach, describe, expect, it } from 'vitest';
import { assignedBoardText, publishBoardText } from './published-text';

describe('Texto publicado', () => {
  const id = 'qa-text-board';
  const manager = 'gerente@example.test';
  afterEach(() => localStorage.removeItem('naviport.published-text.v1:' + id));

  it('conserva el formato publicado y lo sustituye al cambiar el destinatario', () => {
    const text = { id: 'note', style: 'title' as const, content: 'Llegadas previstas', fontSize: 28, background: 'transparent', width: 6 };
    publishBoardText(id, '*', [text]);
    expect(assignedBoardText(id, manager)).toEqual([text]);
    publishBoardText(id, manager, [{ ...text, content: 'Salidas previstas' }]);
    expect(assignedBoardText(id, manager)[0].content).toBe('Salidas previstas');
    expect(assignedBoardText(id, 'otra@example.test')).toEqual([]);
    publishBoardText(id, manager, []);
    expect(assignedBoardText(id, manager)).toEqual([]);
  });
});
