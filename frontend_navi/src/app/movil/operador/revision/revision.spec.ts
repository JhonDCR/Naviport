import { destinoParaOperador } from '../../cliente/alertas';
import { fraseDeZonas } from '../scan-camara/zonas-danio.component';
import { type CargaActiva, contenedoresEnRevision, porViaje, resumenDeTurno, siguienteDe } from './revision';

const AHORA = new Date('2026-12-31T17:00:00Z');
const viaje = (id: string, llegadaEstimada: string, estado = 'en_ruta') => ({ _id: id, codigo: id, estado, buqueId: { nombre: `Buque ${id}` }, fechas: { llegadaEstimada } });
const A = viaje('A', '2027-01-08T12:00:00Z');
const B = viaje('B', '2027-01-03T12:00:00Z');
const CARGAS: CargaActiva[] = [
  { codigoContenedor: '#CN-1', viajeId: A }, { codigoContenedor: '#CN-2', viajeId: A }, { codigoContenedor: 'DEMO-CARGA-3', viajeId: B },
  { codigoContenedor: '#CN-4', viajeId: viaje('C', '2026-12-01T12:00:00Z', 'finalizado') }, { codigoContenedor: '#CN-5', viajeId: null },
];

describe('contenedores por revisar', () => {
  const lista = contenedoresEnRevision(CARGAS, [{ codigo: '#CN-1', estadoSello: 'averia' }], AHORA);

  it('solo cuenta viajes abiertos y pone primero lo que llega antes', () => {
    expect(lista.map(({ codigo, resultado }) => [codigo, resultado])).toEqual([['CARGA-3', null], ['CN-1', 'averia'], ['CN-2', null]]);
    expect(porViaje(lista).map(({ buque, contenedores }) => [buque, contenedores.length])).toEqual([['Buque B', 1], ['Buque A', 2]]);
  });

  it('después de uno sigue otro del mismo viaje; si no quedan, el que llega antes', () => {
    expect(siguienteDe('#CN-1', lista)?.codigo).toBe('CN-2');
    expect(siguienteDe('#DEMO-CARGA-3', lista)?.codigo).toBe('CN-2');
    expect(siguienteDe('#CN-9', lista)?.codigo).toBe('CARGA-3');
    expect(siguienteDe('#CN-9', [])).toBeNull();
  });

  it('resume el turno y nombra las zonas dañadas', () => {
    expect(resumenDeTurno({ nombre: 'Javier', fecha: '31 dic', revisados: 3, incidentes: 1, problemas: [{ codigo: '#CN-1', resultado: 'Avería' }], faltan: 2 }))
      .toBe('Turno de Javier, 31 dic\nContenedores revisados: 3\nIncidentes reportados: 1\nCon problemas: CN-1 (avería)\nQuedan por revisar: 2');
    expect(resumenDeTurno({ nombre: 'Javier', fecha: '31 dic', revisados: 0, problemas: [] })).toContain('Sin problemas');
    expect(fraseDeZonas(['Base', 'Puertas', 'Techo'])).toBe('Daño en: puertas, techo y base.');
    expect(fraseDeZonas([])).toBe('');
  });

  it('las alertas del operador abren su chat o el contenedor', () => {
    expect(destinoParaOperador({ tema: 'consultas', contenedor: '#CN-1', referencia: 't1' })).toBe('/operador/consultas/t1');
    expect(destinoParaOperador({ tema: 'retrasos', contenedor: '#CN-1', referencia: null })).toBe('/operador/escaner?codigo=CN-1');
    expect(destinoParaOperador({ tema: 'otros', contenedor: null, referencia: null })).toBeNull();
  });
});
