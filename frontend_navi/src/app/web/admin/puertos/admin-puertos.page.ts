import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { portSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-puertos',
  template: '<app-operation-list [source]="source" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminPuertosPage {
  readonly source = portSource;
}
