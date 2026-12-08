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

  it('shows the empty state when the server returns no assignments', () => {
    fixture.componentInstance.assignedBoards.set([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Tu cuenta aún no tiene paneles asignados.');
    expect(fixture.nativeElement.querySelector('app-board-widget')).toBeNull();
  });

  it('renders only the assigned board with date filters and no edit controls', () => {
    const board: Board = { id: 'assigned', name: 'Operación asignada', template: 'empty', widgets: [] };
    fixture.componentInstance.assignedBoards.set([board]);
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Operación asignada');
    expect(fixture.nativeElement.querySelectorAll('app-board-date-filter button[aria-haspopup="dialog"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('app-board-date-filter input[type="date"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-board-editor')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Este tablero no contiene visualizaciones.');

    fixture.componentInstance.dateRange.set({ from: '2026-11-20', to: '2026-11-10' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
