import type { Column, Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import {
  type Dato,
  type Tono,
  POR_CONFIRMAR,
  colores,
  conDato,
  dinero,
  documentoFormal,
  fecha,
  frase,
  huellaDocumento,
  numero,
  puerto,
  rejilla,
  seccion,
  tabla,
  texto,
  tonoColor,
} from './documento-pdf';

/** Manifiesto aduanero de un contenedor, tal como lo devuelve `GET /cargas/:id/manifiesto`. */
export interface ManifiestoCarga {
  numeroDocumento: string;
  fechaEmision: string;
  partidaArancelaria: string;
  estadoAduana: string;
  consignatario: { nombre: string; empresa: string; ruc: string; direccionLegal: string };
  contenedor: { codigo: string; tipo: string; pesoToneladas: number; numeroPrecinto: string; valorFleteUSD: number };
  embarque: {
    codigo?: string;
    buque?: string;
    imo?: string | null;
    capitan?: string | null;
    origen?: string;
    destino?: string;
    estado?: string;
    fechas?: { salida?: string | Date | null; llegadaEstimada?: string | Date | null; llegadaReal?: string | Date | null } | null;
  } | null;
  eventos: { estado: string; ubicacion: string; fecha: string | Date; completado?: boolean }[];
}

const estadoAduana: Record<string, { texto: string; tono: Tono }> = {
  pendiente: { texto: 'Pendiente de declaración', tono: 'aviso' },
  declarado: { texto: 'Declarado', tono: 'neutro' },
  liberado: { texto: 'Liberado', tono: 'ok' },
};

const tipoContenedor: Record<string, string> = {
  seco: 'Seco',
  refrigerado: 'Refrigerado',
  especial: 'Carga especial',
};

function aduana(valor: string): { texto: string; tono: Tono } {
  return estadoAduana[valor?.toLowerCase?.() ?? ''] ?? { texto: frase(valor), tono: 'neutro' };
}

/** Lo único que condiciona el retiro, en una frase. */
export function avisoDeRetiro(valor: string): string {
  return valor?.toLowerCase() === 'liberado' ? 'Ya puedes coordinar el retiro en el puerto de destino.' : 'El retiro requiere la liberación de aduana.';
}

/** Origen y destino en grande, unidos por la línea del viaje. */
function recorrido(desde: { ciudad: string; detalle: string; dia: string }, hasta: { ciudad: string; detalle: string; dia: string; etiqueta: string }): Content {
  const extremo = (ciudad: string, detalle: string, pie: string, alignment: 'left' | 'right'): Column => ({
    width: 165, alignment,
    stack: [{ text: ciudad, bold: true, fontSize: 19, color: colores.marino }, ...(detalle ? [{ text: detalle, fontSize: 9, color: colores.tenue }] : []), { text: pie, fontSize: 9, bold: true, margin: [0, 3, 0, 0] }],
  });
  return {
    margin: [0, 22, 0, 4],
    columns: [
      extremo(desde.ciudad, desde.detalle, `Salida · ${desde.dia}`, 'left'),
      { width: '*', canvas: [
        { type: 'line', x1: 8, y1: 13, x2: 177, y2: 13, lineWidth: 1.5, lineColor: colores.primario },
        { type: 'ellipse', x: 8, y: 13, r1: 3.5, r2: 3.5, color: colores.primario },
        { type: 'ellipse', x: 177, y: 13, r1: 3.5, r2: 3.5, color: colores.primario },
      ] },
      extremo(hasta.ciudad, hasta.detalle, `${hasta.etiqueta} · ${hasta.dia}`, 'right'),
    ],
  };
}

export interface OpcionesDocumento {
  generado?: Date;
  logoSvg?: string | null;
}

export async function manifiestoPdf(m: ManifiestoCarga, opciones: OpcionesDocumento = {}): Promise<TDocumentDefinitions> {
  const generado = opciones.generado ?? new Date();
  const embarque = m.embarque ?? {};
  const origen = puerto(embarque.origen);
  const destino = puerto(embarque.destino);
  const estado = aduana(m.estadoAduana);
  const huella = await huellaDocumento({ ...m, eventos: m.eventos.map((e) => [e.estado, e.ubicacion, String(e.fecha), e.completado]) });
  const llegada = embarque.fechas?.llegadaReal ?? embarque.fechas?.llegadaEstimada;

  const viaje = rejilla(conDato([
    { etiqueta: 'Buque', valor: texto(embarque.buque) },
    { etiqueta: 'Viaje', valor: texto(embarque.codigo) },
    { etiqueta: 'IMO', valor: texto(embarque.imo ?? '') },
  ]), 3);

  const carga = rejilla(conDato([
    { etiqueta: 'Contenedor', valor: texto(m.contenedor.codigo) },
    { etiqueta: 'Tipo', valor: tipoContenedor[m.contenedor.tipo?.toLowerCase?.() ?? ''] ?? frase(m.contenedor.tipo) },
    { etiqueta: 'Peso bruto', valor: `${numero(m.contenedor.pesoToneladas)} t` },
    { etiqueta: 'Precinto', valor: texto(m.contenedor.numeroPrecinto) },
    { etiqueta: 'Partida arancelaria', valor: texto(m.partidaArancelaria) },
    // Un flete en cero es un flete sin registrar.
    { etiqueta: 'Flete', valor: Number(m.contenedor.valorFleteUSD) > 0 ? dinero(m.contenedor.valorFleteUSD) : POR_CONFIRMAR },
  ]), 3);

  const consignatario = rejilla(conDato([
    { etiqueta: 'Empresa', valor: texto(m.consignatario.empresa) },
    { etiqueta: 'RUC', valor: texto(m.consignatario.ruc) },
    { etiqueta: 'Contacto', valor: texto(m.consignatario.nombre) },
    { etiqueta: 'Dirección', valor: texto(m.consignatario.direccionLegal) },
  ]), 4);

  const eventos = [...m.eventos].sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
  const historial: Content = eventos.length
    ? tabla(
        ['Fecha', 'Movimiento', 'Lugar'],
        eventos.map((e) => [
          fecha(e.fecha),
          e.completado === false ? { text: `${frase(e.estado)} (pendiente)`, color: colores.tenue } : { text: frase(e.estado), bold: true },
          texto(e.ubicacion),
        ]),
        { anchos: [80, '*', '*'] },
      )
    : { text: 'Todavía no hay movimientos registrados.', fontSize: 9.5, color: colores.tenue };

  return documentoFormal({
    titulo: 'Manifiesto de carga',
    subtitulo: '',
    folio: texto(m.numeroDocumento),
    emitido: m.fechaEmision,
    generado,
    claves: [],
    breve: true,
    secciones: [
      recorrido(
        { ...origen, dia: fecha(embarque.fechas?.salida) },
        { ...destino, dia: fecha(llegada), etiqueta: embarque.fechas?.llegadaReal ? 'Llegada' : 'Llegada estimada' },
      ),
      { margin: [0, 12, 0, 8], fontSize: 10.5, text: [{ text: `Aduana: ${estado.texto}. `, bold: true, color: tonoColor[estado.tono] }, { text: avisoDeRetiro(m.estadoAduana), color: colores.tenue }] },
      seccion(null, 'Carga', carga),
      seccion(null, 'Consignatario', consignatario),
      seccion(null, 'Viaje', viaje),
      seccion(null, 'Movimientos', historial, true),
    ],
    huella,
    qr: `NAVIPORT|MANIFIESTO|${m.numeroDocumento}|${m.contenedor.codigo}|${huella}`,
    firmas: [{ rol: 'Recibido conforme', nombre: texto(m.consignatario.empresa) }],
    avisoPie: 'Documento informativo.',
    logoSvg: opciones.logoSvg,
  });
}
