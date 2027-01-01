import { signal, type Provider } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { GeoEstado } from './geo-estado';
import type { GeoPunto, PuertoMapa, PuertoPanorama, ViajeMapa } from './geo.models';

/** Datos mínimos para las pruebas del mapa (solo lo importan los `.spec.ts`). */
export const AHORA = Date.parse('2026-12-31T12:00:00Z');
export const DIA = 86_400_000;
const sur: PuertoMapa = { id: 'sur', nombre: 'Puerto Sur', ciudad: 'Guayaquil', pais: 'Ecuador', lng: -80, lat: 0 };
const norte: PuertoMapa = { id: 'norte', nombre: 'Puerto Norte', ciudad: 'Balboa', pais: 'Panamá', lng: -80, lat: 10 };

/** A mitad de una ruta recta de 10 grados: salió hace dos días y llegaría en dos. */
export const viajeDePrueba = (cambios: Partial<ViajeMapa> = {}): ViajeMapa => ({
  id: 'viaje-1', codigo: 'V-001', estado: 'navegando', buque: { nombre: 'Andes', imo: '123', tipo: '', bandera: '', capitan: '' }, origen: sur, destino: norte,
  salida: AHORA - 2 * DIA, llegadaPrevista: AHORA + 2 * DIA, llegadaReal: null, llegadaCalculada: AHORA + 2 * DIA, diferenciaHoras: 0, riesgo: 'a_tiempo',
  ruta: [[-80, 0], [-80, 10]], nombreRuta: 'Directa', rutaKm: 1112,
  posicion: { coord: [-80, 5], rumbo: 0, origen: 'reportada', reportada: AHORA, sinSenal: false, desvioKm: 0, fueraDeRuta: false },
  recorridoKm: 556, nudos: 12, zonas: [], carga: { contenedores: 0, toneladas: 0, registradas: 0, clientes: [], muestra: [] }, incidentes: [], ...cambios,
});

export const puntoDePrueba = (cambios: Partial<GeoPunto> = {}): GeoPunto => ({
  id: 'punto-1', nombre: 'Zona de prueba', codigo: null, tipo: 'alerta', lat: 0, lng: -90, radioKm: 50, notas: null, actualizado: null, ...cambios,
});

export const puertoDePrueba = (cambios: Partial<PuertoPanorama> = {}): PuertoPanorama => ({ ...sur, codigo: 'ECGYE', llegan: [], salen: [], ...cambios });

/** `GeoEstado` con la sesión y la ruta del rol indicado. */
export function proveerEstado(modo: 'admin' | 'gerente' = 'admin'): Provider[] {
  return [
    GeoEstado,
    { provide: WebSessionService, useValue: { session: signal({ usuario: { rol: modo } }) } },
    { provide: ActivatedRoute, useValue: { snapshot: { data: { mode: modo } } } },
  ];
}
