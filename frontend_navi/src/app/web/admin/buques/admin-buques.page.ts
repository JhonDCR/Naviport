import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-buques',
  template: '<app-operation-list [source]="source" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminBuquesPage {
  readonly source = fleetSource;
}
