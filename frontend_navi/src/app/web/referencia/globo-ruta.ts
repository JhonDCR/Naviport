import type { Coordenada } from '../../shared/geo/rutas-maritimas';
import { contornos, leerContorno } from './mapa-tierra';

type Vector = readonly [number, number, number];
const RAD = Math.PI / 180;

/** Punto de la esfera de radio 1. */
const aVector = ([lng, lat]: readonly [number, number]): Vector => {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lng * RAD), c * Math.sin(lng * RAD), Math.sin(lat * RAD)];
};
const unitario = ([x, y, z]: Vector): Vector => {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
};
const aCoordenada = ([x, y, z]: Vector): Coordenada => [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];

/** Curva suave (Catmull-Rom sobre la esfera) que pasa por todos los puntos de la ruta: un buque no gira en ángulo. */
export function curvaDeRuta(ruta: readonly Coordenada[], pasos = 24): Vector[] {
  const v = ruta.map(aVector);
  const curva: Vector[] = [];
  for (let i = 0; i < v.length - 1; i++) {
    const [a, b, c, d] = [v[Math.max(0, i - 1)], v[i], v[i + 1], v[Math.min(v.length - 1, i + 2)]];
    for (let k = 0; k < pasos; k++) {
      const t = k / pasos;
      const mezcla = (n: 0 | 1 | 2) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t
        + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      curva.push(unitario([mezcla(0), mezcla(1), mezcla(2)]));
    }
  }
  curva.push(v[v.length - 1]);
  return curva;
}

export type PaisDelMapa = Exclude<keyof typeof contornos, 'tierra'>;
/** Color de lo recorrido según el estado del viaje; sin él, el ámbar de la guía. */
export type TonoRuta = 'azul' | 'rojo' | 'verde' | 'gris';

export interface DatosEscena {
  /** Países que se resaltan: los dos del viaje. */
  paises: readonly PaisDelMapa[];
  ciudad: string;
  destino: string;
  tono?: TonoRuta;
  /** 1 muestra el globo entero; más de 1 lo acerca dentro del mismo disco. */
  zoom: number;
  paso?: { readonly nombre: string; readonly punto: Coordenada };
}
export interface Escena extends DatosEscena {
  curva: readonly Vector[];
  /** Parte recorrida al llegar a cada punto de la curva, de 0 a 1. */
  avance: readonly number[];
}

export function crearEscena(ruta: readonly Coordenada[], datos: DatosEscena): Escena {
  const curva = curvaDeRuta(ruta);
  const acumulado = [0];
  for (let i = 1; i < curva.length; i++) {
    const [a, b] = [curva[i - 1], curva[i]];
    acumulado.push(acumulado[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  }
  const total = acumulado[acumulado.length - 1];
  return { ...datos, curva, avance: acumulado.map((largo) => largo / total) };
}

/** Índice de la curva en el que ya se recorrió la parte `p`. */
export function indiceEn(escena: Escena, p: number): number {
  const i = escena.avance.findIndex((parte) => parte >= p);
  return i < 0 ? escena.curva.length - 1 : i;
}

export interface Camara { lng: number; lat: number; zoom: number }

/** La cámara acompaña al buque sin perder de vista los puertos: se mueve por la parte central del recorrido. */
export function camaraPara(escena: Escena, p: number): Camara {
  const [lng, lat] = aCoordenada(escena.curva[indiceEn(escena, 0.2 + 0.6 * p)]);
  return { lng, lat: escena.zoom > 1.5 ? lat : lat * 0.6, zoom: escena.zoom };
}

const colores = {
  claro: { mar: '#f0f3f5', borde: '#d2dae0', tierra: '#cbd3da', pais: '#1c2a3e', ruta: '#e58a00', pendiente: '#1c2a3e', tinta: '#111418', fondo: '#ffffff', casco: '#111418' },
  oscuro: { mar: '#23272c', borde: '#0d0f11', tierra: '#3d444c', pais: '#e3e8ec', ruta: '#ffb703', pendiente: '#aeb7bf', tinta: '#f3f7fb', fondo: '#121314', casco: '#f3f7fb' },
};

const tonos: Record<TonoRuta, { claro: string; oscuro: string }> = {
  azul: { claro: '#0a5cff', oscuro: '#4d94ff' },
  rojo: { claro: '#d92626', oscuro: '#ff4d4d' },
  verde: { claro: '#12894a', oscuro: '#35d07f' },
  gris: { claro: '#64717d', oscuro: '#aeb7bf' },
};

const leer = (texto: string): Vector[][] => leerContorno(texto).map((poligono) => poligono.map(aVector));
const tierra = leer(contornos.tierra);
const paises = Object.fromEntries(Object.entries(contornos).map(([pais, texto]) => [pais, leer(texto)])) as Record<PaisDelMapa, Vector[][]>;

/** Dibuja el globo visto desde la cámara: tierra, los dos países del viaje, lo recorrido, lo pendiente y el buque. */
export function dibujarGlobo(ctx: CanvasRenderingContext2D, lado: number, escena: Escena, camara: Camara, p: number, oscuro: boolean): void {
  // Mientras su panel se abre el lienzo aún no tiene tamaño: un radio negativo rompería el dibujo.
  if (lado < 8) return;
  const base = oscuro ? colores.oscuro : colores.claro;
  const color = escena.tono ? { ...base, ruta: tonos[escena.tono][oscuro ? 'oscuro' : 'claro'] } : base;
  const letra = getComputedStyle(ctx.canvas).fontFamily;
  const centro = lado / 2;
  const disco = centro - 2;
  const radio = disco * camara.zoom;
  const [sl, cl, sf, cf] = [Math.sin(camara.lng * RAD), Math.cos(camara.lng * RAD), Math.sin(camara.lat * RAD), Math.cos(camara.lat * RAD)];
  /** x a la derecha, y hacia abajo y profundidad: positiva en la cara visible. */
  const proyectar = ([x, y, z]: Vector): [number, number, number] =>
    [-x * sl + y * cl, x * sf * cl + y * sf * sl - z * cf, x * cf * cl + y * cf * sl + z * sf];
  const enPantalla = (v: Vector): [number, number, number] => {
    const [x, y, z] = proyectar(v);
    return [centro + x * radio, centro + y * radio, z];
  };

  ctx.clearRect(0, 0, lado, lado);
  ctx.save();
  ctx.beginPath();
  ctx.arc(centro, centro, disco, 0, Math.PI * 2);
  ctx.clip();
  const mar = ctx.createRadialGradient(centro * 0.85, centro * 0.75, disco * 0.2, centro, centro, disco);
  mar.addColorStop(0, color.mar);
  mar.addColorStop(0.72, color.mar);
  mar.addColorStop(1, color.borde);
  ctx.fillStyle = mar;
  ctx.fillRect(0, 0, lado, lado);

  // Cada polígono se recorta en el horizonte: donde se oculta y donde reaparece se unen siguiendo el borde del globo.
  const rellenar = (poligonos: readonly (readonly Vector[])[], relleno: string) => {
    ctx.beginPath();
    for (const poligono of poligonos) {
      const vistos = poligono.map(proyectar);
      const inicio = vistos.findIndex(([, , z]) => z > 0);
      if (inicio < 0) continue;
      let previo = vistos[inicio];
      let salida: number | null = null;
      ctx.moveTo(centro + previo[0] * radio, centro + previo[1] * radio);
      for (let i = 1; i <= vistos.length; i++) {
        const punto = vistos[(inicio + i) % vistos.length];
        if (previo[2] > 0 !== punto[2] > 0) {
          const t = previo[2] / (previo[2] - punto[2]);
          const angulo = Math.atan2(previo[1] + (punto[1] - previo[1]) * t, previo[0] + (punto[0] - previo[0]) * t);
          if (salida === null) {
            salida = angulo;
            ctx.lineTo(centro + Math.cos(angulo) * radio, centro + Math.sin(angulo) * radio);
          } else {
            const vuelta = ((((angulo - salida + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
            ctx.arc(centro, centro, radio, salida, salida + vuelta, vuelta < 0);
            salida = null;
          }
        }
        if (punto[2] > 0) ctx.lineTo(centro + punto[0] * radio, centro + punto[1] * radio);
        previo = punto;
      }
      ctx.closePath();
    }
    ctx.fillStyle = relleno;
    ctx.fill();
  };
  rellenar(tierra, color.tierra);
  for (const pais of escena.paises) rellenar(paises[pais], color.pais);

  const actual = indiceEn(escena, p);
  const trazar = (desde: number, hasta: number) => {
    ctx.beginPath();
    let abierto = false;
    for (let i = desde; i <= hasta; i++) {
      const [x, y, z] = enPantalla(escena.curva[i]);
      if (z > 0) {
        if (abierto) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      abierto = z > 0;
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color.pendiente;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([0.5, 7]);
  trazar(actual, escena.curva.length - 1);
  ctx.setLineDash([]);
  ctx.strokeStyle = color.ruta;
  ctx.lineWidth = 4;
  trazar(0, actual);
  ctx.restore();

  ctx.textBaseline = 'middle';
  /** Nombre en una cápsula, siempre dentro del lienzo. */
  const rotular = (nombre: string, x: number, y: number, tamano: number) => {
    ctx.font = `600 ${tamano}px ${letra}`;
    const ancho = ctx.measureText(nombre).width + 22;
    const alto = tamano * 2;
    const cx = Math.max(ancho / 2 + 2, Math.min(lado - ancho / 2 - 2, x));
    const cy = Math.max(alto / 2 + 2, Math.min(lado - alto / 2 - 4, y));
    ctx.beginPath();
    ctx.roundRect(cx - ancho / 2, cy - alto / 2, ancho, alto, alto / 2);
    ctx.fillStyle = color.fondo;
    ctx.shadowColor = 'rgb(0 0 0 / 22%)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = color.tinta;
    ctx.textAlign = 'center';
    ctx.fillText(nombre, cx, cy + 1);
  };
  const marcar = (v: Vector, nombre: string, separacion: number) => {
    const [x, y, z] = enPantalla(v);
    if (z <= 0) return;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = color.fondo;
    ctx.stroke();
    ctx.fillStyle = color.ruta;
    ctx.fill();
    rotular(nombre, x, y + separacion, 14);
  };
  if (escena.paso) {
    const [x, y, z] = enPantalla(aVector(escena.paso.punto));
    if (z > 0) rotular(escena.paso.nombre, x - 84, y, 12);
  }
  marcar(escena.curva[0], escena.ciudad, -32);
  marcar(escena.curva[escena.curva.length - 1], escena.destino, 32);

  // Buque visto desde arriba, orientado por el tramo que navega.
  const tramo = Math.min(actual, escena.curva.length - 2);
  const [x, y, z] = enPantalla(escena.curva[actual]);
  if (z <= 0) return;
  const [x1, y1] = enPantalla(escena.curva[tramo]);
  const [x2, y2] = enPantalla(escena.curva[tramo + 1]);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
  ctx.beginPath();
  ctx.moveTo(-20, -7);
  ctx.lineTo(10, -7);
  ctx.quadraticCurveTo(18, -5, 23, 0);
  ctx.quadraticCurveTo(18, 5, 10, 7);
  ctx.lineTo(-20, 7);
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color.fondo;
  ctx.stroke();
  ctx.fillStyle = color.casco;
  ctx.fill();
  ['#ffb703', '#d8402b', '#ffb703'].forEach((caja, i) => {
    ctx.fillStyle = caja;
    ctx.fillRect(-9 + i * 7, -4.5, 5.6, 9);
  });
  ctx.fillStyle = color.fondo;
  ctx.fillRect(-17, -4.5, 5, 9);
  ctx.restore();
}
