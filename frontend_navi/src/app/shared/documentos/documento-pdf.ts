import type {
  Content,
  ContentTable,
  CustomTableLayout,
  DynamicContent,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces';

/**
 * Plantilla formal de todos los PDF de NaviPort, móvil y web (manifiesto, comprobante, reporte): encabezado con la
 * marca, el título, el folio y la emisión en hora de Guayaquil; franja de datos clave; secciones con datos en
 * tarjetas y tablas; validación con huella y QR; y pie con «Página x de y» y el aviso de integridad.
 * Solo arma la definición de pdfmake: es pura y se prueba sin generar el archivo.
 */

export const colores = {
  primario: '#005cff',
  marino: '#0a2e5c',
  tinta: '#1f2937',
  tenue: '#64748b',
  borde: '#d8e0ea',
  superficie: '#f4f7fb',
  ok: '#13804a',
  aviso: '#9a5208',
  peligro: '#b3261e',
} as const;

export type Tono = 'ok' | 'aviso' | 'peligro' | 'neutro';

const zonaHoraria = 'America/Guayaquil';
const formatoFecha = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short', year: 'numeric', timeZone: zonaHoraria });
const formatoFechaHora = new Intl.DateTimeFormat('es-EC', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zonaHoraria,
});
const formatoDinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
const formatoNumero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });

export const POR_CONFIRMAR = 'Por confirmar';

/** Texto limpio; vacío, «N/A» o «N/D» se muestran como «Por confirmar» (o el reemplazo indicado). */
export function texto(valor: unknown, reemplazo = POR_CONFIRMAR): string {
  const limpio = typeof valor === 'string' ? valor.trim() : typeof valor === 'number' ? String(valor) : '';
  return limpio && !/^n\/?[ad]$/i.test(limpio) ? limpio : reemplazo;
}

/** Ruta «Shanghai – Guayaquil». Con raya y no con flecha: la fuente del PDF (Roboto) no trae «→». */
export function ruta(origen: unknown, destino: unknown): string {
  return `${texto(origen)} – ${texto(destino)}`;
}

/** «en_ruta» → «En ruta». */
export function frase(valor: unknown, reemplazo = POR_CONFIRMAR): string {
  const limpio = texto(valor, reemplazo).replaceAll('_', ' ');
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function aFecha(valor: unknown): Date | null {
  if (valor instanceof Date) return Number.isFinite(valor.getTime()) ? valor : null;
  if (typeof valor !== 'string' && typeof valor !== 'number') return null;
  const fecha = new Date(valor);
  return Number.isFinite(fecha.getTime()) ? fecha : null;
}

export function fecha(valor: unknown): string {
  const f = aFecha(valor);
  return f ? formatoFecha.format(f) : POR_CONFIRMAR;
}

/** Fecha y hora de Guayaquil, con la zona explícita: «21 dic 2026, 20:53 (hora de Guayaquil, UTC−5)». */
export function fechaHoraGuayaquil(valor: unknown): string {
  const f = aFecha(valor);
  return f ? `${formatoFechaHora.format(f)} (hora de Guayaquil, UTC−5)` : POR_CONFIRMAR;
}

export function fechaHoraCorta(valor: unknown): string {
  const f = aFecha(valor);
  return f ? formatoFechaHora.format(f) : POR_CONFIRMAR;
}

export function dinero(valor: unknown): string {
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? formatoDinero.format(n) : POR_CONFIRMAR;
}

export function numero(valor: unknown): string {
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? formatoNumero.format(n) : POR_CONFIRMAR;
}

/** «Guayaquil (Puerto Marítimo - ECU)» → { ciudad: 'Guayaquil', detalle: 'Puerto Marítimo - ECU' }. */
export function puerto(valor: unknown): { ciudad: string; detalle: string } {
  const [ciudad, detalle] = texto(valor).split(' (');
  return { ciudad, detalle: detalle ? detalle.replace(/\)$/, '') : '' };
}

/**
 * Huella del documento: SHA-256 del contenido (12 caracteres en grupos de 4). Si el navegador no ofrece
 * `crypto.subtle` (contexto no seguro), usa FNV-1a, que identifica igual el contenido aunque no es criptográfica.
 */
export async function huellaDocumento(contenido: unknown): Promise<string> {
  const datos = new TextEncoder().encode(JSON.stringify(contenido));
  let hex: string;
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = new Uint8Array(await subtle.digest('SHA-256', datos));
    hex = Array.from(digest.slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (const b of datos) {
      h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ b, 0x811c9dc5) >>> 0;
    }
    hex = (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
  }
  return hex.toUpperCase().match(/.{4}/g)!.join('-');
}

// ── Piezas ──

const margenPagina = 40;
/** Ancho útil de A4 (595 pt) sin márgenes. */
export const anchoUtil = 595 - margenPagina * 2;

export const tonoColor: Record<Tono, string> = { ok: colores.ok, aviso: colores.aviso, peligro: colores.peligro, neutro: colores.tinta };

const tarjeta: CustomTableLayout = {
  hLineWidth: () => 0.75, vLineWidth: () => 0.75, hLineColor: () => colores.borde, vLineColor: () => colores.borde,
  paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 6, paddingBottom: () => 6,
};

const tablaDatos: CustomTableLayout = {
  hLineWidth: (i, nodo) => (i === 0 || i === nodo.table.body.length ? 0.75 : i === 1 ? 0.75 : 0.5),
  vLineWidth: () => 0,
  hLineColor: (i) => (i === 1 ? colores.marino : colores.borde),
  fillColor: (fila) => (fila === 0 ? colores.superficie : null),
  paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 4, paddingBottom: () => 4,
};

/** Par etiqueta / valor, para las tarjetas de datos. */
export interface Dato {
  etiqueta: string;
  valor: string;
  tono?: Tono;
}

function celdaDato(dato: Dato | undefined): Content {
  if (!dato) return { text: '' };
  return {
    stack: [
      { text: dato.etiqueta.toUpperCase(), style: 'etiqueta' },
      { text: dato.valor, style: 'valor', color: tonoColor[dato.tono ?? 'neutro'] },
    ],
  };
}

/** Tarjeta con datos en una rejilla de `columnas` (2 por defecto). */
export function datos(lista: Dato[], columnas = 2): ContentTable {
  const filas: TableCell[][] = [];
  for (let i = 0; i < lista.length; i += columnas) {
    filas.push(Array.from({ length: columnas }, (_, j) => celdaDato(lista[i + j])));
  }
  return { table: { widths: Array(columnas).fill('*'), body: filas }, layout: tarjeta };
}

/** Sin un dato no se deja un «Por confirmar» suelto: la línea no se imprime. */
export const conDato = (lista: Dato[]): Dato[] => lista.filter(({ valor }) => valor !== POR_CONFIRMAR);

const sinBordes = {
  hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 16, paddingTop: () => 0, paddingBottom: () => 8,
};

/** Datos en rejilla, sin recuadros. */
export function rejilla(lista: Dato[], columnas: number): Content {
  const filas: TableCell[][] = [];
  for (let i = 0; i < lista.length; i += columnas) {
    filas.push(Array.from({ length: columnas }, (_, j): TableCell => {
      const dato = lista[i + j];
      return dato ? { stack: [{ text: dato.etiqueta, fontSize: 8, color: colores.tenue }, { text: dato.valor, fontSize: 10.5, bold: true, color: tonoColor[dato.tono ?? 'neutro'], margin: [0, 2, 0, 0] }] } : '';
    }));
  }
  return { table: { widths: Array(columnas).fill('*'), body: filas }, layout: sinBordes };
}

/** Las cifras que se leen primero, en grande. */
export function cifras(lista: Dato[]): Content {
  return {
    margin: [0, 20, 0, 6],
    columns: lista.map(({ etiqueta, valor, tono }) => ({
      width: '*',
      stack: [
        { text: etiqueta, fontSize: 8.5, color: colores.tenue },
        { text: valor, fontSize: lista.length > 3 ? 14 : 17, bold: true, color: tonoColor[tono ?? 'neutro'], margin: [0, 2, 0, 0] },
      ],
    })),
    columnGap: 12,
  };
}

export interface Parte {
  rol: string;
  lineas: { texto: string; destacado?: boolean; tenue?: boolean }[];
}

/** Partes del documento (remitente, consignatario, pagador…) lado a lado, en paneles de la misma altura. */
export function partes(lista: Parte[]): ContentTable {
  return {
    table: { widths: lista.map(() => '*'), body: [lista.map(({ rol, lineas }) => parte(rol, lineas))] },
    layout: tarjeta,
  };
}

function parte(rol: string, lineas: Parte['lineas']): Content {
  return {
        stack: [
          { text: rol.toUpperCase(), style: 'etiqueta', margin: [0, 0, 0, 3] },
          ...lineas.map((l) => ({
            text: l.texto,
            bold: l.destacado,
            fontSize: l.destacado ? 10.5 : 9,
            color: l.tenue ? colores.tenue : colores.tinta,
            margin: [0, 1, 0, 0] as [number, number, number, number],
          })),
        ],
  };
}

/** Tabla con encabezado sombreado; `alinear` indica qué columnas van a la derecha (cifras). */
export function tabla(
  encabezados: string[],
  filas: TableCell[][],
  opciones: { anchos?: (string | number)[]; derecha?: number[]; pie?: TableCell[] } = {},
): ContentTable {
  const derecha = new Set(opciones.derecha ?? []);
  const alinear = (celda: TableCell, i: number): TableCell => {
    if (!derecha.has(i)) return celda;
    return typeof celda === 'object' && celda !== null
      ? ({ ...(celda as object), alignment: 'right' } as TableCell)
      : { text: String(celda), alignment: 'right' };
  };
  const body: TableCell[][] = [
    encabezados.map((e, i) => ({ text: e.toUpperCase(), style: 'th', alignment: derecha.has(i) ? 'right' : 'left' })),
    ...filas.map((fila) => fila.map(alinear)),
  ];
  if (opciones.pie) body.push(opciones.pie.map((c, i) => alinear(typeof c === 'string' ? { text: c, bold: true } : c, i)));
  return {
    table: { headerRows: 1, dontBreakRows: true, widths: opciones.anchos ?? encabezados.map(() => '*'), body },
    layout: tablaDatos,
    fontSize: 8.5,
  };
}

/**
 * Título de sección numerado con una línea fina debajo. La sección no se parte entre páginas salvo que sea
 * `divisible`; con `null` va sin número (una tabla que puede ser más larga que una hoja, como el historial).
 */
export function seccion(numeroSeccion: number | null, titulo: string, contenido: Content | Content[], divisible = false): Content {
  return {
    unbreakable: !divisible,
    stack: [
      {
        columns: [
          ...(numeroSeccion === null ? [] : [{ text: String(numeroSeccion).padStart(2, '0'), width: 18, style: 'seccionNum' }]),
          { text: titulo.toUpperCase(), style: 'seccion' },
        ],
      },
      { canvas: [{ type: 'line', x1: 0, y1: 2, x2: anchoUtil, y2: 2, lineWidth: 0.5, lineColor: colores.borde }], margin: [0, 0, 0, 6] },
      ...(Array.isArray(contenido) ? contenido : [contenido]),
    ],
    margin: [0, 10, 0, 0],
  };
}

export function lista(items: string[]): Content {
  return { ul: items, fontSize: 9, color: colores.tinta, markerColor: colores.tenue, margin: [2, 0, 0, 0] };
}

// ── Documento ──

export interface DocumentoFormal {
  /** «Manifiesto de carga». */
  titulo: string;
  /** Línea bajo el título, p. ej. «Bill of Lading · copia del consignatario». */
  subtitulo: string;
  /** Folio o referencia del documento. */
  folio: string;
  /** Emisión del documento (se muestra en hora de Guayaquil). */
  emitido: unknown;
  /** Momento de generación del archivo; también en hora de Guayaquil, en el pie. */
  generado: Date;
  /** Franja de datos clave bajo el encabezado (3 o 4). */
  claves: Dato[];
  /** Secciones del cuerpo, ya numeradas. */
  secciones: Content[];
  /** Huella del contenido, de `huellaDocumento`. */
  huella: string;
  /** Texto del QR de validación. */
  qr: string;
  /** Firmas o validaciones al pie del cuerpo. */
  firmas: { rol: string; nombre: string }[];
  /** Documento de lectura rápida: sin franja de claves y con una validación corta (QR, huella y las firmas). */
  breve?: boolean;
  /** Marca de agua (p. ej. «PAGO DE PRUEBA»). */
  marcaAgua?: string;
  /** Aviso del pie; por defecto, el de los documentos de un envío. */
  avisoPie?: string;
  /** Isotipo en SVG; sin él se dibuja un sello sencillo con la inicial. */
  logoSvg?: string | null;
}

function marca(logoSvg: string | null | undefined): Content[] {
  return logoSvg
    ? [{ svg: logoSvg, width: 30 }]
    : [
        { canvas: [{ type: 'rect', x: 0, y: 0, w: 30, h: 30, r: 6, color: colores.marino }] },
        { text: 'N', color: '#ffffff', bold: true, fontSize: 17, alignment: 'center', margin: [0, -25, 0, 0] },
      ];
}

function encabezado(doc: DocumentoFormal): Content[] {
  return [
    {
      columns: [
        { width: 30, stack: marca(doc.logoSvg) },
        {
          width: '*',
          margin: [8, 2, 0, 0],
          stack: [
            { text: 'NaviPort', bold: true, fontSize: 15, color: colores.marino },
            { text: 'Logística marítima · Guayaquil, Ecuador', fontSize: 7.5, color: colores.tenue },
          ],
        },
        {
          width: 'auto',
          alignment: 'right',
          stack: [
            { text: doc.titulo.toUpperCase(), bold: true, fontSize: 13, color: colores.tinta, characterSpacing: 0.4 },
            { text: doc.subtitulo || ' ', fontSize: doc.subtitulo ? 7.5 : 3, color: colores.tenue, margin: [0, 1, 0, 4] },
            { text: [{ text: 'Folio  ', color: colores.tenue }, { text: doc.folio, bold: true, color: colores.primario }], fontSize: 9 },
            { text: [{ text: 'Emisión  ', color: colores.tenue }, doc.breve ? fecha(doc.emitido) : fechaHoraGuayaquil(doc.emitido)], fontSize: 8 },
          ],
        },
      ],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 8, x2: anchoUtil, y2: 8, lineWidth: 1.5, lineColor: colores.marino }] },
    ...(doc.breve ? [] : [{
      margin: [0, 10, 0, 0] as [number, number, number, number],
      table: { widths: doc.claves.map(() => '*'), body: [doc.claves.map((c) => celdaDato(c))] },
      layout: { ...tarjeta, fillColor: () => colores.superficie },
    }]),
  ];
}

function validacion(doc: DocumentoFormal, numeroSeccion: number): Content {
  if (doc.breve) {
    return {
      unbreakable: true,
      margin: [0, 24, 0, 0],
      columns: [
        { qr: doc.qr, fit: 84, foreground: colores.marino, width: 100 },
        {
          width: '*',
          margin: [0, 14, 0, 0],
          stack: [
            { text: 'HUELLA DEL DOCUMENTO', style: 'etiqueta' },
            { text: doc.huella, bold: true, fontSize: 12, color: colores.marino, margin: [0, 2, 0, 4] },
            { text: 'Escanea el QR para cotejar el folio.', fontSize: 8, color: colores.tenue },
          ],
        },
        ...doc.firmas.map((f) => ({
          width: 180,
          margin: [0, 44, 0, 0] as [number, number, number, number],
          stack: [
            { canvas: [{ type: 'line' as const, x1: 0, y1: 0, x2: 180, y2: 0, lineWidth: 0.6, lineColor: colores.tinta }] },
            { text: f.nombre, fontSize: 9, bold: true, margin: [0, 4, 0, 0] as [number, number, number, number] },
            { text: f.rol, fontSize: 8, color: colores.tenue },
          ],
        })),
      ],
    };
  }
  return seccion(numeroSeccion, 'Firma y validación', {
    columns: [
      { qr: doc.qr, fit: 66, foreground: colores.marino, width: 72 },
      {
        width: '*',
        margin: [6, 0, 0, 0],
        stack: [
          { text: 'HUELLA DEL DOCUMENTO', style: 'etiqueta' },
          { text: doc.huella, bold: true, fontSize: 11, color: colores.marino, characterSpacing: 0.6, margin: [0, 1, 0, 4] },
          {
            text: 'Documento emitido electrónicamente por NaviPort Tracking. La huella cambia si se altera cualquier dato; '
              + 'el QR contiene el folio y la huella para cotejarlos.',
            fontSize: 7.5,
            color: colores.tenue,
          },
          {
            margin: [0, 14, 0, 0],
            columns: doc.firmas.map((f) => ({
              width: '*',
              stack: [
                { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 150, y2: 0, lineWidth: 0.6, lineColor: colores.tinta }] },
                { text: f.nombre, fontSize: 8.5, bold: true, margin: [0, 3, 0, 0] },
                { text: f.rol, fontSize: 7.5, color: colores.tenue },
              ],
            })),
            columnGap: 16,
          },
        ],
      },
    ],
  });
}

/** Pie: aviso de integridad a la izquierda y «Página x de y» a la derecha, en todas las páginas. */
export function piePagina(doc: Pick<DocumentoFormal, 'titulo' | 'folio' | 'huella' | 'generado' | 'avisoPie'>): DynamicContent {
  return (paginaActual: number, totalPaginas: number) => ({
    margin: [margenPagina, 10, margenPagina, 0],
    stack: [
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: anchoUtil, y2: 0, lineWidth: 0.5, lineColor: colores.borde }] },
      {
        margin: [0, 5, 0, 0],
        columns: [
          {
            width: '*',
            fontSize: 6.8,
            color: colores.tenue,
            text: [
              { text: `${doc.titulo} ${doc.folio} · huella ${doc.huella}. `, bold: true },
              `Generado el ${fechaHoraGuayaquil(doc.generado)}. `
                + (doc.avisoPie ?? 'Documento informativo: consulte el estado vigente en la app NaviPort con este folio antes de usarlo en trámites.'),
            ],
          },
          { width: 70, text: `Página ${paginaActual} de ${totalPaginas}`, alignment: 'right', fontSize: 7.5, bold: true, color: colores.tinta },
        ],
      },
    ],
  });
}

/** Desde la página 2, un encabezado breve con el título y el folio. */
function encabezadoContinuo(doc: DocumentoFormal): DynamicContent {
  return (paginaActual: number) =>
    paginaActual === 1
      ? null
      : {
          margin: [margenPagina, 22, margenPagina, 0],
          columns: [
            { text: 'NaviPort', bold: true, fontSize: 9, color: colores.marino },
            { text: `${doc.titulo} · ${doc.folio}`, alignment: 'right', fontSize: 8, color: colores.tenue },
          ],
        };
}

export function documentoFormal(doc: DocumentoFormal): TDocumentDefinitions {
  return {
    pageSize: 'A4',
    pageMargins: [margenPagina, 40, margenPagina, 52],
    info: { title: `${doc.titulo} ${doc.folio}`, author: 'NaviPort Tracking', subject: doc.subtitulo, creator: 'NaviPort Tracking' },
    ...(doc.marcaAgua ? { watermark: { text: doc.marcaAgua, color: colores.tenue, opacity: 0.07, bold: true, fontSize: 64 } } : {}),
    header: encabezadoContinuo(doc),
    footer: piePagina(doc),
    content: [...encabezado(doc), ...doc.secciones, validacion(doc, doc.secciones.length + 1)],
    defaultStyle: { fontSize: 9, color: colores.tinta, lineHeight: 1.15 },
    styles: {
      etiqueta: { fontSize: 6.8, bold: true, color: colores.tenue, characterSpacing: 0.5 },
      valor: { fontSize: 9.5, bold: true, margin: [0, 1, 0, 0] },
      seccion: { fontSize: 8.5, bold: true, color: colores.marino, characterSpacing: 0.6 },
      seccionNum: { fontSize: 8.5, bold: true, color: colores.primario },
      th: { fontSize: 6.8, bold: true, color: colores.tenue, characterSpacing: 0.4 },
    },
  };
}

// ── Generación ──

let logoCache: Promise<string | null> | null = null;

/** Isotipo de la marca (`assets/brand`); si no se puede leer, el documento usa el sello con la inicial. */
export function cargarLogo(): Promise<string | null> {
  logoCache ??= fetch('assets/brand/naviport-isotipo-azul.svg')
    .then((r) => (r.ok ? r.text() : null))
    .then((svg) => (svg && svg.includes('<svg') ? svg : null))
    .catch(() => null);
  return logoCache;
}

/** Genera el PDF. pdfmake y sus fuentes se descargan solo la primera vez que se usan. */
export async function renderPdf(definicion: TDocumentDefinitions): Promise<Blob> {
  const [modulo, { default: fuentes }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  const pdfMake = ('default' in modulo ? modulo.default : modulo) as typeof import('pdfmake/build/pdfmake');
  pdfMake.addVirtualFileSystem(fuentes);
  return pdfMake.createPdf(definicion).getBlob();
}
