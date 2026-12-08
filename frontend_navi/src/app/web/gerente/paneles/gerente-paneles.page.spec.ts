import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeWidget, type Board } from '../../shared/paneles/board-layout';
import { GerentePanelesPage } from './gerente-paneles.page';

describe('GerentePanelesPage', () => {
  let fixture: ComponentFixture<GerentePanelesPage>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [GerentePanelesPage] }).compileComponents();
    fixture = TestBed.createComponent(GerentePanelesPage);
    fixture.detectChanges();
  });

  it('muestra el estado vacío cuando el servidor no devuelve asignaciones', () => {
    fixture.componentInstance.assignedBoards.set([]);
    fixture.detectChanges();
    expect(text()).toContain('Aún no tienes tableros asignados');
    expect(fixture.nativeElement.querySelector('app-board-grid')).toBeNull();
  });

  it('muestra el tablero asignado con filtros y sin controles de edición', () => {
    const board: Board = { id: 'assigned', name: 'Operación asignada', template: 'empty', widgets: [] };
    fixture.componentInstance.assignedBoards.set([board]);
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();

    expect(text()).toContain('Operación asignada');
    expect(fixture.nativeElement.querySelectorAll('app-board-date-filter button[aria-haspopup="dialog"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.tile-remove')).toBeNull();
    expect(text()).toContain('Este tablero no contiene visualizaciones.');

    fixture.componentInstance.filters.range.set({ from: '2026-11-20', to: '2026-11-10' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-board-grid [role="alert"]')).not.toBeNull();
  });

  it('usa el mismo título que el editor y respeta la altura de cada visualización', () => {
    const group = { ...makeWidget('kpi', 'trips'), kpiVariant: 'group' as const, height: 'tall' as const };
    fixture.componentInstance.assignedBoards.set([{ id: 'b', name: 'KPI', template: 'empty', widgets: [group] }]);
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();

    const tile = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-widget]');
    expect(tile?.querySelector('h3')?.textContent).toBe('Grupo de tarjetas');
    expect(tile?.dataset['height']).toBe('tall');
  });
});
