/**
 * Fichas flotantes del mapa (popups de MapLibre) para un buque o un puerto. Se construyen con nodos del DOM y
 * `textContent`, nunca con HTML interpolado, y la del buque se actualiza en el sitio en cada paso de la simulación
 * (reconstruirla haría perder el clic que el usuario esté dando).
 */

export interface DatosFichaBuque {
  nombre: string;
  codigo: string;
  estado: string;
  colorEstado: string;
  origen: string;
  destino: string;
  avance: number;
  coordenadas: string;
  actualizada: string;
  fuente: string;
  /** Simulada, estimada o demo: se marca para no confundirla con un reporte real. */
  fuenteNoReal: boolean;
  rutaEstimada: boolean;
}

export interface DatosFichaPuerto {
  nombre: string;
  tipo: string;
  colorTipo: string;
  codigo: string | null;
  subtitulo: string;
  coordenadas: string;
  filas: readonly { etiqueta: string; valor: string }[];
  /** Buques cuyo origen o destino está en este puerto. */
  buques: readonly string[];
}

export interface AccionFicha {
  texto: string;
  principal?: boolean;
  alPulsar: () => void;
}

export interface FichaBuque {
  elemento: HTMLElement;
  actualizar(datos: DatosFichaBuque): void;
}

const iconoCerrar = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const iconoFlecha = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function nodo<K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string): HTMLElementTagNameMap[K] {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function cabecera(insignia: HTMLElement, alCerrar: () => void): { cabecera: HTMLElement; extras: HTMLElement } {
  const cabecera = nodo('header', 'geo-ficha-cabecera');
  const extras = nodo('span', 'geo-ficha-insignias');
  extras.append(insignia);
  const cerrar = nodo('button', 'geo-ficha-cerrar');
  cerrar.type = 'button';
  cerrar.setAttribute('aria-label', 'Cerrar ficha');
  cerrar.title = 'Cerrar (Esc)';
  cerrar.innerHTML = iconoCerrar;
  cerrar.addEventListener('click', alCerrar);
  cabecera.append(extras, cerrar);
  return { cabecera, extras };
}

function pie(acciones: readonly AccionFicha[]): HTMLElement {
  const pie = nodo('footer', 'geo-ficha-acciones');
  for (const accion of acciones) {
    const boton = nodo('button', accion.principal ? 'geo-ficha-boton principal' : 'geo-ficha-boton', accion.texto);
    boton.type = 'button';
    boton.addEventListener('click', accion.alPulsar);
    pie.append(boton);
  }
  return pie;
}

function dato(etiqueta: string): { fila: HTMLElement; valor: HTMLElement } {
  const fila = nodo('div');
  const valor = nodo('dd');
  fila.append(nodo('dt', undefined, etiqueta), valor);
  return { fila, valor };
}

export function crearFichaBuque(datos: DatosFichaBuque, alCerrar: () => void, acciones: readonly AccionFicha[]): FichaBuque {
  const elemento = nodo('article', 'geo-ficha');
  elemento.setAttribute('aria-label', `Ficha de ${datos.nombre}`);
  const estado = nodo('span', 'geo-ficha-estado');
  const { cabecera: encabezado, extras } = cabecera(estado, alCerrar);
  const fuente = nodo('span', 'geo-ficha-fuente');
  extras.append(fuente);

  const titulo = nodo('strong', 'geo-ficha-titulo');
  const codigo = nodo('small', 'geo-ficha-subtitulo');
  const ruta = nodo('p', 'geo-ficha-ruta');
  const origen = nodo('span');
  const flecha = nodo('span', 'geo-ficha-flecha');
  flecha.innerHTML = iconoFlecha;
  const destino = nodo('span');
  ruta.append(origen, flecha, destino);

  const avance = nodo('div', 'geo-ficha-avance');
  const avanceTexto = nodo('b');
  const barra = nodo('span', 'geo-ficha-barra');
  const relleno = nodo('i');
  barra.setAttribute('role', 'progressbar');
  barra.setAttribute('aria-label', 'Avance del viaje');
  barra.setAttribute('aria-valuemin', '0');
  barra.setAttribute('aria-valuemax', '100');
  barra.append(relleno);
  const avanceFila = nodo('span', 'geo-ficha-fila');
  avanceFila.append(nodo('span', undefined, 'Avance'), avanceTexto);
  avance.append(avanceFila, barra);

  const datosLista = nodo('dl', 'geo-ficha-datos');
  const posicion = dato('Posición');
  const actualizada = dato('Actualizada');
  datosLista.append(posicion.fila, actualizada.fila);
  const nota = nodo('p', 'geo-ficha-nota');

  elemento.append(encabezado, titulo, codigo, ruta, avance, datosLista, nota, pie(acciones));

  const actualizar = (d: DatosFichaBuque) => {
    estado.textContent = d.estado;
    estado.style.setProperty('--estado', d.colorEstado);
    fuente.textContent = d.fuente;
    fuente.classList.toggle('no-real', d.fuenteNoReal);
    titulo.textContent = d.nombre;
    codigo.textContent = d.codigo;
    origen.textContent = d.origen;
    destino.textContent = d.destino;
    avanceTexto.textContent = `${d.avance} %`;
    relleno.style.transform = `translateX(${d.avance - 100}%)`;
    relleno.style.background = d.colorEstado;
    barra.setAttribute('aria-valuenow', String(d.avance));
    posicion.valor.textContent = d.coordenadas;
    actualizada.valor.textContent = d.actualizada;
    nota.textContent = d.rutaEstimada ? 'Ruta estimada: no hay ruta de referencia para estos puertos.' : '';
    nota.hidden = !d.rutaEstimada;
  };
  actualizar(datos);
  return { elemento, actualizar };
}

export function crearFichaPuerto(datos: DatosFichaPuerto, alCerrar: () => void, acciones: readonly AccionFicha[]): HTMLElement {
  const elemento = nodo('article', 'geo-ficha');
  elemento.setAttribute('aria-label', `Ficha de ${datos.nombre}`);
  const tipo = nodo('span', 'geo-ficha-estado', datos.tipo);
  tipo.style.setProperty('--estado', datos.colorTipo);
  const { cabecera: encabezado, extras } = cabecera(tipo, alCerrar);
  if (datos.codigo) extras.append(nodo('span', 'geo-ficha-codigo', datos.codigo));

  const lista = nodo('dl', 'geo-ficha-datos');
  for (const { etiqueta, valor } of [{ etiqueta: 'Coordenadas', valor: datos.coordenadas }, ...datos.filas]) {
    const fila = dato(etiqueta);
    fila.valor.textContent = valor;
    lista.append(fila.fila);
  }
  const buques = nodo('div', 'geo-ficha-buques');
  buques.append(nodo('span', 'geo-ficha-etiqueta', datos.buques.length ? 'Buques con este puerto en su ruta' : 'Ningún buque de la flota tiene este puerto en su ruta.'));
  if (datos.buques.length) {
    const ul = nodo('ul');
    for (const nombre of datos.buques.slice(0, 4)) ul.append(nodo('li', undefined, nombre));
    if (datos.buques.length > 4) ul.append(nodo('li', 'mas', `y ${datos.buques.length - 4} más`));
    buques.append(ul);
  }
  elemento.append(encabezado, nodo('strong', 'geo-ficha-titulo', datos.nombre), nodo('small', 'geo-ficha-subtitulo', datos.subtitulo), lista, buques, pie(acciones));
  return elemento;
}
