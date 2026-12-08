import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoard, makeWidget } from '../../shared/paneles/board-layout';
import { BoardEditorComponent } from './board-editor.component';

@Component({
  imports: [BoardEditorComponent],
  template: `<ng-template #content />
    <app-board-editor token="test" [initialLayout]="layout" [startEditing]="true"
      [filterTemplate]="content" [widgetTemplate]="content" />`,
})
class EditorHostComponent {
  readonly board = createBoard('empty', 'Operación');
  readonly layout = { active: this.board.id, boards: [this.board] };
  readonly editor = viewChild.required(BoardEditorComponent);
}

function editorFixture() {
  const fixture = TestBed.createComponent(EditorHostComponent);
  fixture.detectChanges();
  return fixture.componentInstance.editor();
}

describe('Guardado del constructor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('restaura el texto y el formato del tablero al abrir de nuevo el editor', () => {
    const fixture = TestBed.createComponent(EditorHostComponent);
    const key = 'naviport.canvas.v1::' + fixture.componentInstance.board.id;
    const card = { id: 'nota', kind: 'text', style: 'subtitle', content: 'Próxima salida' };
    localStorage.setItem(key, JSON.stringify({ cards: [card], styles: { nota: { color: '#127755' } } }));
    try {
      fixture.detectChanges();
      const text = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>('.local-card textarea');
      expect(text?.value).toBe(card.content);
      expect(text?.dataset['text']).toBe(card.style);
      expect(text?.closest('article')?.querySelector('details')?.open).toBe(false);
    } finally {
      localStorage.removeItem(key);
    }
  });

  it('espera también la edición recibida durante la primera escritura', async () => {
    let finish!: (value: Response) => void;
    const first = new Promise<Response>(resolve => { finish = resolve; });
    const fetch = vi.fn().mockReturnValueOnce(first)
      .mockResolvedValueOnce(Response.json({ data: {} }));
    vi.stubGlobal('fetch', fetch);
    const editor = editorFixture();
    const visual = makeWidget('line', 'tonnes');
    editor.duplicateWidget(visual);
    editor.saveDraft();
    editor.duplicateWidget(visual);
    const leaving = editor.flushChanges();
    expect(fetch).toHaveBeenCalledTimes(1);
    finish(Response.json({ data: {} }));
    expect(await leaving).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(editor.layout());
  });

  it('conserva el borrador si falla la salida y permite reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: {} })));
    const editor = editorFixture();
    editor.duplicateWidget(makeWidget('bar', 'trips'));
    expect(await editor.flushChanges()).toBe(false);
    expect(editor.board().widgets).toHaveLength(1);
    expect(await editor.flushChanges()).toBe(true);
  });
});
