import { Component, DestroyRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { iniciales } from '../../shared/soporte/conversacion';
import { formatDate, timeAgo } from '../../shared/ui/format';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { auditEvents, type AuditEvent } from '../auditoria/evento-auditoria';

type Fila = Record<string, unknown>;
const texto = (valor: unknown): string => typeof valor === 'string' ? valor.trim() : '';
const roles: Record<string, { nombre: string; puede: string }> = {
  cliente: { nombre: 'Cliente', puede: 'Sigue sus envíos, pide cotizaciones y escribe a soporte.' },
  operador: { nombre: 'Operador', puede: 'Escanea contenedores, registra inspecciones y reporta incidentes desde el teléfono.' },
  gerente: { nombre: 'Gerente', puede: 'Supervisa la operación, atiende las alertas y ve los tableros publicados.' },
  admin: { nombre: 'Administrador', puede: 'Gestiona viajes, buques, cuentas, cotizaciones y tableros.' },
};
const campos: readonly [clave: string, etiqueta: string][] = [
  ['empresa', 'Empresa'], ['ruc', 'RUC'], ['telefono', 'Teléfono'], ['idEmpleado', 'Código de empleado'], ['turno', 'Turno'], ['horarioTurno', 'Horario'], ['direccionLegal', 'Dirección'],
];

/** Ficha de una cuenta: qué puede hacer, sus datos y lo último que hizo. */
@Component({
  selector: 'app-panel-usuario',
  imports: [PanelDetalleComponent],
  template: `
    @let ficha = usuario();
    <app-panel-detalle tipo="Usuario" [titulo]="ficha ? texto(ficha['nombre']) : ''" [contexto]="ficha ? texto(ficha['correo']) : ''"
      [estado]="ficha ? (ficha['activo'] === false ? { label: 'Suspendido', tone: 'danger' } : { label: 'Activo', tone: 'success' }) : null" (closed)="usuario.set(null)">
      @if (ficha) {
        <section class="panel-seccion quien">
          <span class="avatar" aria-hidden="true">{{ iniciales(texto(ficha['nombre'])) }}</span>
          <p><strong>{{ rol().nombre }}</strong>{{ rol().puede }}</p>
        </section>
        <section class="panel-seccion">
          <h3>Datos</h3>
          <dl class="g-facts">
            @for (dato of datos(); track dato.etiqueta) { <div [class.is-wide]="dato.valor.length > 24"><dt>{{ dato.etiqueta }}</dt><dd>{{ dato.valor }}</dd></div> }
          </dl>
        </section>
        <section class="panel-seccion">
          <h3>Actividad reciente</h3>
          @if (error()) { <p role="alert">No pudimos consultar su actividad.</p> }
          @else if (actividad(); as eventos) {
            <ul class="lista">
              @for (evento of eventos; track evento.key) {
                <li><span>{{ evento.action }}@if (evento.times > 1) { <small>{{ evento.times }} veces</small> }</span><time>{{ hace(evento.time) }}</time></li>
              } @empty { <li>Sin actividad en los últimos registros.</li> }
            </ul>
          } @else { <p role="status">Consultando…</p> }
        </section>
      }
      <ng-container panelAcciones>
        @if (ficha) {
          @if (!propia()) {
            <button type="button" class="g-button g-button-secondary" [class.suspender]="ficha['activo'] !== false" (click)="cambiarEstado.emit()">{{ ficha['activo'] === false ? 'Activar cuenta' : 'Suspender cuenta' }}</button>
          }
          <button type="button" class="g-button" (click)="editar.emit()">Editar usuario</button>
        }
      </ng-container>
    </app-panel-detalle>
  `,
  styles: `
    .quien { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 16px; }
    .avatar { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--web-link); color: var(--g-white); font-size: 1.1rem; font-weight: 700; }
    .quien p { margin: 0; color: var(--g-muted); font-size: .9rem; line-height: 1.5; }
    .quien strong { display: block; color: var(--g-ink); font-weight: 600; }
    .suspender { color: var(--web-status-danger); }
    .lista { display: grid; margin: 0; padding: 0; font-size: .9rem; list-style: none; }
    .lista li { display: flex; justify-content: space-between; gap: 14px; padding-block: 9px; }
    .lista li + li { border-top: 1px solid var(--g-line); }
    .lista small { margin-inline-start: 8px; color: var(--g-muted); }
    .lista time { flex: none; color: var(--g-muted); font-size: .84rem; }
  `,
})
export class PanelUsuarioComponent {
  private readonly api = inject(SessionApi);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  private consulta?: AbortController;
  /** La cuenta de la sesión: otro administrador debe suspenderla. */
  readonly propia = input(false);
  readonly editar = output<void>();
  readonly cambiarEstado = output<void>();
  readonly texto = texto;
  readonly iniciales = iniciales;
  readonly hace = timeAgo;
  readonly usuario = signal<Fila | null>(null);
  readonly actividad = signal<AuditEvent[] | null>(null);
  readonly error = signal(false);
  readonly rol = computed(() => roles[texto(this.usuario()?.['rol'])] ?? { nombre: 'Sin rol', puede: '' });
  readonly datos = computed(() => {
    const ficha = this.usuario();
    const perfil = ficha && isRecord(ficha['detallesPerfil']) ? ficha['detallesPerfil'] : {};
    return [
      { etiqueta: 'Cuenta creada', valor: formatDate(texto(ficha?.['createdAt'])) },
      ...campos.flatMap(([clave, etiqueta]) => texto(perfil[clave]) ? [{ etiqueta, valor: texto(perfil[clave]) }] : []),
    ];
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.consulta?.abort());
  }

  abrir(usuario: Fila): void {
    this.usuario.set(usuario);
    this.actividad.set(null);
    this.error.set(false);
    this.panel().open();
    void this.cargar([usuario['_id'], usuario['correo']]);
  }

  cerrar(): void {
    this.panel().close();
  }

  private async cargar(claves: unknown[]): Promise<void> {
    this.consulta?.abort();
    const consulta = this.consulta = new AbortController();
    try {
      const filas = await this.api.list('auth/auditoria?limite=200', consulta.signal);
      if (!consulta.signal.aborted) this.actividad.set(auditEvents(filas.filter(fila => claves.includes(fila['usuarioId'])), new Map()).slice(0, 6));
    } catch {
      if (!consulta.signal.aborted) this.error.set(true);
    }
  }
}
