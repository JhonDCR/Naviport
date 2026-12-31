import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export type PdfExportResult = 'shared' | 'downloaded' | 'opened';

@Injectable({ providedIn: 'root' })
export class PdfExportService {
  async savePdf(blob: Blob, filename: string, title?: string): Promise<PdfExportResult> {
    const safeFilename = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
    const pdfBlob =
      blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });

    if (Capacitor.isNativePlatform()) {
      const shared = await this.tryNativeShare(pdfBlob, safeFilename, title);
      if (shared) {
        return 'shared';
      }
      return this.openWithDataUriFallback(pdfBlob, safeFilename);
    }

    this.downloadViaObjectUrl(pdfBlob, safeFilename);
    return 'downloaded';
  }

  private async tryNativeShare(blob: Blob, filename: string, title?: string): Promise<boolean> {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false;
    }

    const file = new File([blob], filename, { type: 'application/pdf' });
    const shareData: ShareData = {
      title: title ?? filename,
      files: [file],
    };

    if (typeof navigator.canShare !== 'function' || !navigator.canShare(shareData)) {
      return false;
    }

    try {
      await navigator.share(shareData);
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return true;
      }
      return false;
    }
  }

  private async openWithDataUriFallback(blob: Blob, filename: string): Promise<PdfExportResult> {
    try {
      const dataUri = await this.blobToDataUri(blob);
      const link = document.createElement('a');
      link.href = dataUri;
      link.download = filename;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      return 'opened';
    } catch {
      this.downloadViaObjectUrl(blob, filename);
      return 'downloaded';
    }
  }

  private downloadViaObjectUrl(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private blobToDataUri(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('No se pudo convertir el PDF a URI de datos.'));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error('Error leyendo el archivo PDF.'));
      reader.readAsDataURL(blob);
    });
  }
}
