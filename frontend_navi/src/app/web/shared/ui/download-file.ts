export interface DownloadableFile {
  blob: Blob;
  filename: string;
}

const urlLifetimeMs = 1_000;

export function downloadFile({ blob, filename }: DownloadableFile): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  try { link.click(); } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), urlLifetimeMs);
  }
}
