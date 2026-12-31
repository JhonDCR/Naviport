import { Component } from '@angular/core';
import { portEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { portSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-puertos',
  template: '<app-operation-list [source]="source" [management]="management" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminPuertosPage {
  readonly management = portEdit;
  readonly source = portSource;
}
