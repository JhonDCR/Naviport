import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WebSessionService } from '../acceso/web-session.service';
import { readWebData, webRequest } from '../shared/api/web-api';
import { formatTonnes } from '../shared/ui/format';
import { PanelDetalleComponent } from '../shared/ui/panel-detalle.component';
import { WebSkeletonComponent } from '../shared/ui/web-skeleton.component';
import { arrivalNote, capital, shipmentPhoto, shipmentState, shipmentTone, type EnvioWeb } from './envio';
import { HistorialEnvioComponent, type DetalleEnvio } from './historial-envio.component';
import { RutaEnvioComponent } from './ruta-envio.component';

/** Vista rápida de un envío en el panel lateral, sin salir de la lista ni del calendario. */
@Component({
  selector: 'app-panel-envio',
  imports: [HistorialEnvioComponent, PanelDetalleComponent, RouterLink, RutaEnvioComponent, WebSkeletonComponent],
  template: `
    @let envio = abierto();
    @let ficha = detalle();
    <app-panel-detalle tipo="Envío" [titulo]="envio?.codigoContenedor ?? ''" [estado]="envio ? { label: estado(envio.viaje), tone: tono(envio.viaje) } : null"
      [contexto]="nota()" (closed)="cerrar()">
      @if (envio) {
        <img class="foto" [src]="foto(envio.viaje)" alt="" width="900" height="600" decoding="async">
        <section class="panel-seccion">
          <app-ruta-envio [voyage]="envio.viaje" [departs]="envio.viaje.salida" [arrives]="envio.viaje.llegadaEstimada" />
        </section>
        <section class="panel-seccion">
          <dl class="g-facts">
            <div><dt>Buque</dt><dd>{{ envio.viaje.buque === 'N/A' ? 'Por confirmar' : envio.viaje.buque }}</dd></div>
            <div><dt>Tipo de contenedor</dt><dd>{{ capital(envio.tipo) }}</dd></div>
            @if (ficha) {
              <div><dt>Peso</dt><dd>{{ toneladas(ficha.pesoToneladas) }}</dd></div>
              <div><dt>Precinto</dt><dd>{{ ficha.numeroPrecinto || 'Por confirmar' }}</dd></div>
            }
          </dl>
        </section>
        <section class="panel-seccion">
          <h3>Últimos movimientos</h3>
          @if (ficha) {
            <app-historial-envio [envio]="ficha" [inicial]="3" />
          } @else if (error()) {
            <p role="alert">{{ error() }}</p>
            <button type="button" class="btn" (click)="cargar(envio.id)">Reintentar</button>
          } @else {
            <app-web-skeleton label="Cargando movimientos…" />
          }
        </section>
      }
      <ng-container panelAcciones>
        @if (envio) {
          <a class="btn" routerLink="/portal-cliente/soporte" [queryParams]="{ contenedor: envio.codigoContenedor }">Preguntar</a>
          <a class="btn btn-primary" [routerLink]="['/portal-cliente/envios', envio.id]">Ver seguimiento completo</a>
        }
      </ng-container>
    </app-panel-detalle>
  `,
  styles: `
    .foto { display: block; width: calc(100% + 2 * var(--panel-x)); max-width: none; height: 190px; margin-inline: calc(var(--panel-x) * -1); object-fit: cover; }
    .panel-seccion:first-of-type { padding-block: 24px; }
    .panel-seccion app-historial-envio { padding-top: 6px; }
  `,
})
export class PanelEnvioComponent {
  private readonly session = inject(WebSessionService).session;
  private readonly panel = viewChild.required(PanelDetalleComponent);
  private consulta: AbortController | null = null;
  /** Envío a la vista; la lista lo usa para marcar su fila. */
  readonly abierto = signal<EnvioWeb | null>(null);
  readonly detalle = signal<DetalleEnvio | null>(null);
  readonly error = signal('');
  readonly capital = capital;
  readonly estado = shipmentState;
  readonly tono = shipmentTone;
  readonly foto = shipmentPhoto;
  readonly toneladas = formatTonnes;
  readonly nota = computed(() => {
    const viaje = this.abierto()?.viaje;
    if (!viaje) return '';
    const llegada = Date.parse(viaje.llegadaEstimada ?? '');
    return [arrivalNote(Number.isFinite(llegada) ? llegada : null, viaje.estado), viaje.codigo !== 'N/A' && `Viaje ${viaje.codigo}`].filter(Boolean).join(' · ');
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.consulta?.abort());
  }

  abrir(envio: EnvioWeb): void {
    this.abierto.set(envio);
    this.panel().open();
    void this.cargar(envio.id);
  }

  cerrar(): void {
    this.consulta?.abort();
    this.abierto.set(null);
  }

  async cargar(id: string): Promise<void> {
    this.consulta?.abort();
    const consulta = this.consulta = new AbortController();
    this.detalle.set(null);
    this.error.set('');
    try {
      const response = await webRequest(`cargas/${encodeURIComponent(id)}`, { token: this.session()?.accessToken, signal: consulta.signal });
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!consulta.signal.aborted) this.detalle.set(data as DetalleEnvio);
    } catch {
      if (!consulta.signal.aborted) this.error.set('No pudimos cargar los movimientos.');
    }
  }
}
