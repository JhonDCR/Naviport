import { computed, inject, Injectable, signal } from '@angular/core';
import { normalizar } from '../../../shared/geo/rutas-maritimas';
import { GeoEstado } from './geo-estado';
import { etiquetasTipo, type EstadoActivo, type ViajeMapa } from './geo.models';

export type FiltroFlota = EstadoActivo | 'todos' | 'revisar';

/** Panel lateral: pestañas, búsqueda, filtros y las listas que resultan. El mapa muestra los mismos buques que la lista. */
@Injectable()
export class GeoPanel {
  private readonly estado = inject(GeoEstado);
  readonly pestana = signal<'flota' | 'puertos' | 'zonas' | 'registro'>('flota');
  readonly busqueda = signal('');
  readonly filtro = signal<FiltroFlota>('todos');
  private readonly texto = computed(() => normalizar(this.busqueda().trim()));

  private coincide(...valores: (string | null)[]): boolean {
    const texto = this.texto();
    return !texto || valores.some(valor => valor && normalizar(valor).includes(texto));
  }

  private cumple(viaje: ViajeMapa, filtro: FiltroFlota): boolean {
    return filtro === 'todos' || (filtro === 'revisar' ? !!this.estado.motivos().get(viaje.id)?.length : viaje.estado === filtro);
  }

  readonly buques = computed(() => {
    const motivos = this.estado.motivos();
    const peso = (viaje: ViajeMapa) => (motivos.get(viaje.id) ?? []).reduce((suma, motivo) => suma + (motivo.nivel === 'alta' ? 10 : 1), 0);
    return this.estado.activos()
      .filter(viaje => this.cumple(viaje, this.filtro()))
      .filter(viaje => this.coincide(viaje.buque.nombre, viaje.codigo, viaje.buque.imo, viaje.origen.ciudad, viaje.destino.ciudad, ...viaje.carga.clientes))
      .map(viaje => ({ viaje, motivos: motivos.get(viaje.id) ?? [] }))
      .sort((a, b) => peso(b.viaje) - peso(a.viaje) || (a.viaje.llegadaCalculada ?? Infinity) - (b.viaje.llegadaCalculada ?? Infinity));
  });
  /** Buques que se dibujan; `null` = todos. */
  readonly visibles = computed(() => this.pestana() === 'flota' && (this.texto() || this.filtro() !== 'todos') ? new Set(this.buques().map(({ viaje }) => viaje.id)) : null);

  readonly conteos = computed(() => {
    const activos = this.estado.activos();
    const contar = (filtro: FiltroFlota) => activos.filter(viaje => this.cumple(viaje, filtro)).length;
    return { todos: activos.length, revisar: contar('revisar'), navegando: contar('navegando'), retrasado: contar('retrasado'), programado: contar('programado') };
  });

  readonly puertos = computed(() => this.estado.puertos()
    .filter(puerto => this.coincide(puerto.nombre, puerto.ciudad, puerto.pais, puerto.codigo))
    .sort((a, b) => b.llegan.length + b.salen.length - a.llegan.length - a.salen.length || a.ciudad.localeCompare(b.ciudad, 'es')));

  readonly zonas = computed(() => this.estado.zonas().filter(punto => this.coincide(punto.nombre, punto.codigo, etiquetasTipo[punto.tipo])));

  limpiar(): void {
    this.busqueda.set('');
    this.filtro.set('todos');
  }
}
