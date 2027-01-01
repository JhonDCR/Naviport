/**
 * Rutas por mar y geometría sobre la esfera para el geovisor. La red de puntos de paso es la misma que usa la web
 * (`frontend_navi/src/app/shared/geo/red-maritima.ts`): si se cambia un punto, hay que cambiarlo en los dos sitios.
 * Sirve para dibujar y estimar, no para navegar. Coordenadas siempre [longitud, latitud].
 */
export type Coordenada = [number, number];

const RADIO_KM = 6371.0088;
const KM_POR_MILLA = 1.852;

/** Rutas de referencia [lng, lat]. Shanghái → Guayaquil por el Pacífico; Miami → Guayaquil por el Paso de los Vientos y Panamá. */
const rutasReferencia: Record<'shanghai-guayaquil' | 'miami-guayaquil', { nombre: string; puntos: Coordenada[] }> = {
  'shanghai-guayaquil': {
    nombre: 'Transpacífica (Yangshan → Golfo de Guayaquil)',
    puntos: [
      [121.97, 30.62], [123.5, 30], [130, 28.5], [140, 25], [180, 12], [210, 5], [240, 0], [265, -2], [278, -3], [279.6, -2.9], [280.12, -2.25],
    ],
  },
  'miami-guayaquil': {
    nombre: 'Caribe y Canal de Panamá',
    puntos: [
      [-80.1, 25.76], [-79.9, 25.3], [-78.9, 23.9], [-75.8, 22.6], [-74.2, 20.3], [-75.5, 15.5], [-79.6, 9.6], [-79.92, 9.35],
      [-79.55, 8.9], [-79.4, 7.5], [-80.4, 3.0], [-81.2, -1.0], [-80.4, -2.6], [-79.88, -2.25],
    ],
  },
};

/** Longitud en [-180, 180): lo que guarda la API y lo que se muestra al usuario. */
export function envolver(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/** Ajusta cada longitud para que no salte más de 180° respecto a la anterior: la ruta cruza el antimeridiano sin cortarse. */
function desenvolver(puntos: readonly Coordenada[]): Coordenada[] {
  const salida: Coordenada[] = [];
  for (const [lng, lat] of puntos) {
    const anterior = salida.at(-1);
    let ajustada = lng;
    if (anterior) {
      while (ajustada - anterior[0] > 180) ajustada -= 360;
      while (ajustada - anterior[0] < -180) ajustada += 360;
    }
    salida.push([ajustada, lat]);
  }
  return salida;
}

/** Minúsculas y sin tildes, para comparar nombres de puertos. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase();
}

function claveCiudad(nombre: string): 'shanghai' | 'miami' | 'guayaquil' | null {
  const texto = normalizar(nombre);
  if (texto.includes('shanghai') || texto.includes('yangshan')) return 'shanghai';
  if (texto.includes('miami')) return 'miami';
  if (texto.includes('guayaquil')) return 'guayaquil';
  return null;
}

/** Ruta de referencia para un par de puertos conocido (en cualquier sentido), reconocido solo por sus nombres. */
function rutaDeReferencia(origen: string, destino: string): { puntos: Coordenada[]; nombre: string } | null {
  const par = [claveCiudad(origen), claveCiudad(destino)];
  for (const [clave, ruta] of Object.entries(rutasReferencia)) {
    const [desde, hasta] = clave.split('-');
    if (par[0] === desde && par[1] === hasta) return { puntos: desenvolver(ruta.puntos), nombre: ruta.nombre };
    if (par[0] === hasta && par[1] === desde) return { puntos: desenvolver([...ruta.puntos].reverse()), nombre: ruta.nombre };
  }
  return null;
}

/**
 * Red de puntos de paso en las rutas habituales: el camino más corto entre los más cercanos a cada puerto.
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


export interface RutaMaritima {
  nombre: string;
  puntos: Coordenada[];
  /** Kilómetros acumulados en cada punto. */
  acumulado: number[];
  km: number;
}

interface PuertoEnRuta { nombre: string; lng: number; lat: number }

/** Ruta por mar entre dos puertos; `null` si son el mismo lugar. */
export function rutaMaritima(origen: PuertoEnRuta, destino: PuertoEnRuta): RutaMaritima | null {
  const desde: Coordenada = [origen.lng, origen.lat];
  const hasta: Coordenada = [destino.lng, destino.lat];
  if (grados(desde, hasta) < 0.05) return null;
  const referencia = rutaDeReferencia(origen.nombre, destino.nombre);
  const pasos = referencia ? [] : camino(masCercano(desde), masCercano(hasta));
  // Un punto de paso pegado al puerto solo haría un quiebre.
  const medio = pasos.map((nodo): Coordenada => [...nodos[nodo]] as Coordenada).filter((p) => grados(p, desde) > 0.4 && grados(p, hasta) > 0.4);
  const puntos = referencia?.puntos ?? desenvolver([desde, ...medio, hasta]);
  const porCanal = pasos.includes('balboa') && pasos.includes('colon');
  return { nombre: referencia?.nombre ?? (porCanal ? 'Por el Canal de Panamá' : 'Ruta habitual por mar'), ...medirRuta(puntos) };
}

export function medirRuta(puntos: Coordenada[]): Pick<RutaMaritima, 'puntos' | 'acumulado' | 'km'> {
  const acumulado = [0];
  for (let i = 1; i < puntos.length; i++) acumulado.push(acumulado[i - 1] + distanciaKm(puntos[i - 1], puntos[i]));
  return { puntos, acumulado, km: acumulado[acumulado.length - 1] };
}

/** Cuánto puede separarse un buque de la ruta de referencia, que es aproximada: en un cruce oceánico hay más margen que en uno corto. */
export const margenDeRuta = (ruta: RutaMaritima): number => Math.max(150, ruta.km * 0.06);

/** La misma ruta pasando por donde el buque reportó estar, y los kilómetros hasta ese punto. */
export function pasarPor(ruta: RutaMaritima, posicion: Coordenada): { ruta: RutaMaritima; km: number; separacionKm: number } {
  const { km, separacionKm } = proyectar(ruta, posicion);
  if (separacionKm < 5) return { ruta, km, separacionKm };
  // Los puntos pegados al reporte se quitan para que el trazo no haga un quiebre.
  const lejos = (i: number) => Math.abs(ruta.acumulado[i] - km) > separacionKm;
  const antes = ruta.puntos.filter((_, i) => i === 0 || (i < ruta.puntos.length - 1 && ruta.acumulado[i] < km && lejos(i)));
  const despues = ruta.puntos.filter((_, i) => i === ruta.puntos.length - 1 || (i > 0 && ruta.acumulado[i] >= km && lejos(i)));
  const nueva: RutaMaritima = { nombre: ruta.nombre, ...medirRuta(desenvolver([...antes, posicion, ...despues])) };
  return { ruta: nueva, km: nueva.acumulado[antes.length], separacionKm };
}

export function distanciaKm(a: Coordenada, b: Coordenada): number {
  return grados(a, b) * RAD * RADIO_KM;
}

export const nudosAKmh = (nudos: number): number => nudos * KM_POR_MILLA;

/** Rumbo inicial de `a` hacia `b`, 0–360 desde el norte. */
export function rumboHacia([lngA, latA]: Coordenada, [lngB, latB]: Coordenada): number {
  const dLng = (lngB - lngA) * RAD;
  const y = Math.sin(dLng) * Math.cos(latB * RAD);
  const x = Math.cos(latA * RAD) * Math.sin(latB * RAD) - Math.sin(latA * RAD) * Math.cos(latB * RAD) * Math.cos(dLng);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Posición y rumbo a `km` del inicio de la ruta. */
export function posicionEn(ruta: RutaMaritima, km: number): { coord: Coordenada; rumbo: number } {
  const avance = Math.min(Math.max(km, 0), ruta.km);
  let i = 1;
  while (i < ruta.puntos.length - 1 && ruta.acumulado[i] < avance) i++;
  const [a, b] = [ruta.puntos[i - 1], ruta.puntos[i]];
  const largo = ruta.acumulado[i] - ruta.acumulado[i - 1];
  const f = largo ? (avance - ruta.acumulado[i - 1]) / largo : 0;
  return { coord: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], rumbo: rumboHacia(a, b) };
}

/** Punto de la ruta más cercano a una posición: kilómetros desde el inicio y separación lateral. */
export function proyectar(ruta: RutaMaritima, posicion: Coordenada): { km: number; separacionKm: number } {
  let mejor = { km: 0, separacionKm: Infinity };
  for (let i = 1; i < ruta.puntos.length; i++) {
    const [a, b] = [ruta.puntos[i - 1], ruta.puntos[i]];
    // La ruta puede pasar de 180° para no cortarse: la posición se lleva a la misma vuelta del mundo.
    let lng = posicion[0];
    while (lng - (a[0] + b[0]) / 2 > 180) lng -= 360;
    while (lng - (a[0] + b[0]) / 2 < -180) lng += 360;
    const escala = Math.cos(((a[1] + b[1]) / 2) * RAD);
    const [dx, dy] = [(b[0] - a[0]) * escala, b[1] - a[1]];
    const largo = dx * dx + dy * dy;
    const f = largo ? Math.min(1, Math.max(0, ((lng - a[0]) * escala * dx + (posicion[1] - a[1]) * dy) / largo)) : 0;
    const cerca: Coordenada = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const separacionKm = distanciaKm(cerca, [lng, posicion[1]]);
    if (separacionKm < mejor.separacionKm) mejor = { km: ruta.acumulado[i - 1] + (ruta.acumulado[i] - ruta.acumulado[i - 1]) * f, separacionKm };
  }
  return mejor;
}

/** ¿La posición está dentro de la geocerca? Una zona poligonal sustituye al círculo del radio. */
export function dentroDeGeocerca(posicion: Coordenada, punto: { lng: number; lat: number; radioKm: number; zona?: number[][] }): boolean {
  const lng = envolver(posicion[0]);
  if (!punto.zona) return punto.radioKm > 0 && distanciaKm([lng, posicion[1]], [punto.lng, punto.lat]) <= punto.radioKm;
  let dentro = false;
  for (let i = 0, j = punto.zona.length - 1; i < punto.zona.length; j = i++) {
    const [xi, yi] = punto.zona[i];
    const [xj, yj] = punto.zona[j];
    if (yi > posicion[1] !== yj > posicion[1] && lng < ((xj - xi) * (posicion[1] - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
