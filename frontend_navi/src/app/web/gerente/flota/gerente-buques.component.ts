import { Component, signal } from '@angular/core';
import { FleetSummaryComponent } from '../../shared/operacion/fleet-summary.component';
import { gerenteShipEdit } from '../../shared/operacion/operation-edit';
import { PanelBuqueComponent } from './panel-buque.component';
import { OperationListComponent, type RecordRow } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

/** Buques para Gerencia: la ficha de cada uno y su cambio de estado. */
@Component({
  selector: 'app-gerente-buques',
  template: `
    <app-fleet-summary #summary [refreshKey]="refreshed()" />
    <app-operation-list #list [openable]="true" (opened)="abierto.set($event); panel.abrir($event.data)" [source]="source" [management]="management" role="gerente" (refreshed)="refresh()">
      <button listActions type="button" class="g-button g-button-secondary" [disabled]="summary.exporting()" (click)="summary.exportExcel()">{{ summary.exporting() ? 'Exportando…' : 'Exportar Excel' }}</button>
    </app-operation-list>
    <app-panel-buque #panel (cambiar)="panel.cerrar(); list.open('edit', abierto())" />
  `,
  imports: [FleetSummaryComponent, OperationListComponent, PanelBuqueComponent],
})
export class GerenteBuquesComponent {
  readonly source = fleetSource;
  readonly management = gerenteShipEdit;
  readonly refreshed = signal(0);
  readonly abierto = signal<RecordRow | undefined>(undefined);

  refresh(): void {
    this.refreshed.update(count => count + 1);
  }
}
