import type { TDocumentDefinitions } from 'pdfmake/interfaces';

/** Genera un PDF. pdfmake y sus fuentes se descargan solo la primera vez que se usan. */
export async function renderPdf(definition: TDocumentDefinitions): Promise<Blob> {
  const [module, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  const pdfMake = ('default' in module ? module.default : module) as typeof import('pdfmake/build/pdfmake');
  pdfMake.addVirtualFileSystem(fonts);
  return pdfMake.createPdf(definition).getBlob();
}
