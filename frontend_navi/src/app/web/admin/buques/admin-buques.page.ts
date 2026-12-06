import { Component } from '@angular/core';
import { shipEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-buques',
  template: '<app-operation-list [source]="source" [management]="management" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminBuquesPage {
  readonly management = shipEdit;
  readonly source = fleetSource;
}
