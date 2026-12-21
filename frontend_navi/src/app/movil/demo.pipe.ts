import { Pipe, PipeTransform } from '@angular/core';

const DEMO = /(^|[\s#·-])DEMO(?=[\s·-]|$)/i;

/** `true` si un código o texto es de datos de prueba (`DEMO-CARGA-068`, `DEMO · Coral`). */
export function esDemo(text: string | null | undefined): boolean {
  return !!text && DEMO.test(text);
}

/**
 * El texto sin el prefijo de prueba, para que el dato real mande: `#DEMO-CARGA-068` → `#CARGA-068`,
 * `DEMO · Coral` → `Coral`, también dentro de una frase
 * («Escaneo asociado a DEMO-CARGA-072» → «… a CARGA-072»). La pantalla muestra aparte una etiqueta «Demo».
 */
export function sinDemo(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/(^|[\s#(])DEMO-(?=\w)/gi, '$1')
    .replace(/^DEMO\s*·\s*/i, '')
    .replace(/(\s·\s)DEMO\s*·\s*/gi, '$1')
    .trim();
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
