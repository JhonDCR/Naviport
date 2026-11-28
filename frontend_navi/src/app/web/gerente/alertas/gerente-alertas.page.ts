import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { alertSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-gerente-alertas',
  template: `
    <header class="g-page-head"><h1>Alertas operativas</h1></header>
    <app-operation-list [source]="source" role="gerente" />
  `,
  imports: [OperationListComponent],
})
export class GerenteAlertasPage {
  readonly source = alertSource;
}
