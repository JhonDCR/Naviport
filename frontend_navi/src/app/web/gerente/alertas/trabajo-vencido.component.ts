import { Component, effect, inject, input, signal } from '@angular/core';
import { SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { DibujoBuqueTallerComponent } from '../../shared/mantenimientos/dibujo-buque-taller.component';
import { daysFromToday, formatDate, plural, sentence } from '../../shared/ui/format';

interface Trabajo { id: string; nombre: string; tipo: string; fecha: string; atraso: string; responsable: string }
const texto = (valor: unknown): string => typeof valor === 'string' ? valor.trim() : '';

/** Detalle de una alerta de mantenimiento: el buque en el taller y qué trabajo se pasó de fecha. */
@Component({
  selector: 'app-trabajo-vencido',
  imports: [DibujoBuqueTallerComponent],
  template: `
    <section class="panel-seccion"><app-dibujo-buque-taller /></section>
    @for (trabajo of trabajos(); track trabajo.id) {
      <section class="panel-seccion">
        <h3>{{ trabajo.nombre }}</h3>
        <dl class="g-facts">
          <div><dt>Programado para</dt><dd>{{ trabajo.fecha }}</dd></div>
          <div><dt>Atraso</dt><dd>{{ trabajo.atraso }}</dd></div>
          <div><dt>Tipo</dt><dd>{{ trabajo.tipo }}</dd></div>
          <div><dt>Responsable</dt><dd>{{ trabajo.responsable }}</dd></div>
        </dl>
      </section>
    }
  `,
})
export class TrabajoVencidoComponent {
  private readonly api = inject(SessionApi);
  /** IMO del buque, tal como viene en la referencia de la alerta. */
  readonly imo = input.required<string>();
  readonly trabajos = signal<Trabajo[]>([]);

  constructor() {
    effect(onCleanup => {
      const consulta = new AbortController();
      onCleanup(() => consulta.abort());
      this.trabajos.set([]);
      void this.cargar(this.imo(), consulta.signal);
    });
  }

  private async cargar(imo: string, signal: AbortSignal): Promise<void> {
    try {
      const filas = await this.api.list('mantenimientos', signal);
      if (signal.aborted) return;
      this.trabajos.set(filas.flatMap(fila => {
        const fecha = Date.parse(texto(isRecord(fila['fechas']) ? fila['fechas']['programada'] : ''));
        if (!isRecord(fila['buqueId']) || fila['buqueId']['imo'] !== imo || fila['estado'] === 'completado' || !(fecha < Date.now())) return [];
        const dias = -daysFromToday(fecha);
        return [{
          id: texto(fila['_id']), nombre: texto(fila['descripcion']) || 'Mantenimiento', tipo: sentence(texto(fila['tipo'])),
          fecha: formatDate(fecha), atraso: dias ? plural(dias, 'día', 'días') : 'Vence hoy', responsable: texto(fila['responsable']) || 'Sin asignar',
        }];
      }));
    } catch { /* El dibujo y las acciones bastan: los datos también están en Mantenimientos. */ }
  }
}
