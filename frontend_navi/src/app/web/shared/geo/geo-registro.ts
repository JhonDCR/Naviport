import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Marker, Popup } from 'maplibre-gl';
import { GeoCapaCalor } from './geo-capa-calor';
import { GeoEstado } from './geo-estado';
import { GeoLienzo } from './geo-lienzo';
import { escapar, fechaTexto } from './geo-textos';
import { etiquetasEvento, type Coordenada, type EventoGeo, type FiltroEvento } from './geo.models';
import { GeoService } from './geo.service';

/** Pestaña «Eventos»: auditoría geográfica, desvíos recientes y localización de un evento en el mapa. */
@Injectable()
export class GeoRegistro {
  private readonly geo = inject(GeoService);
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly calor = inject(GeoCapaCalor);
  private pulso?: Marker;
  private popup?: Popup;
  private temporizador?: ReturnType<typeof setTimeout>;
  readonly eventos = this.estado.eventos;
  readonly filtro = signal<FiltroEvento>('todos');
  /** Desvíos registrados en las últimas 24 h (indicador de Gerencia). */
  readonly desviosRecientes = signal(0);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  async refrescar(): Promise<void> {
    const eventos = await this.geo.eventos(this.estado.vida, this.filtro());
    if (eventos.length || this.estado.enLinea()) this.eventos.set(eventos);
    if (this.estado.capas().calor) void this.calor.cargar(true);
    void this.contarDesvios();
  }

  async contarDesvios(): Promise<void> {
    const desvios = await this.geo.eventos(this.estado.vida, 'alertas');
    const limite = Date.now() - 86_400_000;
    this.desviosRecientes.set(desvios.filter(evento => Date.parse(evento.fecha) >= limite).length);
  }

  filtrar(filtro: FiltroEvento): void {
    this.filtro.set(filtro);
    void this.refrescar();
  }

  /** Guarda un evento en la API y vuelve a leer la lista. */
  async registrar(evento: Parameters<GeoService['registrarEvento']>[0]): Promise<void> {
    await this.geo.registrarEvento(evento);
    await this.refrescar();
  }

  /** Centra el mapa en el evento y lo señala unos segundos con un pulso y su descripción. */
  localizar(evento: EventoGeo): void {
    const mapa = this.lienzo.mapa;
    if (!mapa || evento.lat === null || evento.lng === null) return;
    const coord: Coordenada = [evento.lng, evento.lat];
    this.lienzo.volar(coord, 5.5);
    this.pulso?.remove();
    this.popup?.remove();
    clearTimeout(this.temporizador);
    const elemento = document.createElement('div');
    elemento.className = `geo-pulso geo-pulso-${evento.tipo}`;
    this.pulso = new Marker({ element: elemento }).setLngLat(coord).addTo(mapa);
    this.popup = new Popup({ closeButton: false, offset: 14, className: 'geo-popup' }).setLngLat(coord)
      .setHTML(`<strong>${escapar(etiquetasEvento[evento.tipo] ?? evento.tipo)}</strong><span>${escapar(evento.detalle)}</span>`
        + `<span>${escapar(fechaTexto(evento.fecha))}</span>`)
      .addTo(mapa);
    this.temporizador = setTimeout(() => {
      this.pulso?.remove();
      this.pulso = undefined;
    }, 6000);
  }
}
