import { describe, expect, it } from 'vitest';
import { boardNameError, createBoard, makeWidget, maxBoardNameLength, widgetLabel } from './board-layout';

describe('board-layout', () => {
  const boards = [createBoard('empty', 'Operación')];

  it('valida nombre obligatorio, longitud y duplicados sin distinguir mayúsculas', () => {
    expect(boardNameError('   ', boards)).toBe('Escribe un nombre para el tablero.');
    expect(boardNameError('x'.repeat(maxBoardNameLength + 1), boards)).toContain(String(maxBoardNameLength));
    expect(boardNameError('OPERACIÓN', boards)).toBe('Ya existe un tablero con ese nombre.');
    expect(boardNameError('Operación', boards, boards[0].id)).toBe('');
    expect(boardNameError('Flota', boards)).toBe('');
  });

  it('nombra igual una visualización en editor y visor', () => {
    expect(widgetLabel(makeWidget('bar', 'tonnes'))).toBe('Carga movilizada');
    expect(widgetLabel({ ...makeWidget('kpi', 'trips'), kpiVariant: 'group' })).toBe('Grupo de tarjetas');
    expect(widgetLabel(makeWidget('image', 'trips'))).toBe('Imagen');
  });
});
