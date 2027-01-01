import { Pipe, PipeTransform } from '@angular/core';

const DEMO = /(^|[\s#·-])DEMO(?=[\s·-]|$)/i;
/** Marca de tiempo que dejan las pruebas automáticas («1795917894511»). Un RUC también tiene 13 cifras, pero acaba en 001. */
const SELLO_QA = /\s*\b1[5-9]\d{8}(?!001\b)\d{3}\b/g;
const RUTA_QA = /\b(?:Ruta QA|QA automatizado) 1[5-9]\d{11}(?: rechazo)?/gi;

/** `true` si un código o texto es de datos de prueba (`DEMO-CARGA-068`, `DEMO · Coral`). */
export function esDemo(text: string | null | undefined): boolean {
  return !!text && (DEMO.test(text) || text.search(RUTA_QA) >= 0);
}

/**
 * El texto sin el prefijo de prueba, para que el dato real mande: `#DEMO-CARGA-068` → `#CARGA-068`,
 * `DEMO · Coral` → `Coral`, también dentro de una frase
 * («Escaneo asociado a DEMO-CARGA-072» → «… a CARGA-072»). También limpia los sellos de las pruebas automáticas
 * («Ruta QA 1795917894511» → «Ruta de prueba»). La etiqueta «Demo» solo aparece al abrir el dato.
 */
export function sinDemo(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/(^|[\s#(])DEMO-(?=\w)/gi, '$1')
    .replace(/^DEMO\s*·\s*/i, '')
    .replace(/([\s(])DEMO\s*·\s*/gi, '$1')
    .replace(/^DEMO NaviPort\s*·\s*/i, '')
    .replace(/\bEjemplo de demo\.\s*/gi, '')
    .replace(RUTA_QA, 'Ruta de prueba')
    .replace(SELLO_QA, '')
    .trim();
}

/** «CN-9823»: sin la marca de prueba ni el «#». */
export function codigoVisible(codigo: string): string {
  return sinDemo(codigo).replace(/^#/, '');
}

@Pipe({ name: 'esDemo' })
export class EsDemoPipe implements PipeTransform {
  transform(text: string | null | undefined): boolean {
    return esDemo(text);
  }
}

@Pipe({ name: 'sinDemo' })
export class SinDemoPipe implements PipeTransform {
  transform(text: string | null | undefined): string {
    return sinDemo(text);
  }
}
