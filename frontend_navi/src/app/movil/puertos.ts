import { normalizar } from '../shared/geo/rutas-maritimas';

/** Código corto y nombre en español de los puertos que usa la app. Uno que no esté aquí se muestra con su nombre. */
const PUERTOS: Record<string, { codigo: string; nombre: string; pais?: string }> = {
  shanghai: { codigo: 'SHA', nombre: 'Shanghái' },
  guayaquil: { codigo: 'GYE', nombre: 'Guayaquil' },
  miami: { codigo: 'MIA', nombre: 'Miami' },
  balboa: { codigo: 'BLB', nombre: 'Balboa' },
  'puerto limon': { codigo: 'LIO', nombre: 'Puerto Limón' },
  cartagena: { codigo: 'CTG', nombre: 'Cartagena' },
  callao: { codigo: 'CLL', nombre: 'Callao' },
  // Hay otro Manzanillo en Panamá: solo es ZLO si el dato dice México.
  manzanillo: { codigo: 'ZLO', nombre: 'Manzanillo', pais: 'mex' },
};

/** Puerto escrito a mano en una cotización: «Manzanillo», «Manzanillo, México» o «Manzanillo (Terminal - México)». */
export function puertoEscrito(texto: string): { codigo: string | null; nombre: string } {
  const partes = /^([^(,]+?)\s*[(,]\s*(?:[^()]*-)?\s*([^()]+?)\)?$/.exec(texto.trim());
  const leido = puerto(partes?.[1] ?? texto, partes?.[2]);
  return leido.codigo ? leido : { codigo: null, nombre: partes ? texto.trim() : leido.nombre };
}

/** `pais` son las tres letras que trae el envío («MÉX», «CHN»). */
export function puerto(ciudad: string, pais = ''): { codigo: string | null; nombre: string } {
  const conocido = PUERTOS[normalizar(ciudad).trim()];
  if (!conocido) return { codigo: null, nombre: ciudad };
  return { codigo: conocido.pais && conocido.pais !== normalizar(pais).trim().slice(0, 3) ? null : conocido.codigo, nombre: conocido.nombre };
}
