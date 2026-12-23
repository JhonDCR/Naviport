import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import {
  type Dato,
  type Tono,
  POR_CONFIRMAR,
  datos,
  dinero,
  documentoFormal,
  fecha,
  fechaHoraCorta,
  frase,
  huellaDocumento,
  lista,
  numero,
  partes,
  puerto,
  seccion,
  tabla,
  texto,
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
  seco: 'Seco (dry)',
  refrigerado: 'Refrigerado (reefer)',
  especial: 'Carga especial',
};

function aduana(valor: string): { texto: string; tono: Tono } {
  return estadoAduana[valor?.toLowerCase?.() ?? ''] ?? { texto: frase(valor), tono: 'neutro' };
}

/** Observaciones que se deducen de los datos: nada inventado, solo lo que falta o lo que condiciona el retiro. */
export function observacionesManifiesto(m: ManifiestoCarga): string[] {
  const notas: string[] = [];
  const estado = m.estadoAduana?.toLowerCase();
  if (estado === 'liberado') notas.push('Carga liberada por aduana: puede coordinarse el retiro en el puerto de destino.');
  else notas.push(`Aduana: ${aduana(m.estadoAduana).texto.toLowerCase()}. El retiro requiere la liberación aduanera.`);
  if (texto(m.contenedor.numeroPrecinto) === POR_CONFIRMAR) notas.push('Sin precinto registrado: se verificará en la inspección de llegada.');
  else notas.push(`Precinto ${m.contenedor.numeroPrecinto} registrado en origen; debe coincidir al abrir el contenedor.`);
  if (texto(m.partidaArancelaria) === POR_CONFIRMAR) notas.push('Partida arancelaria por asignar en la declaración.');
  const pendientes = m.eventos.filter((e) => e.completado === false).length;
  if (pendientes) notas.push(`${pendientes} ${pendientes === 1 ? 'hito pendiente' : 'hitos pendientes'} del itinerario a la fecha de emisión.`);
  if (texto(m.consignatario.ruc) === POR_CONFIRMAR) notas.push('RUC del consignatario por completar en su perfil.');
  return notas;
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

  const claves: Dato[] = [
    { etiqueta: 'Contenedor', valor: texto(m.contenedor.codigo) },
    { etiqueta: 'Viaje', valor: texto(embarque.codigo) },
    { etiqueta: embarque.fechas?.llegadaReal ? 'Llegada' : 'Llegada estimada', valor: fecha(llegada) },
    { etiqueta: 'Estado aduanero', valor: estado.texto, tono: estado.tono },
  ];

  // El remitente no viaja en la API del manifiesto: se indica «Por declarar» en vez de inventarlo.
  const lasPartes = partes([
    {
      rol: 'Remitente (embarcador)',
      lineas: [
        { texto: 'Por declarar', destacado: true },
        { texto: `Embarque en ${origen.ciudad}; se registra con la declaración de exportación.`, tenue: true },
      ],
    },
    {
      rol: 'Consignatario',
      lineas: [
        { texto: texto(m.consignatario.empresa), destacado: true },
        { texto: `Contacto: ${texto(m.consignatario.nombre)}` },
        { texto: `RUC: ${texto(m.consignatario.ruc)}` },
        { texto: texto(m.consignatario.direccionLegal), tenue: true },
      ],
    },
  ]);

  const viaje = datos([
    { etiqueta: 'Buque', valor: texto(embarque.buque) },
    { etiqueta: 'IMO', valor: texto(embarque.imo ?? '') },
    { etiqueta: 'Viaje', valor: texto(embarque.codigo) },
    { etiqueta: 'Capitán', valor: texto(embarque.capitan ?? '') },
    { etiqueta: 'Puerto de carga (origen)', valor: origen.detalle ? `${origen.ciudad} · ${origen.detalle}` : origen.ciudad },
    { etiqueta: 'Puerto de descarga (destino)', valor: destino.detalle ? `${destino.ciudad} · ${destino.detalle}` : destino.ciudad },
    { etiqueta: 'Zarpe', valor: fecha(embarque.fechas?.salida) },
    { etiqueta: embarque.fechas?.llegadaReal ? 'Llegada' : 'Llegada estimada', valor: fecha(llegada) },
    { etiqueta: 'Estado del viaje', valor: frase(embarque.estado) },
  ], 3);

  const peso = Number(m.contenedor.pesoToneladas);
  const contenedores = tabla(
    ['#', 'Contenedor', 'Tipo', 'Partida arancelaria', 'Peso bruto (t)', 'Precinto', 'Flete'],
    [[
      '1',
      { text: texto(m.contenedor.codigo), bold: true },
      tipoContenedor[m.contenedor.tipo?.toLowerCase?.() ?? ''] ?? frase(m.contenedor.tipo),
      texto(m.partidaArancelaria),
      numero(peso),
      texto(m.contenedor.numeroPrecinto),
      dinero(m.contenedor.valorFleteUSD),
    ]],
    {
      anchos: [14, '*', 'auto', 'auto', 'auto', 'auto', 'auto'],
      derecha: [4, 6],
      pie: [{ text: '' }, { text: 'Total · 1 contenedor', bold: true, colSpan: 3 }, '', '', numero(peso), '', dinero(m.contenedor.valorFleteUSD)],
    },
  );

  const eventos = [...m.eventos].sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
  const historial = eventos.length
    ? tabla(
        ['Fecha', 'Hito', 'Ubicación', 'Estado'],
        eventos.map((e) => [
          fechaHoraCorta(e.fecha),
          frase(e.estado),
          texto(e.ubicacion),
          { text: e.completado === false ? 'Pendiente' : 'Cumplido', color: e.completado === false ? '#9a5208' : '#13804a', bold: true },
        ]),
        { anchos: ['auto', '*', '*', 'auto'] },
      )
    : { text: 'Sin hitos registrados a la fecha de emisión.', fontSize: 9, color: '#64748b' };

  return documentoFormal({
    titulo: 'Manifiesto de carga',
    subtitulo: 'Conocimiento de embarque (B/L) · copia del consignatario',
    folio: texto(m.numeroDocumento),
    emitido: m.fechaEmision,
    generado,
    claves,
    secciones: [
      seccion(1, 'Partes', lasPartes),
      seccion(2, 'Buque y viaje', viaje),
      // El estado aduanero va en la franja de datos clave; la partida, con la mercancía en la tabla.
      seccion(3, 'Detalle de contenedores, pesos y precintos', contenedores),
      seccion(4, 'Historial del envío', historial, true),
      seccion(5, 'Observaciones', lista(observacionesManifiesto(m))),
    ],
    huella,
    qr: `NAVIPORT|MANIFIESTO|${m.numeroDocumento}|${m.contenedor.codigo}|${huella}`,
    firmas: [
      { rol: 'Emisor · sistema de rastreo', nombre: 'NaviPort Tracking' },
      { rol: 'Recibido conforme · consignatario', nombre: texto(m.consignatario.empresa) },
    ],
    logoSvg: opciones.logoSvg,
  });
}
