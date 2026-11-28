import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { tripSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-viajes',
  template: '<app-operation-list [source]="source" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminViajesPage {
  readonly source = tripSource;
}
