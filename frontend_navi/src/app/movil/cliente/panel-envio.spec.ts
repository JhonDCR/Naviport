import { mapApiShipment } from './client-shipment.mapper';
import { etapasDe } from '../piezas/etapas.component';
import { codigoVisible } from '../demo.pipe';
import { gruposPorEstado, llegadaEnFila, rutaDeEnvio, titularEnvio } from './panel-envio';

describe('cálculos de los paneles de Cliente', () => {
  const ahora = new Date('2026-12-22T15:00:00Z');
  const envio = (viaje: object, extra: object = {}) => mapApiShipment({
    id: '1', codigoContenedor: '#CN-1', viaje: { origen: 'Shanghai (Terminal - CHN)', destino: 'Guayaquil (Puerto - ECU)', estado: 'en_ruta', ...viaje }, ...extra,
  }, ahora.getTime());
  const llega = (fecha: string, estado = 'en_ruta') => envio({ estado, llegadaEstimada: `${fecha}T12:00:00Z` });

  it('el titular dice cuánto falta, el retraso o que falta confirmar', () => {
    expect(titularEnvio(llega('2026-12-28'), ahora)).toEqual({ titular: 'Llega en 6 días', detalle: 'Fecha prevista: 28 dic' });
    expect(titularEnvio(llega('2026-12-23'), ahora).titular).toBe('Llega en 1 día');
    expect(titularEnvio(llega('2027-01-02'), ahora).detalle).toBe('Fecha prevista: 2 ene 2027');
    expect(titularEnvio(llega('2026-12-22'), ahora).titular).toBe('Llega hoy');
    expect(titularEnvio(llega('2026-12-21'), ahora).titular).toBe('1 día de retraso');
    expect(titularEnvio(llega('2026-12-02'), ahora)).toEqual({ titular: '20 días de retraso', detalle: 'Se esperaba el 2 dic' });
    expect(titularEnvio(envio({}), ahora).titular).toBe('Llegada por confirmar');
    expect(titularEnvio(llega('2026-12-02', 'finalizado'), ahora)).toEqual({ titular: 'Entregado', detalle: 'Llegó el 2 dic' });
  });

  it('la fila muestra los días que faltan o los que lleva tarde', () => {
    expect(llegadaEnFila(llega('2026-11-29', 'retrasado'), ahora)).toEqual({ cifra: '23 días', nota: 'de retraso', tarde: true });
    expect(llegadaEnFila(llega('2026-12-28'), ahora)).toEqual({ cifra: '6 días', nota: '28 dic', tarde: false });
    expect(llegadaEnFila(llega('2026-12-22'), ahora).cifra).toBe('Hoy');
    expect(llegadaEnFila(llega('2026-12-02', 'finalizado'), ahora)).toEqual({ cifra: '2 dic', nota: 'llegó', tarde: false });
    expect(llegadaEnFila(envio({}), ahora)).toEqual({ cifra: '', nota: 'Sin fecha aún', tarde: false });
  });

  it('la ruta usa el nombre completo de los puertos', () => {
    expect(rutaDeEnvio(llega('2026-12-28'))).toBe('Shanghái a Guayaquil');
    expect(rutaDeEnvio(envio({ origen: 'Manzanillo (X - Panamá)' }))).toBe('Manzanillo a Guayaquil');
    expect(rutaDeEnvio(envio({ origen: undefined, destino: undefined }))).toBe('Ruta por confirmar');
  });

  it('agrupa por estado y pone primero lo más atrasado', () => {
    const grupos = gruposPorEstado([
      envio({ estado: 'en_ruta' }), llega('2026-12-28'), llega('2026-12-02'), llega('2026-12-05', 'programado'), llega('2026-11-29', 'retrasado'),
    ]);
    expect(grupos.map(({ titulo, envios }) => `${titulo}: ${envios.map((item) => item.arrivalDate)}`)).toEqual([
      'Con retraso: 29 nov 2026', 'En ruta: 2 dic 2026,28 dic 2026,Sin fecha', 'Programados: 5 dic 2026',
    ]);
  });

  it('la etapa actual sale del estado', () => {
    const clases = (estado: string) => etapasDe(envio({ estado }).status).map(({ clase }) => clase);
    expect(clases('programado')).toEqual(['es-actual', '', '', '']);
    expect(clases('retrasado')).toEqual(['es-hecha', 'es-actual', '', '']);
    expect(clases('finalizado')).toEqual(['es-hecha', 'es-hecha', 'es-hecha', 'es-hecha']);
  });

  it('limpia el código del contenedor', () => {
    expect(codigoVisible('#CN-9823')).toBe('CN-9823');
    expect(codigoVisible('DEMO-CARGA-068')).toBe('CARGA-068');
  });
});
