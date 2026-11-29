import { Component } from '@angular/core';
import { accountEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { accountSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-usuarios',
  template: '<app-operation-list [source]="source" [management]="management" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminUsuariosPage {
  readonly management = accountEdit;
  readonly source = accountSource;
}
