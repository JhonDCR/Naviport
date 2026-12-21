import { Injectable } from '@angular/core';
import type { Worker } from 'tesseract.js';
import { registrarError } from '../../../core/registro-errores';

export interface OcrProgress {
  label: string;
  progress: number;
}

export interface ContainerOcrResult {
  candidates: string[];
  confidence: number;
}

const OCR_DIGIT_CORRECTIONS: Record<string, string> = {
  B: '8',
  D: '0',
  G: '6',
  I: '1',
  L: '1',
  O: '0',
  Q: '0',
  S: '5',
  Z: '2',
};

export function extractContainerCodes(text: string): string[] {
  const normalizedText = text.toUpperCase().replace(/[\u2010-\u2015]/g, '-');
  const codes = new Set<string>();
  const appCodePattern = /(?:#\s*)?\bCN\s*[-\s]?\s*([0-9A-Z]{4})\b/g;
  const isoCodePattern = /\b([A-Z]{4})\s*[-\s]?\s*([0-9A-Z]{6,7})\b/g;

  for (const match of normalizedText.matchAll(appCodePattern)) {
    const serial = correctOcrDigits(match[1]);
    if (/^\d{4}$/.test(serial)) codes.add(`CN-${serial}`);
  }

  for (const match of normalizedText.matchAll(isoCodePattern)) {
    const serial = correctOcrDigits(match[2]);
    if (/^\d{6,7}$/.test(serial)) codes.add(`${match[1]}${serial}`);
  }

  return [...codes];
}

function correctOcrDigits(value: string): string {
  return [...value].map((character) => OCR_DIGIT_CORRECTIONS[character] ?? character).join('');
}

@Injectable({ providedIn: 'root' })
export class ContainerOcrService {
  private workerPromise: Promise<Worker> | null = null;

  async read(file: File, onProgress?: (progress: OcrProgress) => void): Promise<ContainerOcrResult> {
    const worker = await this.getWorker(onProgress);
    onProgress?.({ label: 'Leyendo el código de la foto', progress: 0 });
    const { data } = await worker.recognize(file, { rotateAuto: true });

    return {
      candidates: extractContainerCodes(data.text),
      confidence: Math.round(data.confidence),
    };
  }

  async terminate(): Promise<void> {
    const workerPromise = this.workerPromise;
    this.workerPromise = null;
    if (!workerPromise) return;

    const worker = await workerPromise.catch(() => null);
    if (worker) await worker.terminate();
  }

  private getWorker(onProgress?: (progress: OcrProgress) => void): Promise<Worker> {
    if (!this.workerPromise) {
      let workerPromise: Promise<Worker>;
      workerPromise = import('tesseract.js')
        .then(({ createWorker, PSM }) =>
          createWorker(
            'eng',
            1,
            {
              corePath: this.assetUrl('assets/tesseract/tesseract-core-lstm.wasm.js'),
              workerPath: this.assetUrl('assets/tesseract/worker.min.js'),
              langPath: this.assetUrl('assets/tessdata'),
              workerBlobURL: false,
              gzip: true,
              logger: ({ status, progress }) => {
                onProgress?.({ label: this.progressLabel(status), progress });
              },
              errorHandler: (error: unknown) => registrarError('ocr-motor', error),
            },
            { load_number_dawg: '0' },
          ).then(async (worker) => {
            try {
              await worker.setParameters({
                tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- ',
                tessedit_pageseg_mode: PSM.SPARSE_TEXT,
              });
              return worker;
            } catch (error) {
              await worker.terminate();
              throw error;
            }
          }),
        )
        .catch((error: unknown) => {
          if (this.workerPromise === workerPromise) this.workerPromise = null;
          throw error;
        });
      this.workerPromise = workerPromise;
    }

    return this.workerPromise;
  }

  private assetUrl(path: string): string {
    return new URL(path, document.baseURI).toString();
  }

  private progressLabel(status: string): string {
    switch (status) {
      case 'loading tesseract core':
        return 'Preparando el lector';
      case 'loading language traineddata':
        return 'Cargando el modelo de lectura';
      case 'initializing tesseract':
        return 'Iniciando el lector';
      case 'recognizing text':
        return 'Leyendo el código de la foto';
      default:
        return 'Preparando la lectura';
    }
  }
}
