import { signal, type Provider } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { GeoEstado } from './geo-estado';
import type { GeoPunto, ViajeMapa } from './geo.models';

/** Datos y dependencias mínimas para las pruebas de las piezas del geovisor (solo lo importan los `.spec.ts`). */
export const viajeDePrueba = (cambios: Partial<ViajeMapa> = {}): ViajeMapa => ({
  id: 'viaje-1', codigo: 'V-001', buque: 'Prueba', imo: 'IMO-1234567', mmsi: '—', bandera: 'Ecuador', origen: 'Sur', destino: 'Norte', estadoViaje: 'en_ruta',
  ruta: [[-80, 0], [-80, 10]], rutaReferencia: 'Ruta de prueba', rutaEstimada: false, posicion: { fuente: 'horario', actualizada: null },
  avanceInicial: 0, velocidadNudos: 20, contenedores: 0, toneladas: 0, demo: false, ...cambios,
});

export const puntoDePrueba = (cambios: Partial<GeoPunto> = {}): GeoPunto => ({
  id: 'punto-1', nombre: 'Zona de prueba', codigo: null, tipo: 'alerta', lat: 0, lng: -80, radioKm: 50, notas: null, actualizado: null, ...cambios,
});

/** `GeoEstado` con la sesión y la ruta del rol indicado. */
export function proveerEstado(modo: 'admin' | 'gerente' = 'admin'): Provider[] {
  return [
    GeoEstado,
    { provide: WebSessionService, useValue: { session: signal({ usuario: { rol: modo } }) } },
    { provide: ActivatedRoute, useValue: { snapshot: { data: { mode: modo } } } },
  ];
}
