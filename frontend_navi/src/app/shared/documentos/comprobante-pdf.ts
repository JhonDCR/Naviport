import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { datos, dinero, documentoFormal, fechaHoraGuayaquil, huellaDocumento, lista, partes, ruta, seccion, tabla, texto } from './documento-pdf';
import type { OpcionesDocumento } from './manifiesto-pdf';

/** Comprobante del pago de una cotización (`GET /cotizaciones/:id/comprobante-simulado`). */
export interface ComprobantePago {
  numero: string;
  fechaEmision: string;
  referenciaPago: string;
  montoUSD: number;
  aviso: string;
  cliente: string;
  origen: string;
  destino: string;
  tipo: string;
  cantidad: number;
  simulado: boolean;
}

const tipoContenedor: Record<string, string> = { seco: 'seco', refrigerado: 'refrigerado', especial: 'de carga especial' };

export async function comprobantePdf(c: ComprobantePago, opciones: OpcionesDocumento = {}): Promise<TDocumentDefinitions> {
  const generado = opciones.generado ?? new Date();
  const huella = await huellaDocumento(c);
  const cantidad = Math.max(1, Number(c.cantidad) || 1);
  const tipo = tipoContenedor[c.tipo?.toLowerCase?.() ?? ''] ?? texto(c.tipo).toLowerCase();
  const unitario = c.montoUSD / cantidad;

  return documentoFormal({
    titulo: 'Comprobante de pago',
    subtitulo: c.simulado ? 'Pago de prueba · sin validez fiscal' : 'Flete marítimo',
    folio: texto(c.numero),
    emitido: c.fechaEmision,
    generado,
    claves: [
      { etiqueta: 'Estado del pago', valor: c.simulado ? 'Aprobado (prueba)' : 'Aprobado', tono: 'ok' },
      { etiqueta: 'Referencia', valor: texto(c.referenciaPago) },
      { etiqueta: 'Total pagado', valor: dinero(c.montoUSD) },
    ],
    secciones: [
      seccion(1, 'Partes', partes([
        { rol: 'Pagador (cliente)', lineas: [{ texto: texto(c.cliente), destacado: true }] },
        { rol: 'Emisor', lineas: [{ texto: 'NaviPort Tracking', destacado: true }, { texto: 'Guayaquil, Ecuador', tenue: true }] },
      ])),
      seccion(2, 'Servicio', datos([
        { etiqueta: 'Ruta', valor: ruta(c.origen, c.destino) },
        { etiqueta: 'Carga', valor: `${cantidad} ${cantidad === 1 ? 'contenedor' : 'contenedores'} ${tipo}` },
      ], 2)),
      seccion(3, 'Detalle del pago', tabla(
        ['Concepto', 'Cant.', 'Precio unitario', 'Importe'],
        [[
          `Flete marítimo ${ruta(c.origen, c.destino)}, contenedor ${tipo}`,
          String(cantidad),
          dinero(unitario),
          dinero(c.montoUSD),
        ]],
        {
          anchos: ['*', 'auto', 'auto', 'auto'],
          derecha: [1, 2, 3],
          pie: [{ text: 'Total', bold: true, colSpan: 3 }, '', '', { text: dinero(c.montoUSD), bold: true }],
        },
      )),
      seccion(4, 'Observaciones', lista([
        texto(c.aviso, 'Comprobante de referencia del pago registrado en NaviPort.'),
        ...(c.simulado ? ['Pasarela de prueba: no se hizo ningún cargo real y el documento no tiene validez fiscal.'] : []),
        `Pago registrado el ${fechaHoraGuayaquil(c.fechaEmision)} con la referencia ${texto(c.referenciaPago)}.`,
        'El viaje y los contenedores se asignan aparte; su seguimiento queda en Envíos.',
      ])),
    ],
    huella,
    qr: `NAVIPORT|COMPROBANTE|${c.numero}|${c.referenciaPago}|${huella}`,
    firmas: [
      { rol: 'Emisor · pasarela de pagos', nombre: 'NaviPort Tracking' },
      { rol: 'Pagador', nombre: texto(c.cliente) },
    ],
    marcaAgua: c.simulado ? 'PAGO DE PRUEBA' : undefined,
    logoSvg: opciones.logoSvg,
  });
}
