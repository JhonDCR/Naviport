import { Component } from '@angular/core';
import { OperationListComponent } from '../../shared/operacion/operation-list.component';
import { fleetSource } from '../../shared/operacion/operation-sources';

@Component({
  selector: 'app-gerente-flota',
  template: `
    <header class="g-page-head"><h1>Flota</h1></header>
    <app-operation-list [source]="source" role="gerente" />
  `,
  imports: [OperationListComponent],
})
export class GerenteFlotaPage {
  readonly source = fleetSource;
}
