import { Component, booleanAttribute, computed, input, linkedSignal } from '@angular/core';
import { siguientePaso } from '../../shared/siguiente-paso';
import { capital, dayLabel, portCity, shipmentDate, timeLabel, type EnvioWeb, type Viaje } from './envio';

export interface DetalleEnvio extends Omit<EnvioWeb, 'viaje'> {
  pesoToneladas: number;
  viaje: (Viaje & { origenPunto?: [number, number] | null; destinoPunto?: [number, number] | null; fechas?: { salida?: string; llegadaEstimada?: string; llegadaReal?: string } }) | null;
  numeroPrecinto: string | null;
  eventos: { estado: string; fecha: string; ubicacion: string; descripcion: string | null; completado: boolean }[];
}

export function llegadaDe(envio: DetalleEnvio): number | null {
  const fechas = envio.viaje?.fechas;
  return shipmentDate(fechas?.llegadaReal) ?? shipmentDate(fechas?.llegadaEstimada);
}

/** Qué se sabe de un movimiento: su hora si ocurrió, o si sigue previsto o su fecha pasó sin confirmarse. */
function marca(hecho: boolean, fecha: number | null): string {
  if (fecha === null) return '';
  if (hecho) return timeLabel(fecha);
  return fecha < Date.now() ? 'Sin confirmar' : 'Previsto';
}

/**
 * Historial de un envío, del movimiento más reciente al más antiguo. Si todo lo registrado ya ocurrió, empieza por
 * el siguiente paso: el zarpe o el arribo con su fecha prevista. Lo usan el panel lateral y la página del envío.
 */
@Component({
  selector: 'app-historial-envio',
  template: `
    @if (total()) {
      <ol>
        @if (siguiente(); as paso) {
          <li class="pendiente siguiente" [class.tarde]="paso.tarde">
            <p class="etiqueta">Siguiente paso</p>
            <h4>{{ paso.titulo }}</h4>
            <p class="fecha">{{ paso.fecha === null ? 'Fecha por confirmar' : dia(paso.fecha) + ' · ' + paso.marca }}</p>
            <p>{{ paso.detalle }}</p>
          </li>
        }
        @for (evento of visibles(); track $index) {
          <li [class.pendiente]="!evento.completado" [class.ultimo]="evento === ultimo() && envio().viaje?.estado !== 'finalizado'">
            <h4>{{ evento.nombre }}</h4>
            <p class="fecha">{{ evento.momento === null ? 'Fecha por confirmar' : dia(evento.momento) + ' · ' + evento.marca }} · {{ evento.ubicacion }}</p>
            @if (evento.descripcion) { <p>{{ evento.descripcion }}</p> }
          </li>
        }
      </ol>
      @if (linea().length > visibles().length) {
        <button type="button" class="btn" (click)="cuantos.set(linea().length)">Ver los {{ linea().length }} movimientos</button>
      }
    } @else {
      <p>Todavía no hay movimientos registrados.</p>
    }
  `,
  styles: `
    :host { display: block; }
    ol { margin: 0; padding: 0; list-style: none; }
    li { position: relative; padding: 0 0 24px 34px; overflow-wrap: anywhere; }
    li:last-child { padding-bottom: 0; }
    li::before { content: ''; position: absolute; top: 24px; bottom: 0; left: 8px; width: 2px; border-radius: 1px; background: var(--web-line); }
    li:last-child::before { display: none; }
    li::after { content: ''; position: absolute; top: 5px; left: 3px; box-sizing: border-box; width: 12px; height: 12px; border: 2px solid var(--web-status-success); border-radius: 50%; background: var(--web-status-success); }
    .pendiente::after { border-color: var(--g-muted); background: var(--navi-surface-card); }
    .ultimo::after { border-color: var(--web-action); background: var(--web-action); box-shadow: 0 0 0 4px color-mix(in srgb, var(--web-action) 22%, transparent); }
    .siguiente::after { top: 4px; border-color: var(--web-link); }
    .tarde::after { border-color: var(--web-status-danger); }
    h4 { margin: 0; font-size: .96rem; font-weight: 600; line-height: 1.45; }
    p { margin: 2px 0 0; color: var(--g-muted); font-size: .87rem; line-height: 1.55; }
    .etiqueta { margin: 0; color: var(--web-link); font-size: .8rem; font-weight: 600; }
    .tarde .etiqueta { color: var(--web-status-danger); }
    .btn { width: 100%; margin-top: 18px; }
  `,
})
export class HistorialEnvioComponent {
  readonly envio = input.required<DetalleEnvio>();
  /** Movimientos que se ven antes de «Ver los N movimientos». */
  readonly inicial = input(5);
  /** Muestra todos los movimientos, sin botón. */
  readonly todo = input(false, { transform: booleanAttribute });
  readonly dia = dayLabel;
  readonly cuantos = linkedSignal<unknown, number>({ source: () => [this.envio(), this.inicial()], computation: () => this.inicial() });

  /** Lo registrado más el zarpe y la llegada que el viaje da por hechos, para que ningún paso falte. */
  readonly linea = computed(() => [...(this.envio().eventos ?? []), ...this.deducidos()].map(evento => {
    const momento = shipmentDate(evento.fecha);
    return { ...evento, momento, nombre: capital(evento.estado.replaceAll('_', ' ')), marca: marca(evento.completado, momento) };
  }).sort((a, b) => (b.momento ?? 0) - (a.momento ?? 0)));
  private readonly deducidos = computed<DetalleEnvio['eventos']>(() => {
    const viaje = this.envio().viaje;
    if (!viaje || viaje.id === null || viaje.estado === 'programado') return [];
    const hay = (paso: RegExp) => (this.envio().eventos ?? []).some(({ estado }) => paso.test(estado));
    const [origen, destino] = [portCity(viaje.origen), portCity(viaje.destino)];
    const pasos: DetalleEnvio['eventos'] = [];
    if (viaje.fechas?.salida && origen && !hay(/zarp|salida|bordo|embarcad|ruta|tr[aá]nsito/i)) {
      pasos.push({ estado: `Zarpe desde ${origen}`, fecha: viaje.fechas.salida, ubicacion: origen, descripcion: null, completado: true });
    }
    const llegada = viaje.fechas?.llegadaReal ?? viaje.fechas?.llegadaEstimada;
    if (viaje.estado === 'finalizado' && llegada && destino && !hay(/arrib|lleg|desembar|entreg/i)) {
      pasos.push({ estado: `Llegada a ${destino}`, fecha: llegada, ubicacion: destino, descripcion: null, completado: true });
    }
    return pasos;
  });
  readonly visibles = computed(() => this.todo() ? this.linea() : this.linea().slice(0, this.cuantos()));
  readonly ultimo = computed(() => this.linea().find(evento => evento.completado));
  readonly siguiente = computed(() => {
    const viaje = this.envio().viaje;
    if (!viaje || viaje.id === null || this.linea().some(evento => !evento.completado)) return null;
    const paso = siguientePaso({
      estado: viaje.estado, origen: portCity(viaje.origen), destino: portCity(viaje.destino),
      salida: shipmentDate(viaje.fechas?.salida), llegada: llegadaDe(this.envio()),
    });
    return paso && { ...paso, tarde: viaje.estado === 'retrasado', marca: marca(false, paso.fecha) };
  });
  readonly total = computed(() => this.linea().length + (this.siguiente() ? 1 : 0));
}
