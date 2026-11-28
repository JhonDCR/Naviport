import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { accountSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-usuarios',
  template: '<app-operation-list [source]="source" role="admin" />',
  imports: [OperationListComponent],
})
export class AdminUsuariosPage {
  readonly source = accountSource;
}
