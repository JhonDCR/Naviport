import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { datos, documentoFormal, fechaHoraCorta, frase, huellaDocumento, lista, renderPdf, seccion, texto, type Tono } from '../../../shared/documentos/documento-pdf';
import { estadosIncidente, nombreDe, tipoIncidente, urlArchivo, type Incidente } from '../incidentes/incidente';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';

const tonoEstado: Record<Incidente['estado'], Tono> = { abierto: 'peligro', en_revision: 'aviso', resuelto: 'ok' };
const tonoGravedad: Record<string, Tono> = { alta: 'peligro', media: 'aviso' };
/** «—» es la marca de la pantalla para lo que falta; en el documento se dice con palabras. */
const nombre = (ref: Parameters<typeof nombreDe>[0]) => texto(nombreDe(ref).replace(/^—$/, ''), 'Sin registrar');

export const folioIncidente = (item: Incidente): string => `INC-${item._id.slice(-8).toUpperCase()}`;

/** Informe de un incidente: qué pasó, dónde y en qué estado está. */
export async function incidenteDocumento(item: Incidente, autor = '', generado = new Date()): Promise<TDocumentDefinitions> {
  const folio = folioIncidente(item);
  const huella = await huellaDocumento(item);
  const emisor = texto(autor, 'NaviPort Tracking');
  const foto = urlArchivo(item.evidenciaImagen?.rutaArchivo);
  return documentoFormal({
    titulo: 'Informe de incidente',
    subtitulo: `${tipoIncidente(item)} · viaje ${nombre(item.viajeId)}`,
    folio,
    emitido: generado,
    generado,
    claves: [
      { etiqueta: 'Estado', valor: estadosIncidente[item.estado].label, tono: tonoEstado[item.estado] },
      { etiqueta: 'Gravedad', valor: frase(item.gravedad), tono: tonoGravedad[item.gravedad] },
      { etiqueta: 'Reportado', valor: fechaHoraCorta(item.fecha) },
      { etiqueta: 'Resuelto', valor: item.fechaResolucion ? fechaHoraCorta(item.fechaResolucion) : 'Sin resolver' },
    ],
    secciones: [
      seccion(1, 'Descripción', { text: texto(item.descripcion, 'Sin descripción.'), fontSize: 9.5 }),
      seccion(2, 'Ubicación y responsables', datos([
        { etiqueta: 'Viaje', valor: nombre(item.viajeId) },
        { etiqueta: 'Buque', valor: nombre(item.buqueId) },
        { etiqueta: 'Contenedor', valor: texto(item.codigoContenedor, 'No aplica') },
        { etiqueta: 'Reportado por', valor: nombre(item.operadorId) },
      ])),
      seccion(3, 'Evidencia', foto
        ? { text: [{ text: 'Fotografía registrada: ' }, { text: 'abrir la imagen', link: foto, decoration: 'underline', color: '#005cff' }] }
        : { text: 'No se adjuntó fotografía.' }),
      seccion(4, 'Observaciones', lista([
        'Refleja los datos registrados en NaviPort al momento de generarlo.',
        ...(item.estado === 'resuelto' ? [] : ['El incidente sigue abierto: su estado puede cambiar después de esta emisión.']),
      ])),
    ],
    huella,
    qr: `NAVIPORT|INCIDENTE|${folio}|${huella}`,
    firmas: [
      { rol: 'Emisor · registro de incidentes', nombre: 'NaviPort Tracking' },
      { rol: 'Generado por', nombre: emisor },
    ],
    avisoPie: 'Uso interno: consulta el estado vigente en NaviPort con este folio.',
    logoSvg: brand.logo,
  });
}

export async function incidentePdf(item: Incidente, autor = ''): Promise<DownloadableFile> {
  return { blob: await renderPdf(await incidenteDocumento(item, autor)), filename: `naviport-incidente-${folioIncidente(item)}.pdf` };
}
