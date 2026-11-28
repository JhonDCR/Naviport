import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-gerente-alertas',
  template: `
    <header class="g-page-head"><h1>Alertas operativas</h1></header>
    <section class="g-panel" aria-label="Integración pendiente">
      <p>El listado de alertas está pendiente de integración. Puedes consultar los incidentes recientes en el resumen operativo.</p>
      <a class="g-link" routerLink="/gerente/resumen-operativo">Abrir resumen operativo</a>
    </section>
  `,
  imports: [RouterLink],
})
export class GerenteAlertasPage {}
