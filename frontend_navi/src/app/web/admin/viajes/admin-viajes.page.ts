import { Component } from '@angular/core';
import { tripEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { tripSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-viajes',
  template: '<app-operation-list [source]="source" [management]="management" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminViajesPage {
  readonly management = tripEdit;
  readonly source = tripSource;
}
