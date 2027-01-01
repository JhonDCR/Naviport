import { rutaPorMar } from '../shared/geo/red-maritima';
import { largoKm } from '../shared/geo/rutas-maritimas';
import { sinDemo } from './demo.pipe';
import { puertoEscrito } from './puertos';

/** Velocidad habitual de un portacontenedores en estas rutas: 16 nudos. */
const KM_POR_DIA = 16 * 1.852 * 24;

/** Distancia por mar y días de navegación entre dos puertos escritos a mano; `null` si alguno no se reconoce. */
export function viajeEstimado(origen: string, destino: string): { km: number; dias: number } | null {
  const ciudad = (texto: string) => puertoEscrito(sinDemo(texto)).nombre;
  if (!origen.trim() || !destino.trim()) return null;
  const ruta = rutaPorMar({ ciudad: ciudad(origen) }, { ciudad: ciudad(destino) });
  if (!ruta) return null;
  const km = largoKm(ruta);
  return { km: Math.round(km / 10) * 10, dias: Math.max(1, Math.round(km / KM_POR_DIA)) };
}
