import { Component, computed, input } from '@angular/core';
import { RutaEnvioComponent } from '../../cliente/ruta-envio.component';
import { portCity, shipmentDate, shipmentProgress, type Viaje } from '../../cliente/envio';
import { GloboEnvioComponent, hayGlobo, type PuertoEnvio } from '../../cliente/globo-envio.component';
import type { TonoRuta } from '../../referencia/globo-ruta';
import { isRecord } from '../api/web-api';

const tonos: Record<string, TonoRuta> = { programado: 'gris', en_ruta: 'azul', retrasado: 'rojo', finalizado: 'verde' };
const texto = (valor: unknown): string => typeof valor === 'string' ? valor : '';

function puerto(valor: unknown): PuertoEnvio {
  const dato = isRecord(valor) ? valor : {};
  const punto = isRecord(dato['ubicacion']) ? dato['ubicacion']['coordinates'] : null;
  return { ciudad: texto(dato['ciudad']), detalle: `${texto(dato['ciudad'])} (${texto(dato['pais'])})`, punto: Array.isArray(punto) ? punto as [number, number] : null };
}

/** Recorrido de un viaje tal como lo da `GET /viajes`: puertos, fechas, avance y el globo con su ruta. */
@Component({
  selector: 'app-viaje-mapa',
  imports: [GloboEnvioComponent, RutaEnvioComponent],
  template: `
    @if (datos(); as viaje) {
      @if (viaje.globo) { <app-globo-envio [origen]="viaje.origen" [destino]="viaje.destino" [avance]="viaje.avance" [tono]="viaje.tono" /> }
      <app-ruta-envio [voyage]="viaje.resumen" [departs]="viaje.salida" [arrives]="viaje.llegada" />
    }
  `,
  styles: `
    :host { display: grid; gap: 22px; }
    app-globo-envio { width: min(260px, 80%); margin-inline: auto; }
  `,
})
export class ViajeMapaComponent {
  readonly viaje = input.required<Record<string, unknown> | null | undefined>();
  readonly datos = computed(() => {
    const viaje = this.viaje();
    if (!viaje) return null;
    const fechas = isRecord(viaje['fechas']) ? viaje['fechas'] : {};
    const [origen, destino] = [puerto(viaje['origenId']), puerto(viaje['destinoId'])];
    const estado = texto(viaje['estado']);
    const salida = texto(fechas['salida']);
    const llegada = texto(fechas['llegadaReal']) || texto(fechas['llegadaEstimada']);
    const resumen: Viaje = { id: texto(viaje['_id']), codigo: texto(viaje['codigo']), buque: '', origen: origen.detalle, destino: destino.detalle, estado };
    if (!portCity(resumen.origen) || !portCity(resumen.destino)) return null;
    return {
      origen, destino, salida, llegada, resumen, tono: tonos[estado] ?? 'azul',
      avance: shipmentProgress(resumen, shipmentDate(salida), shipmentDate(llegada)) ?? 0, globo: hayGlobo(origen, destino),
    };
  });
}
