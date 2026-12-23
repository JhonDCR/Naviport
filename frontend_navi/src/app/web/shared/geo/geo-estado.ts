import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import type { Buque } from './geo-buque';
import type { Figura } from './geo-dibujo';
import { fechaHora } from './geo-textos';
import {
  tiposGerencia, tiposPunto, type BorradorPunto, type CapaMapa, type Contenedor, type EventoGeo, type GeoPunto, type PuertoCatalogo, type TipoPunto,
} from './geo.models';

/**
 * Datos que comparten las piezas del geovisor: flota, puntos, eventos, capas y selección.
 * Se crea con la pantalla (`providers` de `GeoMapaPage`) y se descarta con ella.
 */
@Injectable()
export class GeoEstado {
  private readonly sesion = inject(WebSessionService);
  private readonly cierre = new AbortController();
  /** Se cancela al salir de la pantalla: corta las consultas en curso. */
  readonly vida = this.cierre.signal;

  readonly modo: 'gerente' | 'admin' = inject(ActivatedRoute).snapshot.data['mode'] === 'admin' ? 'admin' : 'gerente';
  readonly esAdmin = computed(() => this.sesion.session()?.usuario.rol === 'admin');
  readonly tiposPermitidos = computed<readonly TipoPunto[]>(() => this.esAdmin() ? tiposPunto : tiposGerencia);

  // La simulación modifica los buques en el sitio varias veces por segundo: `version` avisa a la vista de cada cambio.
  buques: Buque[] = [];
  contenedores = new Map<string, Contenedor[]>();
  readonly version = signal(0);
  readonly enLinea = signal(true);
  readonly puntos = signal<readonly GeoPunto[]>([]);
  readonly catalogo = signal<readonly PuertoCatalogo[]>([]);
  readonly eventos = signal<readonly EventoGeo[]>([]);

  readonly capas = signal<Record<CapaMapa, boolean>>({ rutas: true, estelas: true, corredores: false, historial: true, geocercas: true, puntos: true, calor: false });
  readonly seleccion = signal<{ tipo: 'buque' | 'punto'; id: string } | null>(null);
  /** La ficha lateral del buque: se abre desde la lista o con «Ver detalle»; un clic en el mapa abre solo la ficha flotante. */
  readonly detalleAbierto = signal(false);
  readonly editando = signal(false);
  readonly borrador = signal<(BorradorPunto & { id: string | null }) | null>(null);
  readonly figuras = signal<readonly Figura[]>([]);
  readonly figuraActiva = signal<string | null>(null);

  private readonly inicio = Date.now();
  readonly horasSimuladas = signal(0);
  readonly ahoraSimulado = computed(() => this.inicio + this.horasSimuladas() * 3_600_000);
  readonly relojSimulado = computed(() => fechaHora.format(this.ahoraSimulado()));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cierre.abort());
  }

  flotaCambio(): void {
    this.version.update(v => v + 1);
  }

  buque(id: string): Buque | undefined {
    return this.buques.find(item => item.viaje.id === id);
  }

  punto(id: string): GeoPunto | undefined {
    return this.puntos().find(item => item.id === id);
  }

  /** Identificador del buque seleccionado; `null` si no hay selección o es un punto. */
  buqueActivo(): string | null {
    const seleccion = this.seleccion();
    return seleccion?.tipo === 'buque' ? seleccion.id : null;
  }

  puedeEditar(punto: GeoPunto): boolean {
    return this.tiposPermitidos().includes(punto.tipo);
  }
}
