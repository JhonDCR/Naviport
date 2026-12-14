import { Component, signal } from '@angular/core';
import { FleetSummaryComponent } from '../../shared/operacion/fleet-summary.component';
import { shipEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-buques',
  template: `
    <app-fleet-summary #summary [refreshKey]="refreshed()" />
    <app-operation-list [source]="source" [management]="management" role="admin" (refreshed)="refresh()">
      <button listActions type="button" class="g-button g-button-secondary" [disabled]="summary.exporting()" (click)="summary.exportExcel()">{{ summary.exporting() ? 'Exportando…' : 'Exportar Excel' }}</button>
    </app-operation-list>
  `,
  imports: [FleetSummaryComponent, OperationListComponent],
})
export class AdminBuquesPage {
  readonly management = shipEdit;
  readonly source = fleetSource;
  readonly refreshed = signal(0);

  refresh(): void {
    this.refreshed.update(count => count + 1);
  }
}
