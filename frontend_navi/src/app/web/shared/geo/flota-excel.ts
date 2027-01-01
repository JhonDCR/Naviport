import { generadoEl, tablaExcel } from '../documentos/tabla-excel';
import { downloadFile } from '../ui/download-file';
import { fileDay } from '../ui/format';
import type { Motivo } from './geo-situacion';
import { coordTexto, fechaTexto } from './geo-textos';
import { etiquetasEstado, type ViajeMapa } from './geo.models';

/** Excel de los buques de la lista, tal como están ahora. */
export async function descargarFlota(filas: readonly { viaje: ViajeMapa; motivos: readonly Motivo[] }[], ahora: number): Promise<void> {
  downloadFile(await tablaExcel({
    name: 'Flota', title: 'Flota en el mapa', context: [['Generado', generadoEl(ahora)], ['Buques', String(filas.length)]],
    headers: ['Buque', 'Viaje', 'Estado', 'Origen', 'Destino', 'Salida', 'Llegada prevista', 'Llegada calculada', 'Recorrido %', 'Faltan km', 'Nudos', 'Posición', 'Contenedores', 'Toneladas', 'Por revisar'],
    rows: filas.map(({ viaje: v, motivos }) => [
      v.buque.nombre, v.codigo, etiquetasEstado[v.estado], v.origen.ciudad, v.destino.ciudad, fechaTexto(v.salida), fechaTexto(v.llegadaPrevista), fechaTexto(v.llegadaCalculada),
      Math.round((v.recorridoKm / (v.rutaKm || 1)) * 100), Math.round(v.rutaKm - v.recorridoKm), v.nudos, coordTexto(v.posicion.coord), v.carga.contenedores, v.carga.toneladas,
      motivos.map(motivo => motivo.texto).join('. '),
    ]),
    filename: `naviport-flota-${fileDay()}.xlsx`,
  }));
}
