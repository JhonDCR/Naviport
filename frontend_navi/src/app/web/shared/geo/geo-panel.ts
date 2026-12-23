import { computed, inject, Injectable, signal } from '@angular/core';
import { resumenBuque } from './geo-buque';
import { GeoEstado } from './geo-estado';
import { etiquetasTipo, type EstadoMapa, type TipoPunto } from './geo.models';

const gravedad: Record<EstadoMapa, number> = { desviado: 0, demorado: 1, transito: 2, puerto: 3 };

/** Panel lateral: pestañas, búsqueda, filtros, indicadores y las listas que resultan. */
@Injectable()
export class GeoPanel {
  private readonly estado = inject(GeoEstado);
  /** Gerencia entra a supervisar la flota; Administración, a gestionar puntos y geocercas. */
  readonly pestana = signal<'flota' | 'puntos' | 'eventos'>(this.estado.modo === 'admin' ? 'puntos' : 'flota');
  readonly busqueda = signal('');
  readonly filtro = signal<EstadoMapa | 'todos'>('todos');
  readonly filtroTipo = signal<TipoPunto | 'todos'>('todos');
  private readonly texto = computed(() => this.busqueda().trim().toLowerCase());
  /** Hay búsqueda o algún filtro aplicado: se ofrece limpiarlos de una vez. */
  readonly hayFiltros = computed(() => !!this.texto() || this.filtro() !== 'todos' || this.filtroTipo() !== 'todos');

  readonly lista = computed(() => {
    this.estado.version();
    const texto = this.texto();
    const filtro = this.filtro();
    return this.estado.buques
      .filter(buque => filtro === 'todos' || buque.estado === filtro)
      .filter(({ viaje }) => !texto || [viaje.buque, viaje.codigo, viaje.origen, viaje.destino, viaje.imo].some(valor => valor.toLowerCase().includes(texto)))
      .sort((a, b) => this.estado.modo === 'gerente' ? gravedad[a.estado] - gravedad[b.estado] : 0)
      .map(resumenBuque);
  });

  readonly conteos = computed(() => {
    this.estado.version();
    const { buques } = this.estado;
    const conteo: Record<EstadoMapa | 'todos', number> = { todos: buques.length, transito: 0, puerto: 0, demorado: 0, desviado: 0 };
    for (const buque of buques) conteo[buque.estado]++;
    return conteo;
  });

  /** Buques que requieren atención: Gerencia los ve primero en la lista y en los indicadores. */
  readonly requierenAtencion = computed(() => this.conteos().demorado + this.conteos().desviado);

  readonly puntosFiltrados = computed(() => {
    const texto = this.texto();
    const tipo = this.filtroTipo();
    return this.estado.puntos()
      .filter(punto => tipo === 'todos' || punto.tipo === tipo)
      .filter(punto => !texto || `${punto.nombre} ${punto.codigo ?? ''} ${etiquetasTipo[punto.tipo]}`.toLowerCase().includes(texto));
  });

  readonly etiquetaFiltroTipo = computed(() => {
    const tipo = this.filtroTipo();
    return tipo === 'todos' ? '' : etiquetasTipo[tipo];
  });

  readonly conteoTipos = computed(() => {
    const conteo: Record<TipoPunto, number> = { puerto: 0, waypoint: 0, control: 0, alerta: 0 };
    for (const punto of this.estado.puntos()) conteo[punto.tipo]++;
    return conteo;
  });

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtro.set('todos');
    this.filtroTipo.set('todos');
  }

  /** Atajo de los indicadores de Gerencia: filtra la flota por estado. */
  verEstado(estado: EstadoMapa | 'todos'): void {
    this.pestana.set('flota');
    this.filtro.set(this.filtro() === estado ? 'todos' : estado);
  }

  /** Atajo de los indicadores de Administración: filtra los puntos por tipo. */
  verTipo(tipo: TipoPunto): void {
    this.pestana.set('puntos');
    this.filtroTipo.set(this.filtroTipo() === tipo ? 'todos' : tipo);
  }
}
