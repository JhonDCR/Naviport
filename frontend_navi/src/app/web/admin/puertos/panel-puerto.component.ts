import { Component, DestroyRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { countryName, formatDate } from '../../shared/ui/format';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { ViajeMapaComponent } from '../../shared/viajes/viaje-mapa.component';

type Fila = Record<string, unknown>;
const texto = (valor: unknown): string => typeof valor === 'string' ? valor.trim() : '';
const dato = (fila: Fila, clave: string, campo: string): string => isRecord(fila[clave]) ? texto(fila[clave][campo]) : '';
const fecha = (fila: Fila, clave: string): number => Date.parse(dato(fila, 'fechas', clave)) || 0;
const grados = (valor: number, positivo: string, negativo: string): string => `${Math.abs(valor).toFixed(2).replace('.', ',')}° ${valor < 0 ? negativo : positivo}`;

/** Ficha de un puerto: dónde está, cuánto se usa y los viajes en curso que salen o llegan. */
@Component({
  selector: 'app-panel-puerto',
  imports: [PanelDetalleComponent, RouterLink, ViajeMapaComponent],
  template: `
    @let ficha = puerto();
    <app-panel-detalle tipo="Puerto" [titulo]="ficha ? texto(ficha['nombre']) : ''" [contexto]="lugar()" (closed)="puerto.set(null)">
      @if (ficha) {
        @if (destacado(); as viaje) {
          <section class="panel-seccion">
            <h3>{{ viaje['estado'] === 'finalizado' ? 'Último viaje' : 'Viaje en curso' }} · {{ texto(viaje['codigo']) }}</h3>
            <app-viaje-mapa [viaje]="viaje" />
          </section>
        }
        <section class="panel-seccion">
          <h3>Datos del puerto</h3>
          <dl class="g-facts">
            <div><dt>Código</dt><dd>{{ texto(ficha['codigo']) || 'Sin registrar' }}</dd></div>
            <div><dt>Ubicación</dt><dd>{{ ubicacion() }}</dd></div>
            @if (viajes()) {
              <div><dt>Salidas registradas</dt><dd>{{ salidas() }}</dd></div>
              <div><dt>Llegadas registradas</dt><dd>{{ llegadas() }}</dd></div>
            }
          </dl>
        </section>
        <section class="panel-seccion">
          <h3>Viajes sin terminar</h3>
          @if (error()) { <p role="alert">No pudimos consultar sus viajes.</p> }
          @else if (!viajes()) { <p role="status">Consultando…</p> }
          @else {
            <ul class="lista">
              @for (viaje of activos(); track viaje.codigo) {
                <li><a routerLink="/admin/viajes" [queryParams]="{ ver: viaje.codigo }"><span><strong>{{ viaje.titulo }}</strong><small>{{ viaje.codigo }} · {{ viaje.buque }}</small></span><small>{{ viaje.dia }}</small></a></li>
              } @empty { <li>Ninguno por ahora.</li> }
            </ul>
          }
        </section>
      }
      <ng-container panelAcciones>
        @if (ficha) { <button type="button" class="g-button" (click)="editar.emit()">Editar puerto</button> }
      </ng-container>
    </app-panel-detalle>
  `,
  styles: `
    .lista { display: grid; margin: 0; padding: 0; font-size: .9rem; list-style: none; }
    .lista li + li { border-top: 1px solid var(--g-line); }
    .lista a { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-block: 10px; color: inherit; text-decoration: none; }
    .lista a:hover strong { color: var(--web-link); }
    .lista a:focus-visible { outline: var(--web-focus); outline-offset: 2px; }
    .lista strong { display: block; font-weight: 500; }
    .lista small { color: var(--g-muted); font-size: .8rem; }
  `,
})
export class PanelPuertoComponent {
  private readonly api = inject(SessionApi);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  private consulta?: AbortController;
  readonly editar = output<void>();
  readonly texto = texto;
  readonly puerto = signal<Fila | null>(null);
  readonly viajes = signal<Fila[] | null>(null);
  readonly error = signal(false);
  private readonly id = computed(() => texto(this.puerto()?.['_id']));
  readonly lugar = computed(() => { const ficha = this.puerto(); return ficha ? [texto(ficha['ciudad']), countryName(texto(ficha['pais']))].filter(Boolean).join(', ') : ''; });
  readonly ubicacion = computed(() => {
    const ficha = this.puerto();
    const punto = ficha && isRecord(ficha['ubicacion']) ? ficha['ubicacion']['coordinates'] : null;
    return Array.isArray(punto) && punto.every(Number.isFinite) ? `${grados(punto[1], 'N', 'S')}, ${grados(punto[0], 'E', 'O')}` : 'Sin registrar';
  });
  readonly salidas = computed(() => this.viajes()?.filter(viaje => dato(viaje, 'origenId', '_id') === this.id()).length ?? 0);
  readonly llegadas = computed(() => this.viajes()?.filter(viaje => dato(viaje, 'destinoId', '_id') === this.id()).length ?? 0);
  private readonly sinTerminar = computed(() => (this.viajes() ?? []).filter(viaje => viaje['estado'] !== 'finalizado')
    .sort((a, b) => fecha(a, 'llegadaEstimada') - fecha(b, 'llegadaEstimada')));
  readonly destacado = computed(() => this.sinTerminar().find(viaje => viaje['estado'] !== 'programado') ?? this.sinTerminar()[0]
    ?? [...this.viajes() ?? []].sort((a, b) => fecha(b, 'salida') - fecha(a, 'salida'))[0] ?? null);
  readonly activos = computed(() => this.sinTerminar().map(viaje => {
    const llega = dato(viaje, 'destinoId', '_id') === this.id();
    const dia = formatDate(fecha(viaje, llega ? 'llegadaEstimada' : 'salida') || null);
    return {
      codigo: texto(viaje['codigo']), buque: dato(viaje, 'buqueId', 'nombre') || 'Buque por asignar', dia,
      titulo: llega ? `Llega de ${dato(viaje, 'origenId', 'ciudad')}` : `${viaje['estado'] === 'programado' ? 'Saldrá' : 'Salió'} hacia ${dato(viaje, 'destinoId', 'ciudad')}`,
    };
  }));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.consulta?.abort());
  }

  abrir(puerto: Fila): void {
    this.puerto.set(puerto);
    this.viajes.set(null);
    this.error.set(false);
    this.panel().open();
    void this.cargar(texto(puerto['_id']));
  }

  cerrar(): void {
    this.panel().close();
  }

  private async cargar(id: string): Promise<void> {
    this.consulta?.abort();
    const consulta = this.consulta = new AbortController();
    try {
      const viajes = await this.api.list('viajes', consulta.signal);
      if (!consulta.signal.aborted) this.viajes.set(viajes.filter(viaje => dato(viaje, 'origenId', '_id') === id || dato(viaje, 'destinoId', '_id') === id));
    } catch {
      if (!consulta.signal.aborted) this.error.set(true);
    }
  }
}
