import { avanzar, crearBuque, enMovimiento, fuenteDe, resumenBuque, tramosDe, ubicar } from './geo-buque';
import { puntoDePrueba, viajeDePrueba } from './geo-pruebas';

describe('geo-buque', () => {
  it('parte del avance reportado y guarda las geocercas en las que ya está', () => {
    const buque = crearBuque(viajeDePrueba({ avanceInicial: 0.5 }), [puntoDePrueba({ id: 'cerca', lat: 5, radioKm: 200 }), puntoDePrueba({ id: 'lejos', lat: 40 })]);
    expect(buque.recorridoKm).toBeCloseTo(buque.totalKm / 2, 6);
    expect(buque.estado).toBe('transito');
    expect([...buque.geocercas]).toEqual(['cerca']);
  });

  it('avanza sin pasarse del destino y entonces queda en puerto', () => {
    const buque = crearBuque(viajeDePrueba(), []);
    avanzar(buque, 1);
    expect(buque.recorridoKm).toBeCloseTo(20 * 1.852, 3);
    avanzar(buque, 1e6);
    expect(buque.recorridoKm).toBe(buque.totalKm);
    expect(enMovimiento(buque)).toBe(false);
    expect(resumenBuque(buque)).toMatchObject({ estado: 'puerto', avance: 100, velocidad: 0 });
  });

  it('marca como simulada la posición que ya no es la reportada', () => {
    const buque = crearBuque(viajeDePrueba({ posicion: { fuente: 'telemetria', actualizada: null } }), []);
    expect(fuenteDe(buque)).toBe('telemetria');
    avanzar(buque, 1);
    expect(fuenteDe(buque)).toBe('simulador');
  });

  it('distingue demora y desvío, y lleva la estela hasta el buque desviado', () => {
    const buque = crearBuque(viajeDePrueba({ estadoViaje: 'retrasado', avanceInicial: 0.5 }), []);
    expect(buque.estado).toBe('demorado');
    buque.desvioLateral = 85;
    ubicar(buque);
    expect(buque.estado).toBe('desviado');
    expect(tramosDe(buque).recorrido.at(-1)).toEqual(buque.coord);
  });
});
