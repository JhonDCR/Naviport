import { Component, DestroyRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { formatDate, formatTonnes } from '../../shared/ui/format';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { ViajeMapaComponent } from '../../shared/viajes/viaje-mapa.component';

type Fila = Record<string, unknown>;
const estados: Record<string, { label: string; tone: string }> = {
  en_ruta: { label: 'En ruta', tone: 'info' }, en_puerto: { label: 'En puerto', tone: 'info' }, retraso: { label: 'Con retraso', tone: 'danger' },
  mantenimiento: { label: 'Mantenimiento', tone: 'pending' }, inactivo: { label: 'Inactivo', tone: 'danger' },
};
const texto = (valor: unknown): string => typeof valor === 'string' ? valor.trim() : '';
const fecha = (fila: Fila, clave: string): number => Date.parse(texto(isRecord(fila['fechas']) ? fila['fechas'][clave] : ''));

/** Ficha de un buque: su viaje actual en el mapa, sus datos, lo que ha navegado y sus mantenimientos. */
@Component({
  selector: 'app-panel-buque',
  imports: [PanelDetalleComponent, RouterLink, ViajeMapaComponent, WebSkeletonComponent],
  template: `
    @let ficha = buque();
    <app-panel-detalle tipo="Buque" [titulo]="ficha ? texto(ficha['nombre']) : ''" [estado]="estado()" [contexto]="ficha ? texto(ficha['imo']) : ''" (closed)="buque.set(null)">
      @if (ficha) {
        @if (viajes() === null && !error()) {
          <section class="panel-seccion"><app-web-skeleton label="Consultando sus viajes…" /></section>
        } @else if (error()) {
          <section class="panel-seccion"><p role="alert">{{ error() }}</p></section>
        } @else if (actual(); as viaje) {
          <section class="panel-seccion">
            <h3>{{ viaje['estado'] === 'programado' ? 'Próximo viaje' : 'Viaje actual' }} · {{ texto(viaje['codigo']) }}</h3>
            <app-viaje-mapa [viaje]="viaje" />
          </section>
        } @else {
          <section class="panel-seccion"><h3>Viaje actual</h3><p>Sin viaje asignado.</p></section>
        }
        <section class="panel-seccion">
          <h3>Datos del buque</h3>
          <dl class="g-facts">
            <div><dt>Capitán</dt><dd>{{ texto(ficha['capitan']) || 'Sin asignar' }}</dd></div>
            <div><dt>Bandera</dt><dd>{{ texto(ficha['bandera']) || 'Sin registrar' }}</dd></div>
            <div><dt>Tipo</dt><dd>{{ texto(ficha['tipo']) || 'Sin registrar' }}</dd></div>
            <div><dt>Capacidad</dt><dd>{{ capacidad() }}</dd></div>
            @if (viajes(); as todos) { <div><dt>Viajes terminados</dt><dd>{{ terminados() }} de {{ todos.length }}</dd></div> }
          </dl>
        </section>
        @if (mantenimientos(); as trabajos) {
          <section class="panel-seccion">
            <h3>Mantenimientos</h3>
            @for (trabajo of trabajos; track trabajo.id) {
              <div class="trabajo">
                <p><strong>{{ trabajo.descripcion }}</strong><small>{{ trabajo.dia }}</small></p>
                <span class="g-status" [attr.data-tone]="trabajo.tone">{{ trabajo.label }}</span>
              </div>
            } @empty { <p>No tiene trabajos registrados.</p> }
            @if (trabajos.length) { <a class="g-link" [routerLink]="mantenimiento()">Ver mantenimientos</a> }
          </section>
        }
      }
      <ng-container panelAcciones>
        @if (ficha) { <button type="button" class="g-button" (click)="cambiar.emit()">{{ accion() }}</button> }
      </ng-container>
    </app-panel-detalle>
  `,
  styles: `
    .trabajo { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
    .trabajo + .trabajo { padding-top: 12px; border-top: 1px solid var(--g-line); }
    .trabajo p { margin: 0; font-size: .9rem; line-height: 1.5; }
    .trabajo strong { font-weight: 500; }
    .trabajo small { display: block; color: var(--g-muted); font-size: .82rem; }
  `,
})
export class PanelBuqueComponent {
  private readonly api = inject(SessionApi);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  private consulta?: AbortController;
  /** Administración edita todos los datos; Gerencia, solo el estado. */
  readonly accion = input('Cambiar estado');
  readonly mantenimiento = input('/gerente/flota/mantenimientos');
  readonly cambiar = output<void>();
  readonly texto = texto;
  readonly buque = signal<Fila | null>(null);
  readonly viajes = signal<Fila[] | null>(null);
  readonly error = signal('');
  private readonly trabajos = signal<Fila[] | null>(null);
  readonly estado = computed(() => {
    const ficha = this.buque();
    return ficha ? estados[texto(ficha['estadoOperativo'])] ?? { label: 'Sin estado', tone: 'neutral' } : null;
  });
  readonly capacidad = computed(() => formatTonnes(Number(this.buque()?.['capacidadToneladas'] ?? NaN)));
  readonly terminados = computed(() => (this.viajes() ?? []).filter(viaje => viaje['estado'] === 'finalizado').length);
  /** El que navega ahora; si no hay, el próximo en zarpar. */
  readonly actual = computed(() => {
    const viajes = this.viajes() ?? [];
    const navegando = viajes.filter(viaje => viaje['estado'] === 'en_ruta' || viaje['estado'] === 'retrasado').sort((a, b) => fecha(b, 'salida') - fecha(a, 'salida'));
    return navegando[0] ?? viajes.filter(viaje => viaje['estado'] === 'programado').sort((a, b) => fecha(a, 'salida') - fecha(b, 'salida'))[0];
  });
  readonly mantenimientos = computed(() => this.trabajos()?.map(fila => {
    const programada = fecha(fila, 'programada');
    const hecho = fila['estado'] === 'completado';
    const vencido = !hecho && programada < Date.now();
    return {
      id: texto(fila['_id']), descripcion: texto(fila['descripcion']), dia: formatDate(programada),
      ...(hecho ? { label: 'Completado', tone: 'success' } : vencido ? { label: 'Vencido', tone: 'danger' } : { label: 'Pendiente', tone: 'pending' }),
    };
  }) ?? null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.consulta?.abort());
  }

  abrir(buque: Fila): void {
    this.buque.set(buque);
    this.viajes.set(null);
    this.trabajos.set(null);
    this.error.set('');
    this.panel().open();
    void this.cargar(texto(buque['_id']));
  }

  cerrar(): void {
    this.panel().close();
  }

  private async cargar(id: string): Promise<void> {
    this.consulta?.abort();
    const consulta = this.consulta = new AbortController();
    const suyo = (fila: Fila) => (isRecord(fila['buqueId']) ? fila['buqueId']['_id'] : fila['buqueId']) === id;
    const [viajes, trabajos] = await Promise.allSettled([this.api.list('viajes', consulta.signal), this.api.list('mantenimientos', consulta.signal)]);
    if (consulta.signal.aborted) return;
    if (viajes.status === 'fulfilled') this.viajes.set(viajes.value.filter(suyo)); else this.error.set('No pudimos consultar sus viajes.');
    if (trabajos.status === 'fulfilled') this.trabajos.set(trabajos.value.filter(suyo));
  }
}
