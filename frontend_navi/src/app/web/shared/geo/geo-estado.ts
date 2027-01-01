import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { distanciaKm } from './geo-math';
import { motivosDe, type Motivo } from './geo-situacion';
import {
  tiposGerencia, tiposPunto, type BorradorPunto, type CapaMapa, type Clima, type GeoPunto, type PuertoPanorama, type TipoPunto, type ViajeMapa,
} from './geo.models';

/** Un punto de tipo puerto y un puerto del catálogo a menos de esto son el mismo lugar. */
const mismoPuertoKm = 60;

export type Seleccion = { tipo: 'buque' | 'puerto' | 'punto'; id: string };

/** Datos que comparten las piezas del mapa. Se crea con la pantalla (`providers` de `GeoMapaPage`) y se descarta con ella. */
@Injectable()
export class GeoEstado {
  private readonly sesion = inject(WebSessionService);
  private readonly cierre = new AbortController();
  /** Se cancela al salir de la pantalla: corta las consultas en curso. */
  readonly vida = this.cierre.signal;

  readonly modo: 'gerente' | 'admin' = inject(ActivatedRoute).snapshot.data['mode'] === 'admin' ? 'admin' : 'gerente';
  readonly esAdmin = computed(() => this.sesion.session()?.usuario.rol === 'admin');
  readonly tiposPermitidos = computed<readonly TipoPunto[]>(() => this.esAdmin() ? tiposPunto : tiposGerencia);

  /** Hora a la que corresponden los datos. */
  readonly ahora = signal(Date.now());
  readonly viajes = signal<readonly ViajeMapa[]>([]);
  readonly puertos = signal<readonly PuertoPanorama[]>([]);
  readonly clima = signal<Clima>({ disponible: true, puntos: [] });
  readonly puntos = signal<readonly GeoPunto[]>([]);

  readonly activos = computed(() => this.viajes().filter(viaje => viaje.estado !== 'terminado'));
  readonly motivos = computed<ReadonlyMap<string, Motivo[]>>(() =>
    new Map(this.activos().map(viaje => [viaje.id, motivosDe(viaje, this.clima().puntos, this.ahora())])));
  /** Zona de cada puerto del catálogo, por el id del puerto: se edita desde el propio puerto. */
  readonly zonaDePuerto = computed<ReadonlyMap<string, GeoPunto>>(() => {
    const propias = this.puntos().filter(punto => punto.tipo === 'puerto');
    return new Map(this.puertos().flatMap(puerto => {
      const zona = propias.find(punto => punto.codigo && punto.codigo === puerto.codigo)
        ?? propias.find(punto => distanciaKm([punto.lng, punto.lat], [puerto.lng, puerto.lat]) < mismoPuertoKm);
      return zona ? [[puerto.id, zona] as const] : [];
    }));
  });
  /** Zonas que no son la de un puerto del catálogo. */
  readonly zonas = computed(() => {
    const dePuerto = new Set([...this.zonaDePuerto().values()].map(punto => punto.id));
    return this.puntos().filter(punto => !dePuerto.has(punto.id));
  });

  readonly capas = signal<Record<CapaMapa, boolean>>({ rutas: true, clima: true, zonas: true, nautica: false });
  readonly seleccion = signal<Seleccion | null>(null);
  readonly editando = signal(false);
  readonly borrador = signal<(BorradorPunto & { id: string | null }) | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cierre.abort());
  }

  readonly buqueActivo = computed(() => {
    const seleccion = this.seleccion();
    return seleccion?.tipo === 'buque' ? this.viaje(seleccion.id) ?? null : null;
  });
  readonly puertoActivo = computed(() => {
    const seleccion = this.seleccion();
    return seleccion?.tipo === 'puerto' ? this.puertos().find(puerto => puerto.id === seleccion.id) ?? null : null;
  });
  readonly puntoActivo = computed(() => {
    const seleccion = this.seleccion();
    return seleccion?.tipo === 'punto' ? this.punto(seleccion.id) ?? null : null;
  });

  viaje(id: string): ViajeMapa | undefined {
    return this.viajes().find(item => item.id === id);
  }

  punto(id: string): GeoPunto | undefined {
    return this.puntos().find(item => item.id === id);
  }

  puedeEditar(punto: GeoPunto): boolean {
    return this.tiposPermitidos().includes(punto.tipo);
  }
}
