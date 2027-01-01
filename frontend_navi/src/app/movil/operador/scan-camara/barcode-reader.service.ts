import { Injectable, signal } from '@angular/core';

/** API `BarcodeDetector` del navegador (Chrome y WebView de Android, Safari reciente). No está en los tipos de TS. */
interface DetectedBarcode { rawValue: string; format: string }
interface BarcodeDetectorInstance { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> }
interface BarcodeDetectorStatic {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?(): Promise<string[]>;
}

/** QR y los códigos de barras habituales en etiquetas de contenedores y documentos de embarque. */
export const BARCODE_FORMATS = ['qr_code', 'data_matrix', 'code_128', 'code_39', 'ean_13', 'itf', 'pdf417'];

// Letras, dígitos y guiones, con al menos un dígito: así una palabra suelta no pasa por código.
const CONTAINER_CODE = /^#?(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{2,23}$/;
const ISO_6346 = /\b([A-Z]{3}[UJZ])\s?(\d{6})\s?(\d)\b/;

/**
 * Extrae el código de contenedor de lo que trae un QR o código de barras: el código solo
 * (`MSCU1234567`, `#CN-9823`), una URL con `?contenedor=` o `?codigo=`, un JSON con
 * `codigoContenedor` o un texto que contenga un código ISO 6346. `null` si no hay ninguno.
 */
export function containerCodeFromBarcode(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const clean = (value: unknown) => {
    if (typeof value !== 'string') return null;
    const code = value.trim().toUpperCase().replace(/\s+/g, '');
    return CONTAINER_CODE.test(code) ? code.replace(/^#/, '') : null;
  };

  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text) as Record<string, unknown>;
      return clean(data['codigoContenedor'] ?? data['contenedor'] ?? data['codigo']);
    } catch {
      return null;
    }
  }
  if (/^https?:\/\//i.test(text)) {
    try {
      const params = new URL(text).searchParams;
      return clean(params.get('contenedor') ?? params.get('codigo') ?? params.get('codigoContenedor'));
    } catch {
      return null;
    }
  }
  const direct = clean(text);
  if (direct) return direct;
  const iso = text.toUpperCase().match(ISO_6346);
  return iso ? `${iso[1]}${iso[2]}${iso[3]}` : null;
}

function detectorClass(): BarcodeDetectorStatic | null {
  const candidate = (globalThis as { BarcodeDetector?: BarcodeDetectorStatic }).BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

/** Analiza un fotograma del video y devuelve el texto de los códigos que encuentre (vacío si no hay). */
export type LectorDeCodigos = (video: HTMLVideoElement) => Promise<string[]>;

/** El detector del propio navegador; `null` si no existe o no lee ninguno de los formatos que usamos. */
export async function lectorNativo(): Promise<LectorDeCodigos | null> {
  const Detector = detectorClass();
  if (!Detector) return null;
  try {
    const available = (await Detector.getSupportedFormats?.()) ?? BARCODE_FORMATS;
    const formats = BARCODE_FORMATS.filter((format) => available.includes(format));
    if (!formats.length) return null;
    const detector = new Detector({ formats });
    return async (video) => (await detector.detect(video)).map((barcode) => barcode.rawValue);
  } catch {
    return null;
  }
}

/** Código de contenedor del QR o código de barras de una foto; `null` si no trae ninguno. */
export async function codigoEnFoto(foto: Blob): Promise<string | null> {
  const Detector = detectorClass();
  if (Detector) {
    try {
      const imagen = await createImageBitmap(foto);
      const leidos = await new Detector().detect(imagen);
      imagen.close();
      const codigo = leidos.map(({ rawValue }) => containerCodeFromBarcode(rawValue)).find(Boolean);
      if (codigo) return codigo;
    } catch {
      // Sin soporte real del detector se intenta con ZXing.
    }
  }
  const url = URL.createObjectURL(foto);
  try {
    const { BrowserMultiFormatReader } = await import('@zxing/browser');
    return containerCodeFromBarcode((await new BrowserMultiFormatReader().decodeFromImageUrl(url)).getText());
  } catch {
    return null; // ZXing lanza una excepción cuando la foto no trae código.
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Ancho máximo del fotograma que se pasa a ZXing: más grande no lee mejor y tarda más.
const ZXING_MAX_WIDTH = 720;

/**
 * Respaldo en JavaScript (ZXing) para navegadores sin `BarcodeDetector`. Se descarga solo la primera
 * vez que hace falta, así no pesa en el arranque de la app. `null` si no se pudo cargar.
 */
export async function lectorZxing(): Promise<LectorDeCodigos | null> {
  try {
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'),
      import('@zxing/library'),
    ]);
    const hints = new Map<unknown, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
      BarcodeFormat.EAN_13, BarcodeFormat.ITF, BarcodeFormat.PDF_417,
    ]]]);
    const reader = new BrowserMultiFormatReader(hints as ConstructorParameters<typeof BrowserMultiFormatReader>[0]);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    return async (video) => {
      if (!video.videoWidth || !video.videoHeight) return [];
      const scale = Math.min(1, ZXING_MAX_WIDTH / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      try {
        return [reader.decodeFromCanvas(canvas).getText()];
      } catch {
        return []; // ZXing lanza una excepción cuando el fotograma no trae código.
      }
    };
  } catch {
    return null;
  }
}

/**
 * Lee QR y códigos de barras del video en vivo, unas cuatro veces por segundo. Usa el detector del
 * navegador (Chrome y WebView de Android) y, donde no existe, ZXing cargado bajo demanda. Si ninguno
 * está disponible, `supported` queda en `false` y la página ofrece el OCR o la entrada manual.
 * Se crea por página, como la cámara.
 */
@Injectable()
export class BarcodeReaderService {
  readonly supported = signal(true);
  readonly reading = signal(false);
  /** Respaldo cuando no hay detector nativo; reemplazable en pruebas. */
  loadFallback: () => Promise<LectorDeCodigos | null> = lectorZxing;
  private lector: LectorDeCodigos | null = null;
  private intervalMs = 250;
  private timer?: ReturnType<typeof setTimeout>;
  private session = 0;

  async start(video: HTMLVideoElement, onCode: (code: string, raw: string) => void): Promise<boolean> {
    this.stop();
    const session = this.session;
    if (!this.lector) {
      const nativo = await lectorNativo();
      // ZXing corre en JavaScript: se le da algo más de tiempo entre fotogramas.
      this.lector = nativo ?? await this.loadFallback();
      this.intervalMs = nativo ? 250 : 400;
    }
    if (!this.lector) {
      this.supported.set(false);
      return false;
    }
    // Si se pidió detener mientras se cargaba el lector, no se empieza.
    if (session !== this.session) return false;

    const lector = this.lector;
    this.reading.set(true);
    const tick = async () => {
      if (session !== this.session) return;
      if (video.readyState >= 2) {
        try {
          for (const raw of await lector(video)) {
            const code = containerCodeFromBarcode(raw);
            if (code && session === this.session) {
              this.stop();
              onCode(code, raw);
              return;
            }
          }
        } catch {
          // Un fotograma que no se pudo analizar no detiene la lectura.
        }
      }
      if (session === this.session) this.timer = setTimeout(() => void tick(), this.intervalMs);
    };
    void tick();
    return true;
  }

  stop(): void {
    this.session++;
    clearTimeout(this.timer);
    this.reading.set(false);
  }
}
