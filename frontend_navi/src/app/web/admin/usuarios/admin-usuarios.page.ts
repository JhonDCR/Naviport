import { Component, signal } from '@angular/core';
import { accountEdit } from '../../shared/operacion/operation-edit';
import { OperationListComponent, type RecordRow } from '../../shared/operacion/operation-list.component';
import { accountSource } from '../../shared/operacion/operation-sources';
import { PanelUsuarioComponent } from './panel-usuario.component';

@Component({
  selector: 'app-admin-usuarios',
  template: `
    @let cuenta = abierto();
    <app-operation-list #list [openable]="true" (opened)="abierto.set($event); panel.abrir($event.data)" [source]="source" [management]="management" role="admin" />
    <app-panel-usuario #panel [propia]="!!cuenta && list.isOwnAccount(cuenta)" (editar)="panel.cerrar(); list.request('edit', cuenta)" (cambiarEstado)="panel.cerrar(); list.request('status', cuenta)" />
  `,
  imports: [OperationListComponent, PanelUsuarioComponent],
})
export class AdminUsuariosPage {
  readonly management = accountEdit;
  readonly source = accountSource;
  readonly abierto = signal<RecordRow | undefined>(undefined);
}
