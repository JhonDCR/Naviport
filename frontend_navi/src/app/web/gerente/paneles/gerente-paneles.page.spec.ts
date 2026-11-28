import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Board } from '../../shared/paneles/board-layout';
import { GerentePanelesPage } from './gerente-paneles.page';

describe('GerentePanelesPage', () => {
  let fixture: ComponentFixture<GerentePanelesPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [GerentePanelesPage] }).compileComponents();
    fixture = TestBed.createComponent(GerentePanelesPage);
    fixture.detectChanges();
  });

  it('explains that assigned panels are unavailable instead of showing local drafts', () => {
    expect(fixture.nativeElement.textContent).toContain('El servicio todavía no permite consultar');
    expect(fixture.nativeElement.querySelector('app-board-widget')).toBeNull();
  });

  it('renders only the assigned board with date filters and no edit controls', () => {
    const board: Board = { id: 'assigned', name: 'Operación asignada', template: 'empty', widgets: [] };
    fixture.componentInstance.assignedBoards.set([board]);
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Operación asignada');
    expect(fixture.nativeElement.querySelectorAll('input[type="date"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('app-board-editor')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Este panel no contiene widgets.');

    fixture.componentInstance.setFrom('2026-11-20');
    fixture.componentInstance.setTo('2026-11-10');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
