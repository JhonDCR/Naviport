import { describe, expect, it } from 'vitest';
import { extractContainerCodes } from './container-ocr.service';

describe('Lectura OCR de códigos de contenedor', () => {
  it('normaliza los formatos de NaviPort y los códigos ISO 6346', () => {
    expect(extractContainerCodes('Contenedor #CN 98O3 y MSCU 1234567')).toEqual([
      'CN-9803',
      'MSCU1234567',
    ]);
  });

  it('corrige confusiones comunes de OCR en la parte numérica y elimina duplicados', () => {
    expect(extractContainerCodes('CN-I234 CN-1234 ABCD 12S4567')).toEqual([
      'CN-1234',
      'ABCD1254567',
    ]);
  });

  it('no devuelve texto que no parezca un código de contenedor', () => {
    expect(extractContainerCodes('Sello en buen estado, muelle 3')).toEqual([]);
  });
});
