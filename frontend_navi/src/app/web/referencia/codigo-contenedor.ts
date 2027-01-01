/** Valor de cada letra en la norma ISO 6346: de 10 a 38, saltando los múltiplos de 11. */
const VALOR_LETRA = new Map<string, number>();
for (let letra = 0, valor = 10; letra < 26; letra++, valor++) {
  if (valor % 11 === 0) valor++;
  VALOR_LETRA.set(String.fromCharCode(65 + letra), valor);
}

export type RevisionCodigo =
  | { estado: 'vacio' }
  | { estado: 'incompleto'; faltan: number }
  | { estado: 'formato' }
  | { estado: 'correcto'; codigo: string }
  | { estado: 'digito'; esperado: number };

export const limpiarCodigo = (texto: string): string => texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);

/** Dígito de control de los diez primeros caracteres: suma ponderada por potencias de 2, módulo 11 (el 10 cuenta como 0). */
export function digitoDeControl(diez: string): number {
  const suma = [...diez].reduce((total, c, i) => total + (VALOR_LETRA.get(c) ?? Number(c)) * 2 ** i, 0);
  return (suma % 11) % 10;
}

export function revisarCodigo(texto: string): RevisionCodigo {
  const codigo = limpiarCodigo(texto);
  if (!codigo) return { estado: 'vacio' };
  if (!/^[A-Z]{0,4}$|^[A-Z]{3}[UJZ]\d{0,7}$/.test(codigo)) return { estado: 'formato' };
  if (codigo.length < 11) return { estado: 'incompleto', faltan: 11 - codigo.length };
  const esperado = digitoDeControl(codigo.slice(0, 10));
  return Number(codigo[10]) === esperado
    ? { estado: 'correcto', codigo: `${codigo.slice(0, 4)} ${codigo.slice(4, 10)}-${codigo[10]}` }
    : { estado: 'digito', esperado };
}
