import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { datos, dinero, documentoFormal, fecha, huellaDocumento, lista, partes, renderPdf, ruta, seccion, tabla, texto, type Tono } from '../../../shared/documentos/documento-pdf';
import type { Quote } from '../cotizaciones/quotes.page';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';

export const folioCotizacion = (quote: Quote): string => `COT-${quote._id.slice(-8).toUpperCase()}`;

/** Cotización respondida: ruta, carga, precio y condiciones. `estado` es la etiqueta que ve el Cliente. */
export async function cotizacionDocumento(
  quote: Quote, estado: { label: string; tono: Tono }, cliente = '', generado = new Date(),
): Promise<TDocumentDefinitions> {
  const folio = folioCotizacion(quote);
  const huella = await huellaDocumento(quote);
  const titular = texto(quote.clienteNombre ?? cliente, 'Cliente');
  const total = quote.montoUSD ?? 0;
  const unidades = `${quote.cantidad} ${quote.cantidad === 1 ? 'contenedor' : 'contenedores'}`;
  return documentoFormal({
    titulo: 'Cotización de flete',
    subtitulo: 'Flete marítimo de contenedores',
    folio,
    emitido: quote.decididoEn ?? quote.createdAt,
    generado,
    claves: [
      { etiqueta: 'Estado', valor: estado.label, tono: estado.tono },
      { etiqueta: 'Solicitada', valor: fecha(quote.createdAt) },
      { etiqueta: quote.aceptadaEn ? 'Aceptada' : 'Respondida', valor: fecha(quote.aceptadaEn ?? quote.decididoEn) },
      { etiqueta: 'Total', valor: dinero(total) },
    ],
    secciones: [
      seccion(1, 'Partes', partes([
        { rol: 'Cliente', lineas: [{ texto: titular, destacado: true }] },
        { rol: 'Emisor', lineas: [{ texto: 'NaviPort Tracking', destacado: true }, { texto: 'Guayaquil, Ecuador', tenue: true }] },
      ])),
      seccion(2, 'Servicio', datos([
        { etiqueta: 'Origen', valor: texto(quote.origen) },
        { etiqueta: 'Destino', valor: texto(quote.destino) },
        { etiqueta: 'Carga', valor: `${unidades} · ${quote.tipo}` },
        { etiqueta: 'Pedido', valor: texto(quote.detalle, 'Sin detalle adicional') },
      ])),
      seccion(3, 'Precio', tabla(
        ['Concepto', 'Cant.', 'Precio unitario', 'Importe'],
        [[`Flete marítimo ${ruta(quote.origen, quote.destino)}, contenedor ${quote.tipo}`, String(quote.cantidad), dinero(total / Math.max(1, quote.cantidad)), dinero(total)]],
        { anchos: ['*', 'auto', 'auto', 'auto'], derecha: [1, 2, 3], pie: [{ text: 'Total', bold: true, colSpan: 3 }, '', '', { text: dinero(total), bold: true }] },
      )),
      seccion(4, 'Condiciones', lista([
        texto(quote.mensaje, 'Sin condiciones adicionales.'),
        quote.aceptadaEn ? 'El viaje y los contenedores se asignan aparte; su seguimiento queda en Envíos.' : 'El precio se confirma al aceptar la cotización en NaviPort.',
      ])),
    ],
    huella,
    qr: `NAVIPORT|COTIZACION|${folio}|${huella}`,
    firmas: [{ rol: 'Emisor · área comercial', nombre: 'NaviPort Tracking' }, { rol: 'Cliente', nombre: titular }],
    avisoPie: 'Documento informativo: consulta el estado vigente en NaviPort con este folio.',
    logoSvg: brand.logo,
  });
}

export async function cotizacionPdf(quote: Quote, estado: { label: string; tono: Tono }, cliente = ''): Promise<DownloadableFile> {
  return { blob: await renderPdf(await cotizacionDocumento(quote, estado, cliente)), filename: `naviport-cotizacion-${folioCotizacion(quote)}.pdf` };
}
