import { Component, signal } from '@angular/core';
import { FleetSummaryComponent } from '../../shared/operacion/fleet-summary.component';
import { shipEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-buques',
  template: `
    <app-fleet-summary [refreshKey]="summaryRefresh()" />
    <app-operation-list [source]="source" [management]="management" role="admin" (mutated)="refreshSummary()" />
  `,
  imports: [FleetSummaryComponent, OperationListComponent],
})
export class AdminBuquesPage {
  readonly management = shipEdit;
  readonly source = fleetSource;
  readonly summaryRefresh = signal(0);

  refreshSummary(): void {
    this.summaryRefresh.update((value) => value + 1);
  }
}
