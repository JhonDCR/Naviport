import { type Coordenada, desenvolver, normalizar, rutaDeReferencia } from './rutas-maritimas';

/**
 * Ruta aproximada por mar entre dos puertos cualesquiera: una red de puntos de paso en las rutas habituales y el
 * camino más corto entre los más cercanos a cada puerto. Sirve para dibujar el viaje, no para navegar.
 */
const nodos = {
  // Pacífico americano
  balboa: [-79.55, 8.75], golfoPanama: [-79.6, 7.2], colombiaPac: [-80.4, 3], ecuador: [-81.3, -1], guayaquil: [-80.5, -2.75],
  talara: [-82, -5], chimbote: [-79.7, -9.5], callao: [-77.5, -12.1], arica: [-71.8, -19.5], valparaiso: [-72.4, -33],
  azuero: [-81.6, 6.7], osa: [-84.4, 8.2], nicaragua: [-88, 11.6], tehuantepec: [-94, 14.6], guerrero: [-100.5, 16.3], manzanillo: [-104.5, 18.85],
  corrientes: [-106.4, 20.4], cabo: [-110.4, 22.4], baja: [-115.4, 27.5], losAngeles: [-118.5, 33.4], sanFrancisco: [-123.3, 37.5], seattle: [-125.4, 47.5],
  // Pacífico abierto y Asia
  pacificoEste: [-95, -2], pacificoCentro: [-120, 0], pacificoOeste: [-150, 5], linea: [180, 12], norte: [-170, 36], norteEste: [-135, 32],
  marianas: [140, 25], ryukyu: [130, 28.5], shanghai: [122.6, 30.6], busan: [129.3, 34.6], tokio: [140.2, 34.4], japonSur: [135.5, 32.4], kyushu: [130.2, 30.6], taiwan: [119.4, 23.8],
  hongKong: [114.3, 21.9], surChina: [111, 13], singapur: [104.4, 1.3], malaca: [99.5, 4.5], ceilan: [80.5, 5.5], aden: [51.5, 12.8],
  babElMandeb: [43.3, 12.6], marRojo: [38, 20.5], suezSur: [33, 28.6], suezNorte: [32.4, 31.6], creta: [24, 34], malta: [15, 36], argel: [5, 38],
  // Caribe y golfo de México
  colon: [-79.95, 9.6], limon: [-82.7, 10.3], cartagena: [-76, 10.9], guajira: [-72.3, 13], curazao: [-68.5, 13.2], trinidad: [-60.3, 12.2],
  caribe: [-75.6, 15.5], vientos: [-74.2, 20.1], bahamas: [-75.8, 22.6], miami: [-79.8, 25.6], florida: [-81.8, 24.1],
  caiman: [-82.5, 17.5], yucatan: [-85.6, 21.8], golfo: [-88.5, 26], houston: [-94.4, 28.9], veracruz: [-95.5, 19.8], mona: [-67.8, 18.6],
  // Atlántico
  carolina: [-75, 34.2], nuevaYork: [-73.6, 40.2], atlanticoNorte: [-45, 43], finisterre: [-10, 44], canal: [-5.5, 49.2], dover: [1.4, 51], roterdam: [3.6, 52.1],
  azores: [-35, 32], gibraltar: [-6.2, 35.9], amapa: [-47, 6], natal: [-34, -5], bahia: [-37.5, -17], santos: [-45.5, -24.6], plata: [-53.5, -35.5],
} as const satisfies Record<string, Coordenada>;
type Nodo = keyof typeof nodos;

const tramos: readonly (readonly Nodo[])[] = [
  ['balboa', 'golfoPanama', 'colombiaPac', 'ecuador', 'guayaquil', 'talara', 'chimbote', 'callao', 'arica', 'valparaiso'],
  ['ecuador', 'talara'], ['golfoPanama', 'ecuador'],
  ['golfoPanama', 'azuero', 'osa', 'nicaragua', 'tehuantepec', 'guerrero', 'manzanillo', 'corrientes', 'cabo', 'baja', 'losAngeles', 'sanFrancisco', 'seattle'],
  ['guerrero', 'azuero'], ['tehuantepec', 'azuero'], ['ecuador', 'tehuantepec'], ['ecuador', 'guerrero'], ['talara', 'guerrero'], ['talara', 'manzanillo'],
  ['guayaquil', 'pacificoEste', 'pacificoCentro', 'pacificoOeste', 'linea', 'marianas', 'ryukyu', 'shanghai'],
  ['talara', 'pacificoEste'], ['azuero', 'pacificoCentro'], ['manzanillo', 'norteEste'], ['losAngeles', 'norteEste', 'norte', 'tokio', 'japonSur', 'kyushu', 'shanghai'], ['kyushu', 'busan', 'shanghai'], ['sanFrancisco', 'norte'], ['seattle', 'norte'],
  ['ryukyu', 'tokio'], ['shanghai', 'taiwan', 'hongKong', 'surChina', 'singapur', 'malaca', 'ceilan', 'aden', 'babElMandeb', 'marRojo', 'suezSur', 'suezNorte', 'creta', 'malta', 'argel', 'gibraltar'],
  ['balboa', 'colon'],
  ['colon', 'limon'], ['colon', 'cartagena', 'guajira', 'curazao', 'trinidad', 'amapa', 'natal', 'bahia', 'santos', 'plata'], ['limon', 'cartagena'], ['limon', 'caiman'], ['limon', 'caribe'],
  ['colon', 'caribe', 'vientos', 'bahamas', 'miami', 'florida', 'golfo', 'houston'], ['cartagena', 'caribe'], ['guajira', 'vientos'], ['guajira', 'mona', 'azores', 'gibraltar'], ['colon', 'mona'],
  ['colon', 'caiman', 'yucatan', 'golfo', 'veracruz'], ['yucatan', 'florida'], ['yucatan', 'veracruz'],
  ['miami', 'carolina', 'nuevaYork', 'atlanticoNorte', 'canal', 'dover', 'roterdam'], ['carolina', 'atlanticoNorte', 'finisterre', 'gibraltar'], ['finisterre', 'canal'], ['natal', 'gibraltar'],
];

const RAD = Math.PI / 180;
function grados([lngA, latA]: Coordenada, [lngB, latB]: Coordenada): number {
  const a = Math.sin((latB - latA) * RAD / 2) ** 2 + Math.cos(latA * RAD) * Math.cos(latB * RAD) * Math.sin((lngB - lngA) * RAD / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(a))) / RAD;
}

const vecinos = new Map<Nodo, Map<Nodo, number>>();
for (const tramo of tramos) {
  tramo.slice(1).forEach((hasta, i) => {
    const desde = tramo[i];
    const largo = grados(nodos[desde], nodos[hasta]);
    for (const [a, b] of [[desde, hasta], [hasta, desde]] as const) vecinos.set(a, (vecinos.get(a) ?? new Map<Nodo, number>()).set(b, largo));
  });
}

const nombres = Object.keys(nodos) as Nodo[];
const masCercano = (punto: Coordenada): Nodo => nombres.reduce((mejor, nodo) => grados(punto, nodos[nodo]) < grados(punto, nodos[mejor]) ? nodo : mejor);

function camino(desde: Nodo, hasta: Nodo): Nodo[] {
  const costo = new Map<Nodo, number>([[desde, 0]]);
  const previo = new Map<Nodo, Nodo>();
  const abiertos = new Set<Nodo>([desde]);
  while (abiertos.size) {
    const actual = [...abiertos].reduce((a, b) => costo.get(a)! <= costo.get(b)! ? a : b);
    if (actual === hasta) break;
    abiertos.delete(actual);
    for (const [vecino, largo] of vecinos.get(actual) ?? []) {
      const total = costo.get(actual)! + largo;
      if (total < (costo.get(vecino) ?? Infinity)) { costo.set(vecino, total); previo.set(vecino, actual); abiertos.add(vecino); }
    }
  }
  const salida = [hasta];
  while (salida[0] !== desde) {
    const anterior = previo.get(salida[0]);
    if (!anterior) return [];
    salida.unshift(anterior);
  }
  return salida;
}

/** Puertos habituales, por si el servidor no da su ubicación. */
const conocidos: readonly [string, Coordenada][] = [
  ['shanghai', [122.07, 30.63]], ['miami', [-80.17, 25.77]], ['guayaquil', [-79.9, -2.28]], ['manzanillo', [-104.32, 19.05]],
  ['callao', [-77.15, -12.04]], ['cartagena', [-75.52, 10.39]], ['balboa', [-79.56, 8.96]], ['puerto limon', [-83.03, 9.99]],
];

export interface PuertoEnMapa { ciudad: string; punto?: Coordenada | null }

function ubicar({ ciudad, punto }: PuertoEnMapa): Coordenada | null {
  if (punto?.length === 2 && punto.every(Number.isFinite)) return punto;
  const nombre = normalizar(ciudad);
  return conocidos.find(([clave]) => nombre.includes(clave))?.[1] ?? null;
}

/** Puntos de la ruta por mar; `null` si no se sabe dónde está uno de los puertos. */
export function rutaPorMar(origen: PuertoEnMapa, destino: PuertoEnMapa): Coordenada[] | null {
  const referencia = rutaDeReferencia(origen.ciudad, destino.ciudad);
  if (referencia) return referencia.puntos;
  const [desde, hasta] = [ubicar(origen), ubicar(destino)];
  if (!desde || !hasta || grados(desde, hasta) < 0.05) return null;
  const pasos = camino(masCercano(desde), masCercano(hasta)).map((nodo): Coordenada => nodos[nodo]);
  // Un punto de paso pegado al puerto solo haría un quiebre.
  const medio = pasos.filter((p) => grados(p, desde) > 0.4 && grados(p, hasta) > 0.4);
  return desenvolver([desde, ...medio, hasta]);
}
