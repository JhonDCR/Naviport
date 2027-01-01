import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import {
  anchoUtil, cifras as franja, colores, documentoFormal, huellaDocumento, renderPdf, seccion, tabla, texto, type Dato,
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

/** Medidores y anillos (más bajos que las demás) caben al lado de sus valores. */
const altoCompacto = 300;
/** Una lista de viajes puede tener cientos de filas: el informe trae las primeras y dice cuántas faltan. */
const maxFilas = 24;
const cifrasPorFila = 4;

/** El título no se separa de su gráfica; una tabla larga sí puede seguir en la página siguiente. */
function bloqueSeccion({ titulo, imagen, tabla: completa }: BloqueTablero): Content[] {
  const valores = completa && { ...completa, filas: completa.filas.slice(0, maxFilas) };
  const ocultas = (completa?.filas.length ?? 0) - maxFilas;
  const compacta = !!imagen && imagen.height <= altoCompacto;
  const grafica: Content[] = imagen
    ? [{ image: imagen.png, width: compacta ? 250 : Math.min(anchoUtil - 40, imagen.width), alignment: 'center' as const, margin: [0, 0, 0, 6] as [number, number, number, number] }] : [];
  const cuerpo: Content = valores?.filas.length
    ? { stack: [tabla(valores.encabezados, valores.filas.map(fila => fila.map(limpio)) as TableCell[][], {
        anchos: valores.encabezados.map((_, index) => index === 0 ? '*' : 'auto'), derecha: valores.derecha, pie: valores.pie,
      }), ...(ocultas > 0 ? [{ text: `Se muestran ${maxFilas} de ${completa?.filas.length} filas; el total las incluye todas.`, fontSize: 8, color: colores.tenue, margin: [0, 4, 0, 0] as [number, number, number, number] }] : [])] }
    : { text: 'Sin datos para estos filtros.', color: colores.tenue };
  const larga = (valores?.filas.length ?? 0) > filasPorSeccion;
  if (compacta && !larga) {
    return [seccion(null, limpio(titulo), { columns: [{ width: 250, stack: grafica }, { width: '*', margin: [0, 24, 0, 0], stack: [cuerpo] }], columnGap: 16 })];
  }
  return larga && imagen
    ? [seccion(null, limpio(titulo), grafica), cuerpo]
    : [seccion(null, limpio(titulo), [...grafica, cuerpo], larga)];
}

/** Tablero completo, o una sola de sus gráficas, como documento formal: indicadores, gráficas y sus valores. */
export async function tableroDocumento(tablero: DatosTablero, generado = new Date()): Promise<TDocumentDefinitions> {
  const suelta = tablero.bloques.length === 1 && !tablero.bloques[0].cifras;
  const huella = await huellaDocumento({ ...tablero, bloques: tablero.bloques.map(({ imagen: _imagen, ...bloque }) => bloque) });
  const folio = `${suelta ? 'GRA' : 'TAB'}-${dayFormat.format(generado).replaceAll('-', '')}-${huella.slice(0, 4)}`;
  const cifras = tablero.bloques.flatMap(bloque => bloque.cifras ?? []);
  const graficas = tablero.bloques.filter(bloque => !bloque.cifras);
  const autor = texto(tablero.autor, 'NaviPort Tracking');
  const filas = Array.from({ length: Math.ceil(cifras.length / cifrasPorFila) }, (_, fila) => cifras.slice(fila * cifrasPorFila, (fila + 1) * cifrasPorFila));
  return documentoFormal({
    titulo: suelta ? 'Informe de gráfica' : 'Informe de tablero',
    subtitulo: '',
    folio,
    emitido: generado,
    generado,
    claves: [],
    breve: true,
    secciones: [
      { text: limpio(tablero.nombre), fontSize: 19, bold: true, color: colores.marino, margin: [0, 20, 0, 0] },
      { text: `${tablero.viajes} ${tablero.viajes === 1 ? 'viaje' : 'viajes'} · ${limpio(tablero.filtros)}`, fontSize: 9.5, color: colores.tenue, margin: [0, 2, 0, 0] },
      ...filas.map(fila => franja(fila.map(cifra => ({ ...cifra, valor: limpio(cifra.valor) })))),
      ...graficas.flatMap(bloqueSeccion),
    ],
    huella,
    qr: `NAVIPORT|TABLERO|${folio}|${huella}`,
    firmas: [{ rol: 'Generado por', nombre: autor }],
    avisoPie: 'Uso interno.',
    logoSvg: brand.logo,
  });
}

export async function tableroPdf(tablero: DatosTablero): Promise<DownloadableFile> {
  const definicion = await tableroDocumento(tablero);
  const nombre = tablero.nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { blob: await renderPdf(definicion), filename: `naviport-${nombre || 'tablero'}-${dayFormat.format(new Date())}.pdf` };
}
