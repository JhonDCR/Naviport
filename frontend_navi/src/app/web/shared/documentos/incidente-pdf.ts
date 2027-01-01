import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { cifras, conDato, documentoFormal, fechaHoraCorta, frase, huellaDocumento, rejilla, renderPdf, seccion, texto, type Tono } from '../../../shared/documentos/documento-pdf';
import { estadosIncidente, nombreDe, tipoIncidente, urlArchivo, type Incidente } from '../incidentes/incidente';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';

const tonoEstado: Record<Incidente['estado'], Tono> = { abierto: 'peligro', en_revision: 'aviso', resuelto: 'ok' };
const tonoGravedad: Record<string, Tono> = { alta: 'peligro', media: 'aviso' };
/** «—» es la marca de la pantalla para lo que falta; en el documento, ese dato no se imprime. */
const nombre = (ref: Parameters<typeof nombreDe>[0]) => texto(nombreDe(ref).replace(/^—$/, ''));

export const folioIncidente = (item: Incidente): string => `INC-${item._id.slice(-8).toUpperCase()}`;

/** Informe de un incidente: qué pasó, dónde y en qué estado está. */
export async function incidenteDocumento(item: Incidente, autor = '', generado = new Date()): Promise<TDocumentDefinitions> {
  const folio = folioIncidente(item);
  const huella = await huellaDocumento(item);
  const emisor = texto(autor, 'NaviPort Tracking');
  const foto = urlArchivo(item.evidenciaImagen?.rutaArchivo);
  return documentoFormal({
    titulo: 'Informe de incidente',
    subtitulo: '',
    folio,
    emitido: generado,
    generado,
    claves: [],
    breve: true,
    secciones: [
      cifras([
        { etiqueta: 'Tipo', valor: tipoIncidente(item) },
        { etiqueta: 'Gravedad', valor: frase(item.gravedad), tono: tonoGravedad[item.gravedad] },
        { etiqueta: 'Estado', valor: estadosIncidente[item.estado].label, tono: tonoEstado[item.estado] },
      ]),
      seccion(null, 'Qué pasó', { text: texto(item.descripcion, 'Sin descripción.'), fontSize: 11, lineHeight: 1.35 }),
      seccion(null, 'Dónde y cuándo', rejilla(conDato([
        { etiqueta: 'Viaje', valor: nombre(item.viajeId) },
        { etiqueta: 'Buque', valor: nombre(item.buqueId) },
        { etiqueta: 'Contenedor', valor: texto(item.codigoContenedor) },
        { etiqueta: 'Reportado', valor: fechaHoraCorta(item.fecha) },
        { etiqueta: 'Reportado por', valor: nombre(item.operadorId) },
        { etiqueta: 'Resuelto', valor: item.fechaResolucion ? fechaHoraCorta(item.fechaResolucion) : 'Todavía no' },
      ]), 3)),
      ...(foto ? [seccion(null, 'Evidencia', { text: 'Abrir la fotografía', link: foto, decoration: 'underline', color: '#005cff', fontSize: 10 })] : []),
    ],
    huella,
    qr: `NAVIPORT|INCIDENTE|${folio}|${huella}`,
    firmas: [{ rol: 'Generado por', nombre: emisor }],
    avisoPie: 'Uso interno.',
    logoSvg: brand.logo,
  });
}

export async function incidentePdf(item: Incidente, autor = ''): Promise<DownloadableFile> {
  return { blob: await renderPdf(await incidenteDocumento(item, autor)), filename: `naviport-incidente-${folioIncidente(item)}.pdf` };
}
