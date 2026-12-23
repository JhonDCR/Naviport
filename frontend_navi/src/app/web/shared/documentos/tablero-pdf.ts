import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import {
  anchoUtil, colores, datos, documentoFormal, huellaDocumento, lista, renderPdf, seccion, tabla, texto, type Dato,
} from '../../../shared/documentos/documento-pdf';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';

/** Lo que aporta cada visualización del tablero al documento. */
export interface BloqueTablero {
  titulo: string;
  /** Tipo de gráfica y periodo. */
  detalle: string;
  /** Indicadores: se reúnen en una sola sección al principio. */
  cifras?: Dato[];
  imagen?: { png: string; width: number; height: number } | null;
  tabla?: { encabezados: string[]; filas: string[][]; derecha: number[]; pie?: string[] };
}

export interface DatosTablero {
  nombre: string;
  /** Filtros con los que se generó. */
  filtros: string;
  viajes: number;
  autor: string;
  bloques: readonly BloqueTablero[];
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Con más filas la sección puede partirse entre páginas. */
const filasPorSeccion = 12;
/** La fuente del PDF no incluye «→». */
const limpio = (valor: string) => valor.replaceAll('→', '–');

/** El título no se separa de su gráfica; una tabla larga sí puede seguir en la página siguiente. */
function bloqueSeccion(numero: number, { titulo, detalle, imagen, tabla: valores }: BloqueTablero): Content[] {
  const encabezado: Content[] = [
    { text: limpio(detalle), color: colores.tenue, fontSize: 8.5, margin: [0, 0, 0, 4] },
    ...(imagen ? [{ image: imagen.png, width: Math.min(anchoUtil, imagen.width), alignment: 'center' as const, margin: [0, 2, 0, 8] as [number, number, number, number] }] : []),
  ];
  const cuerpo: Content = valores?.filas.length
    ? tabla(valores.encabezados, valores.filas.map(fila => fila.map(limpio)) as TableCell[][], {
        anchos: valores.encabezados.map((_, index) => index === 0 ? '*' : 'auto'), derecha: valores.derecha, pie: valores.pie,
      })
    : { text: 'Sin datos para estos filtros.', color: colores.tenue };
  const larga = (valores?.filas.length ?? 0) > filasPorSeccion;
  return larga && imagen
    ? [seccion(numero, limpio(titulo), encabezado), cuerpo]
    : [seccion(numero, limpio(titulo), [...encabezado, cuerpo], larga)];
}

/** Tablero completo, o una sola de sus gráficas, como documento formal: indicadores, gráficas y sus valores. */
export async function tableroDocumento(tablero: DatosTablero, generado = new Date()): Promise<TDocumentDefinitions> {
  const suelta = tablero.bloques.length === 1 && !tablero.bloques[0].cifras;
  const huella = await huellaDocumento({ ...tablero, bloques: tablero.bloques.map(({ imagen: _imagen, ...bloque }) => bloque) });
  const folio = `${suelta ? 'GRA' : 'TAB'}-${dayFormat.format(generado).replaceAll('-', '')}-${huella.slice(0, 4)}`;
  const cifras = tablero.bloques.flatMap(bloque => bloque.cifras ?? []);
  const graficas = tablero.bloques.filter(bloque => !bloque.cifras);
  const autor = texto(tablero.autor, 'NaviPort Tracking');
  const secciones: ((numero: number) => Content | Content[])[] = [
    numero => seccion(numero, 'Alcance', datos([
      { etiqueta: 'Filtros', valor: limpio(tablero.filtros) },
      { etiqueta: 'Generado por', valor: autor },
    ])),
    ...(cifras.length ? [(numero: number) => seccion(numero, 'Indicadores', datos(cifras.map(cifra => ({ ...cifra, valor: limpio(cifra.valor) })), 3))] : []),
    ...graficas.map(bloque => (numero: number) => bloqueSeccion(numero, bloque)),
    numero => seccion(numero, 'Observaciones', lista([
      'Los viajes se cuentan según su fecha de salida.',
      'Refleja los datos registrados en NaviPort y los filtros aplicados al momento de generarlo.',
    ])),
  ];
  return documentoFormal({
    titulo: suelta ? 'Informe de gráfica' : 'Informe de tablero',
    subtitulo: limpio(tablero.nombre),
    folio,
    emitido: generado,
    generado,
    claves: [
      { etiqueta: 'Viajes incluidos', valor: String(tablero.viajes) },
      { etiqueta: 'Indicadores', valor: String(cifras.length) },
      { etiqueta: 'Gráficas y tablas', valor: String(graficas.length) },
    ],
    secciones: secciones.flatMap((crear, index) => crear(index + 1)),
    huella,
    qr: `NAVIPORT|TABLERO|${folio}|${huella}`,
    firmas: [
      { rol: 'Emisor · tableros', nombre: 'NaviPort Tracking' },
      { rol: 'Generado por', nombre: autor },
    ],
    avisoPie: 'Uso interno: las cifras corresponden a los datos registrados en NaviPort al momento de generarlo.',
    logoSvg: brand.logo,
  });
}

export async function tableroPdf(tablero: DatosTablero): Promise<DownloadableFile> {
  const definicion = await tableroDocumento(tablero);
  const nombre = tablero.nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { blob: await renderPdf(definicion), filename: `naviport-${nombre || 'tablero'}-${dayFormat.format(new Date())}.pdf` };
}
