import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { ApiError, SessionApi } from '../api/session-api';
import { DialogCloseComponent } from '../ui/dialog-close.component';
import { aduana, referenceId, type Carga, type EstadoAduana, type Opcion, type TipoCarga } from './carga';

interface Values {
  viajeId: string;
  clienteId: string;
  codigoContenedor: string;
  tipo: TipoCarga;
  pesoToneladas: string;
  numeroPrecinto: string;
  valorFleteUSD: string;
  partidaArancelaria: string;
  estadoAduana: EstadoAduana;
  ubicacionInicial: string;
  cotizacionId: string;
}

const empty: Values = {
  viajeId: '', clienteId: '', codigoContenedor: '', tipo: 'Seco', pesoToneladas: '', numeroPrecinto: '', valorFleteUSD: '',
  partidaArancelaria: '8471.30.00.00', estadoAduana: 'declarado', ubicacionInicial: '', cotizacionId: '',
};

export type CampoCarga = 'viajeId' | 'clienteId' | 'codigoContenedor' | 'pesoToneladas' | 'valorFleteUSD';

/** Error de cada campo, en el orden del formulario; vacío si todo está bien. */
export function erroresCarga(values: Pick<Values, CampoCarga>): Partial<Record<CampoCarga, string>> {
  const positive = (value: string) => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
  const errores: Partial<Record<CampoCarga, string>> = {};
  if (!values.viajeId) errores.viajeId = 'Elige el viaje.';
  if (values.codigoContenedor.trim().length < 3) errores.codigoContenedor = 'Escribe el código del contenedor (3 caracteres o más).';
  if (!values.clienteId.trim()) errores.clienteId = 'Elige el cliente.';
  else if (!/^[a-f\d]{24}$/iu.test(values.clienteId.trim())) errores.clienteId = 'El identificador del cliente tiene 24 caracteres.';
  if (!positive(values.pesoToneladas)) errores.pesoToneladas = 'Escribe el peso en toneladas.';
  if (values.valorFleteUSD.trim() && !positive(values.valorFleteUSD)) errores.valorFleteUSD = 'El flete debe ser cero o más.';
  return errores;
}

/** Ventana para registrar o editar una carga. */
@Component({
  selector: 'app-carga-form',
  imports: [DialogCloseComponent],
  templateUrl: './carga-form.component.html',
  styles: 'fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }',
})
export class CargaFormComponent {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  private readonly dialogRef = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly viajes = input.required<readonly Opcion[]>();
  readonly clientes = input.required<readonly Opcion[]>();
  readonly isAdmin = input.required<boolean>();
  /** Emite el aviso que debe mostrar la página. */
  readonly saved = output<string>();

  readonly tipos: readonly TipoCarga[] = ['Seco', 'Refrigerado'];
  readonly aduana = Object.entries(aduana);
  readonly other = 'otro';
  readonly editing = signal<Carga | null>(null);
  readonly values = signal<Values>(empty);
  readonly otherClient = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  /** Los errores por campo aparecen tras el primer intento de guardar y se van al corregir. */
  private readonly attempted = signal(false);
  private readonly injector = inject(Injector);
  readonly shownErrors = computed(() => this.attempted() ? erroresCarga(this.values()) : {});

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  create(prefill: Partial<Values> = {}): void {
    this.open(null, { ...empty, ...prefill });
  }

  edit(carga: Carga): void {
    this.open(carga, {
      ...empty,
      viajeId: referenceId(carga.viajeId),
      clienteId: referenceId(carga.clienteId),
      codigoContenedor: carga.codigoContenedor,
      tipo: carga.tipo,
      pesoToneladas: String(carga.pesoToneladas ?? ''),
      numeroPrecinto: carga.numeroPrecinto ?? '',
      valorFleteUSD: String(carga.valorFleteUSD ?? ''),
      partidaArancelaria: carga.manifiestoAduanero?.partidaArancelaria ?? '',
      estadoAduana: carga.manifiestoAduanero?.estadoAduana ?? 'declarado',
      cotizacionId: carga.cotizacionId ?? '',
    });
  }

  set<K extends keyof Values>(key: K, value: Values[K]): void {
    this.values.update(values => ({ ...values, [key]: value }));
    this.error.set('');
  }

  chooseClient(value: string): void {
    this.otherClient.set(value === this.other);
    this.set('clienteId', value === this.other ? '' : value);
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    const values = this.values();
    this.error.set('');
    if (Object.keys(erroresCarga(values)).length) {
      this.attempted.set(true);
      afterNextRender(() => this.dialogRef().nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), { injector: this.injector });
      return;
    }

    const editing = this.editing();
    const optional = { numeroPrecinto: values.numeroPrecinto.trim(), partidaArancelaria: values.partidaArancelaria.trim(), cotizacionId: values.cotizacionId.trim() };
    const body = {
      viajeId: values.viajeId,
      clienteId: values.clienteId.trim(),
      codigoContenedor: values.codigoContenedor.trim(),
      tipo: values.tipo,
      pesoToneladas: Number(values.pesoToneladas),
      ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value)),
      ...(values.valorFleteUSD.trim() && { valorFleteUSD: Number(values.valorFleteUSD) }),
      ...(editing ? { estadoAduana: values.estadoAduana } : values.ubicacionInicial.trim() && { ubicacionInicial: values.ubicacionInicial.trim() }),
    };
    this.busy.set(true);
    try {
      await this.api.call(editing ? `cargas/${encodeURIComponent(editing._id)}` : 'cargas', { method: editing ? 'PATCH' : 'POST', body, signal: this.lifetime.signal });
      this.dialogRef().nativeElement.close();
      this.saved.emit(editing ? 'Carga actualizada.' : 'Carga registrada.');
    } catch (failure) {
      if (!this.lifetime.signal.aborted) this.error.set(failure instanceof ApiError ? failure.message : 'No se pudo guardar la carga.');
    } finally {
      this.busy.set(false);
    }
  }

  private open(carga: Carga | null, values: Values): void {
    this.editing.set(carga);
    this.values.set(values);
    this.otherClient.set(!this.isAdmin() && !!values.clienteId && !this.clientes().some(option => option.id === values.clienteId));
    this.error.set('');
    this.attempted.set(false);
    const dialog = this.dialogRef().nativeElement;
    if (!dialog.open) dialog.showModal();
  }
}
