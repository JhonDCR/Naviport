import { renderPdf } from '../../../shared/documentos/documento-pdf';
import { manifiestoPdf as definirManifiesto } from '../../../shared/documentos/manifiesto-pdf';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';
import type { ManifiestoBL } from './manifiesto';

/** El manifiesto que se descarga en la web es el mismo documento formal que el de la app móvil. */
export function manifiestoDocumento(bl: ManifiestoBL, generado = new Date()) {
  return definirManifiesto({ ...bl, eventos: bl.eventos ?? [] }, { generado, logoSvg: brand.logo });
}

export async function manifiestoPdf(bl: ManifiestoBL): Promise<DownloadableFile> {
  return { blob: await renderPdf(await manifiestoDocumento(bl)), filename: `${bl.numeroDocumento}.pdf` };
}
