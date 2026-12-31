import { Component } from '@angular/core';
import { ReportWorkspaceComponent } from '../../shared/reportes/report-workspace.component';

@Component({
  selector: 'app-admin-reports',
  imports: [ReportWorkspaceComponent],
  template: '<app-report-workspace />',
})
export class AdminReportsPage {}
