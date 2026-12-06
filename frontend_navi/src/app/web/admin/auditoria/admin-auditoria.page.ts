import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { auditSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-admin-auditoria',
  imports: [OperationListComponent],
  template: `
    <p>Filtra los 200 eventos más recientes. Las fechas corresponden a Ecuador continental.</p>
    <app-operation-list [source]="source" role="admin" />
  `,
})
export class AdminAuditoriaPage {
  readonly source = auditSource;
}
