import { Component, DestroyRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { tripStatusLabels } from '../../shared/paneles/board-data';
import { formatMoney, formatNumber, formatPercent, formatTonnes, plural } from '../../shared/ui/format';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { ViajeMapaComponent } from '../../shared/viajes/viaje-mapa.component';

type Fila = Record<string, unknown>;
const texto = (valor: unknown): string => typeof valor === 'string' ? valor.trim() : '';
const cifra = (valor: unknown): number | null => typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
const tonos: Record<string, string> = { en_ruta: 'info', programado: 'pending', finalizado: 'success', retrasado: 'danger' };
const visibles = 5;

/** Ficha de un viaje: su ruta en el globo, los datos de navegación, el resultado económico y las cargas que lleva. */
@Component({
  selector: 'app-panel-viaje',
  imports: [PanelDetalleComponent, RouterLink, ViajeMapaComponent],
  template: `
    @let ficha = viaje();
    <app-panel-detalle tipo="Viaje" [titulo]="ficha ? texto(ficha['codigo']) : ''" [estado]="estado()" [contexto]="buque()" (closed)="viaje.set(null)">
      @if (ficha) {
        <section class="panel-seccion"><app-viaje-mapa [viaje]="ficha" /></section>
        <section class="panel-seccion">
          <h3>Navegación</h3>
          <dl class="g-facts">
            <div><dt>Capitán</dt><dd>{{ texto(ficha['capitanAsignado']) || 'Sin asignar' }}</dd></div>
            <div><dt>Velocidad</dt><dd>{{ velocidad() }}</dd></div>
            <div><dt>Contenedores</dt><dd>{{ resumen().contenedores }}</dd></div>
            <div><dt>Peso</dt><dd>{{ resumen().toneladas }}</dd></div>
          </dl>
        </section>
        @if (resultado(); as dinero) {
          <section class="panel-seccion">
            <h3>Resultado estimado</h3>
            <div class="barra" aria-hidden="true"><i [style.width.%]="dinero.parte"></i></div>
            <dl class="g-facts">
              <div><dt>Ingresos</dt><dd>{{ dinero.ingresos }}</dd></div>
              <div><dt>Costo operativo</dt><dd>{{ dinero.costo }}</dd></div>
              <div><dt>{{ dinero.pierde ? 'Pérdida' : 'Ganancia' }}</dt><dd [class.pierde]="dinero.pierde">{{ dinero.ganancia }}</dd></div>
              <div><dt>Margen</dt><dd>{{ dinero.margen }}</dd></div>
            </dl>
          </section>
        }
        <section class="panel-seccion">
          <h3>Cargas registradas</h3>
          @if (error()) {
            <p role="alert">No pudimos consultar las cargas de este viaje.</p>
          } @else if (cargas(); as lista) {
            @if (lista.length) {
              <ul class="lista">
                @for (carga of lista.slice(0, visibles); track carga.codigo) {
                  <li><span><strong>{{ carga.codigo }}</strong><small>{{ carga.cliente }}</small></span><span>{{ carga.peso }}</span></li>
                }
              </ul>
              <a class="g-link" routerLink="/admin/cargas" [queryParams]="{ q: texto(ficha['codigo']) }">{{ lista.length > visibles ? 'Ver las ' + lista.length : 'Abrir en Cargas' }}</a>
            } @else { <p>Ninguna todavía.</p> }
          } @else { <p role="status">Consultando…</p> }
        </section>
      }
      <ng-container panelAcciones>
        @if (ficha) { <button type="button" class="g-button" (click)="editar.emit()">Editar viaje</button> }
      </ng-container>
    </app-panel-detalle>
  `,
  styles: `
    .barra { height: 10px; overflow: hidden; border-radius: 5px; background: var(--web-link); }
    .barra i { display: block; height: 100%; background: var(--g-line); }
    .pierde { color: var(--web-status-danger); }
    .lista { display: grid; margin: 0; padding: 0; list-style: none; }
    .lista li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-block: 9px; font-size: .9rem; }
    .lista li + li { border-top: 1px solid var(--g-line); }
    .lista strong { font-weight: 500; }
    .lista small { display: block; color: var(--g-muted); font-size: .8rem; }
  `,
})
export class PanelViajeComponent {
  private readonly api = inject(SessionApi);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  private consulta?: AbortController;
  readonly editar = output<void>();
  readonly texto = texto;
  readonly visibles = visibles;
  readonly viaje = signal<Fila | null>(null);
  readonly cargas = signal<{ codigo: string; cliente: string; peso: string }[] | null>(null);
  readonly error = signal(false);
  readonly estado = computed(() => {
    const estado = texto(this.viaje()?.['estado']);
    return estado ? { label: tripStatusLabels[estado as keyof typeof tripStatusLabels] ?? 'Sin estado', tone: tonos[estado] ?? 'neutral' } : null;
  });
  readonly buque = computed(() => { const buque = this.viaje()?.['buqueId']; return isRecord(buque) ? texto(buque['nombre']) : ''; });
  readonly velocidad = computed(() => { const nudos = cifra(this.viaje()?.['velocidadNudos']); return nudos === null ? 'Sin registrar' : plural(nudos, 'nudo', 'nudos'); });
  readonly resumen = computed(() => {
    const datos = this.viaje()?.['resumenCarga'];
    const leer = (clave: string) => isRecord(datos) ? cifra(datos[clave]) ?? 0 : 0;
    return { contenedores: formatNumber(leer('contenedores')), toneladas: formatTonnes(leer('toneladas')) };
  });
  readonly resultado = computed(() => {
    const datos = this.viaje()?.['finanzas'];
    const [ingresos, costo] = isRecord(datos) ? [cifra(datos['ingresosEstimadosUSD']) ?? 0, cifra(datos['costoOperativoUSD']) ?? 0] : [0, 0];
    if (!ingresos && !costo) return null;
    const ganancia = ingresos - costo;
    return {
      ingresos: formatMoney(ingresos), costo: formatMoney(costo), ganancia: formatMoney(Math.abs(ganancia)), pierde: ganancia < 0,
      margen: ingresos ? formatPercent(100 * ganancia / ingresos) : 'Sin ingresos', parte: ingresos ? Math.min(100, 100 * costo / ingresos) : 100,
    };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.consulta?.abort());
  }

  abrir(viaje: Fila): void {
    this.viaje.set(viaje);
    this.cargas.set(null);
    this.error.set(false);
    this.panel().open();
    void this.cargar(texto(viaje['_id']));
  }

  cerrar(): void {
    this.panel().close();
  }

  private async cargar(id: string): Promise<void> {
    this.consulta?.abort();
    const consulta = this.consulta = new AbortController();
    try {
      const filas = await this.api.list('cargas', consulta.signal);
      if (consulta.signal.aborted) return;
      this.cargas.set(filas.filter(fila => (isRecord(fila['viajeId']) ? fila['viajeId']['_id'] : fila['viajeId']) === id).map(fila => ({
        codigo: texto(fila['codigoContenedor']), cliente: isRecord(fila['clienteId']) ? texto(fila['clienteId']['nombre']) : 'Cliente sin registrar',
        peso: formatTonnes(cifra(fila['pesoToneladas'])),
      })));
    } catch {
      if (!consulta.signal.aborted) this.error.set(true);
    }
  }
}
