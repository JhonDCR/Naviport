import { Component, signal } from '@angular/core';
import { portEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent, type RecordRow } from '../../shared/operacion/operation-list.component';
import { portSource } from '../../shared/operacion/operation-sources';
import { PanelPuertoComponent } from './panel-puerto.component';

@Component({
  selector: 'app-admin-puertos',
  template: `
    <app-operation-list #list [openable]="true" (opened)="abierto.set($event); panel.abrir($event.data)" [source]="source" [management]="management" role="admin" />
    <app-panel-puerto #panel (editar)="panel.cerrar(); list.request('edit', abierto())" />
  `,
  imports: [OperationListComponent, PanelPuertoComponent],
})
export class AdminPuertosPage {
  readonly management = portEdit;
  readonly source = portSource;
  readonly abierto = signal<RecordRow | undefined>(undefined);
}
