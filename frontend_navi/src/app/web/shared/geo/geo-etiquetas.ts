import { inject, Injectable } from '@angular/core';
import type { Marker } from 'maplibre-gl';
import { GeoEstado } from './geo-estado';
import { agrupar } from './geo-grupos';
import { GeoLienzo } from './geo-lienzo';

export interface Caja { x1: number; x2: number; y1: number; y2: number }

/** Las zonas solo muestran su nombre al acercarse; buques y puertos, desde la vista general. */
const zoomZona = 3.2;
/** Desde este acercamiento los buques encimados están en el mismo muelle: se ponen uno al lado del otro. */
export const zoomMuelle = 8;
const encimadosPx = 20;

export function choca(caja: Caja, ocupadas: readonly Caja[]): boolean {
  return ocupadas.some(otra => caja.x1 < otra.x2 && caja.x2 > otra.x1 && caja.y1 < otra.y2 && caja.y2 > otra.y1);
}

/** Nombres sobre el mapa sin solaparse: primero el elegido, luego buques, puertos y zonas. El que no cabe se oculta. */
@Injectable()
export class GeoEtiquetas {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private pendiente = false;
  /** Buques de cada grupo, por el id del que lo encabeza. */
  readonly grupos = new Map<string, string[]>();

  /** Reparte los nombres en el siguiente fotograma, una sola vez aunque se pida varias. */
  programar(): void {
    if (this.pendiente) return;
    this.pendiente = true;
    requestAnimationFrame(() => {
      this.pendiente = false;
      this.repartir();
    });
  }

  private repartir(): void {
    const mapa = this.lienzo.mapa;
    if (!mapa) return;
    const elegido = this.estado.seleccion()?.id ?? this.estado.borrador()?.id;
    const conPuerto = new Map(this.estado.puertos().map(puerto => [puerto.id, puerto.llegan.length + puerto.salen.length]));
    const candidatos: { id: string; marcador: Marker; orden: number; minimo: number; bajo: number }[] = [
      ...[...this.lienzo.marcadoresBuque].map(([id, marcador]) => ({ id, marcador, orden: 1, minimo: 0, bajo: 22 })),
      ...[...this.lienzo.marcadoresPuerto].map(([id, marcador]) => ({ id, marcador, orden: conPuerto.get(id) ? 2 : 3, minimo: 0, bajo: 9 })),
      ...[...this.lienzo.marcadoresPunto].map(([id, marcador]) => ({ id, marcador, orden: 4, minimo: zoomZona, bajo: 0 })),
    ];
    this.agruparBuques(elegido);
    // Un nombre tampoco se pone encima de otro buque.
    const buques = [...this.lienzo.marcadoresBuque].filter(([, marcador]) => !marcador.getElement().classList.contains('geo-agrupado')).map(([id, marcador]) => ({ id, ...mapa.project(marcador.getLngLat()) }));
    const ocupadas: Caja[] = [];
    candidatos.sort((a, b) => Number(b.id === elegido) - Number(a.id === elegido) || a.orden - b.orden);
    for (const { id, marcador, minimo, bajo } of candidatos) {
      const elemento = marcador.getElement();
      if (elemento.classList.contains('geo-agrupado')) continue;
      const etiqueta = elemento.lastElementChild as HTMLElement | null;
      if (!etiqueta) continue;
      const { x, y } = mapa.project(marcador.getLngLat());
      const mitad = etiqueta.offsetWidth / 2 + 3;
      const caja = { x1: x - mitad, x2: x + mitad, y1: y + bajo, y2: y + bajo + etiqueta.offsetHeight + 2 };
      const visible = id === elegido || (mapa.getZoom() >= minimo && !choca(caja, ocupadas)
        && !choca(caja, buques.filter(buque => buque.id !== id).map(buque => ({ x1: buque.x - 8, x2: buque.x + 8, y1: buque.y - 12, y2: buque.y + 12 }))));
      if (visible) ocupadas.push(caja);
      elemento.classList.toggle('geo-sin-nombre', !visible);
    }
  }

  /** De lejos, los buques encimados se ven como uno con su cantidad; en el muelle, en fila. */
  private agruparBuques(elegido: string | null | undefined): void {
    const mapa = this.lienzo.mapa!;
    this.grupos.clear();
    const marcadores = [...this.lienzo.marcadoresBuque].sort(([a], [b]) => Number(b === elegido) - Number(a === elegido));
    const enMuelle = mapa.getZoom() >= zoomMuelle;
    const sueltos = marcadores.filter(([id]) => enMuelle || id !== elegido).map(([id, marcador]) => ({ id, ...mapa.project(marcador.getLngLat()) }));
    const grupos = agrupar(sueltos, encimadosPx);
    if (!enMuelle && elegido && this.lienzo.marcadoresBuque.has(elegido)) grupos.push([elegido]);
    for (const ids of grupos) {
      const juntos = ids.length > 1 && !enMuelle;
      if (juntos) this.grupos.set(ids[0], ids);
      ids.forEach((id, i) => {
        const marcador = this.lienzo.marcadoresBuque.get(id)!;
        const elemento = marcador.getElement();
        elemento.classList.toggle('geo-agrupado', juntos && i > 0);
        elemento.querySelector('.geo-cantidad')!.textContent = juntos && i === 0 ? String(ids.length) : '';
        elemento.querySelector('.geo-buque-nombre')!.textContent = juntos ? `${ids.length} buques` : elemento.dataset['nombre'] ?? '';
        marcador.setOffset(enMuelle ? [(i - (ids.length - 1) / 2) * 30, 0] : [0, 0]);
      });
    }
  }
}
