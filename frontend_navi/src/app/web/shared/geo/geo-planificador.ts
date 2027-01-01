import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { rutaPorMar } from '../../../shared/geo/red-maritima';
import { GeoEstado } from './geo-estado';
import { vacio } from './geo-estilo';
import { GeoLienzo } from './geo-lienzo';
import { alMismoMundo, largoKm, nudosAKmh } from './geo-math';

/** «Planificar ruta»: de un puerto a otro, cuánto hay por mar y cuándo se llegaría. */
@Injectable()
export class GeoPlanificador {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  readonly abierto = signal(false);
  readonly desde = signal('');
  readonly hasta = signal('');
  readonly nudos = signal(16);

  readonly puertos = computed(() => [...this.estado.puertos()].sort((a, b) => a.ciudad.localeCompare(b.ciudad, 'es')));
  private readonly ruta = computed(() => {
    const buscar = (id: string) => this.estado.puertos().find(puerto => puerto.id === id);
    const [desde, hasta] = [buscar(this.desde()), buscar(this.hasta())];
    if (!this.abierto() || !desde || !hasta) return null;
    const puntos = rutaPorMar({ ciudad: desde.ciudad, punto: [desde.lng, desde.lat] }, { ciudad: hasta.ciudad, punto: [hasta.lng, hasta.lat] });
    return puntos ? alMismoMundo(puntos) : null;
  });
  readonly resultado = computed(() => {
    const ruta = this.ruta();
    if (!ruta) return null;
    const km = largoKm(ruta);
    const horas = km / nudosAKmh(this.nudos());
    return { km, horas, llegada: this.estado.ahora() + horas * 3_600_000 };
  });
  readonly sinRuta = computed(() => !!this.desde() && !!this.hasta() && !this.ruta());

  constructor() {
    effect(() => {
      const ruta = this.ruta();
      this.lienzo.dibujar('plan', ruta ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ruta } } : vacio);
      if (ruta) this.lienzo.encuadrar(ruta, { padding: 110, maxZoom: 7, duration: 900 });
    });
  }

  abrir(desde = ''): void {
    if (desde) {
      this.desde.set(desde);
      if (this.hasta() === desde) this.hasta.set('');
    }
    this.abierto.set(true);
  }

  invertir(): void {
    const desde = this.desde();
    this.desde.set(this.hasta());
    this.hasta.set(desde);
  }
}
