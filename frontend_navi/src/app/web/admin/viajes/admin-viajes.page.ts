import { Component, signal } from '@angular/core';
import { tripEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent, type RecordRow } from '../../shared/operacion/operation-list.component';
import { tripSource } from '../../shared/operacion/operation-sources';
import { PanelViajeComponent } from './panel-viaje.component';

@Component({
  selector: 'app-admin-viajes',
  template: `
    <app-operation-list #list [openable]="true" (opened)="abierto.set($event); panel.abrir($event.data)" [source]="source" [management]="management" role="admin" />
    <app-panel-viaje #panel (editar)="panel.cerrar(); list.request('edit', abierto())" />
  `,
  imports: [OperationListComponent, PanelViajeComponent],
})
export class AdminViajesPage {
  readonly management = tripEdit;
  readonly source = tripSource;
  readonly abierto = signal<RecordRow | undefined>(undefined);
}
