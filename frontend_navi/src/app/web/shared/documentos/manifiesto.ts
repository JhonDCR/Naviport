import { isRecord } from '../api/web-api';
import type { DownloadableFile } from '../ui/download-file';

/** Manifiesto aduanero de un contenedor (`GET /cargas/:id/manifiesto`). */
export interface ManifiestoBL {
  numeroDocumento: string;
  fechaEmision: string;
  partidaArancelaria: string;
  estadoAduana: string;
  consignatario: { nombre: string; empresa: string; ruc: string; direccionLegal: string };
  contenedor: { codigo: string; tipo: string; pesoToneladas: number; numeroPrecinto: string; valorFleteUSD: number };
  embarque: { codigo?: string; buque?: string; origen?: string; destino?: string } | null;
  eventos?: { estado: string; fecha: string; ubicacion: string; completado?: boolean }[];
}

export function isManifiesto(value: unknown): value is ManifiestoBL {
  return isRecord(value) && typeof value['numeroDocumento'] === 'string'
    && isRecord(value['consignatario']) && isRecord(value['contenedor']);
}

export function manifiestoTexto(bl: ManifiestoBL): DownloadableFile {
  const lines = [
    'NAVIPORT TRACKING — MANIFIESTO ADUANERO (BILL OF LADING)',
    `Documento: ${bl.numeroDocumento}`,
    `Fecha emisión: ${bl.fechaEmision}`,
    `Partida arancelaria: ${bl.partidaArancelaria}`,
    `Estado aduana: ${bl.estadoAduana}`,
    '',
    'CONSIGNATARIO',
    `Nombre: ${bl.consignatario.nombre}`,
    `Empresa: ${bl.consignatario.empresa}`,
    `RUC: ${bl.consignatario.ruc}`,
    `Dirección: ${bl.consignatario.direccionLegal}`,
    '',
    'CONTENEDOR',
    `Código: ${bl.contenedor.codigo}`,
    `Tipo: ${bl.contenedor.tipo}`,
    `Peso: ${bl.contenedor.pesoToneladas} t`,
    `Precinto: ${bl.contenedor.numeroPrecinto}`,
    `Valor flete USD: ${bl.contenedor.valorFleteUSD}`,
    '',
    'EMBARQUE',
    `Viaje: ${bl.embarque?.codigo ?? 'N/A'}`,
    `Buque: ${bl.embarque?.buque ?? 'N/A'}`,
    `Origen: ${bl.embarque?.origen ?? 'N/A'}`,
    `Destino: ${bl.embarque?.destino ?? 'N/A'}`,
    '',
    'HISTORIAL DE EVENTOS',
    ...(bl.eventos ?? []).map((event, index) =>
      `${index + 1}. [${event.completado === false ? 'PENDIENTE' : 'OK'}] ${event.estado} — ${event.ubicacion} (${event.fecha})`),
  ];
  return { blob: new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }), filename: `${bl.numeroDocumento}.txt` };
}
