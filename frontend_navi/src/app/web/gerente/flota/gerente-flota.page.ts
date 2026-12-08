import { Component, signal } from '@angular/core';
import { FleetSummaryComponent } from '../../shared/operacion/fleet-summary.component';
import { gerenteShipEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-gerente-flota',
  template: `
    <header class="g-page-head"><h1>Flota</h1></header>
    <app-fleet-summary [refreshKey]="summaryRefresh()" />
    <app-operation-list [source]="source" [management]="management" role="gerente" (mutated)="refreshSummary()" />
  `,
  imports: [FleetSummaryComponent, OperationListComponent],
})
export class GerenteFlotaPage {
  readonly source = fleetSource;
  readonly management = gerenteShipEdit;
  readonly summaryRefresh = signal(0);

  refreshSummary(): void {
    this.summaryRefresh.update((value) => value + 1);
  }
}
