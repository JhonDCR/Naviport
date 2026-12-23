import { mapApiShipment } from './client-shipment.mapper';
import { etapasDe } from '../piezas/etapas.component';
import { codigoVisible } from '../demo.pipe';
import { datosDeEnvio, flotaPorEstado, gruposPorEstado, llegadaEnFila, rutaDeEnvio, titularEnvio } from './panel-envio';

describe('cálculos de los paneles de Cliente', () => {
  const ahora = new Date('2026-12-22T15:00:00Z');
  const envio = (viaje: object, extra: object = {}) => mapApiShipment({
    id: '1', codigoContenedor: '#CN-1', viaje: { origen: 'Shanghai (Terminal - CHN)', destino: 'Guayaquil (Puerto - ECU)', estado: 'en_ruta', ...viaje }, ...extra,
  }, ahora.getTime());
  const llega = (fecha: string, estado = 'en_ruta') => envio({ estado, llegadaEstimada: `${fecha}T12:00:00Z` });

  it('el titular dice la fecha, el retraso o que falta confirmar', () => {
    expect(titularEnvio(llega('2026-12-28'), ahora)).toEqual({ titular: 'Llega el 28 dic', detalle: 'Faltan 6 días' });
    expect(titularEnvio(llega('2027-01-02'), ahora).titular).toBe('Llega el 2 ene 2027');
    expect(titularEnvio(llega('2026-12-22'), ahora)).toEqual({ titular: 'Llega el 22 dic', detalle: 'Es hoy' });
    expect(titularEnvio(llega('2026-12-21'), ahora).titular).toBe('1 día de retraso');
    expect(titularEnvio(llega('2026-12-02'), ahora)).toEqual({ titular: '20 días de retraso', detalle: 'Se esperaba el 2 dic' });
    expect(titularEnvio(envio({}), ahora)).toEqual({ titular: 'Llegada por confirmar', detalle: '' });
    expect(titularEnvio(llega('2026-12-02', 'finalizado'), ahora)).toEqual({ titular: 'Entregado', detalle: 'Llegó el 2 dic' });
  });

  it('la fila muestra días tarde o la fecha', () => {
    expect(llegadaEnFila(llega('2026-11-29', 'retrasado'), ahora)).toEqual({ cifra: '23', nota: 'días tarde', tarde: true });
    expect(llegadaEnFila(llega('2026-12-28'), ahora)).toEqual({ cifra: '28 dic', nota: 'llega', tarde: false });
    expect(llegadaEnFila(llega('2027-01-02'), ahora)).toEqual({ cifra: '2 ene', nota: '2027', tarde: false });
    expect(llegadaEnFila(envio({}), ahora)).toEqual({ cifra: '', nota: 'Llegada por confirmar', tarde: false });
  });

  it('usa códigos solo si los dos puertos lo tienen', () => {
    expect(rutaDeEnvio(llega('2026-12-28'))).toEqual({ codigos: ['SHA', 'GYE'], nombres: 'Shanghái – Guayaquil' });
    expect(rutaDeEnvio(envio({ origen: 'Manzanillo (X - México)', destino: 'Callao (X - Perú)' })).codigos).toEqual(['ZLO', 'CLL']);
    expect(rutaDeEnvio(envio({ origen: 'Manzanillo (X - Panamá)' }))).toEqual({ codigos: null, nombres: 'Manzanillo – Guayaquil' });
    expect(rutaDeEnvio(envio({ origen: undefined, destino: undefined })).nombres).toBe('Ruta por confirmar');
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

  it('oculta los datos que faltan', () => {
    expect(datosDeEnvio(envio({ buque: 'Maersk Horizon', progreso: 0.95 }, { tipo: 'Seco', pesoToneladas: 24.5 })).map(({ valor }) => valor))
      .toEqual(['Maersk Horizon', 'Seco, 24.5 t', '95 %']);
    expect(datosDeEnvio(envio({ buque: 'N/A' })).map(({ nombre }) => nombre)).toEqual(['Avance']);
  });

  it('cuenta los envíos en curso y limpia el código', () => {
    expect(flotaPorEstado([llega('2026-12-28'), llega('2026-12-28', 'programado'), llega('2026-12-28', 'retrasado')]).map(({ texto }) => texto))
      .toEqual(['1 en ruta', '1 programado', '1 con retraso']);
    expect(codigoVisible('#CN-9823')).toBe('CN-9823');
    expect(codigoVisible('DEMO-CARGA-068')).toBe('CARGA-068');
  });
});
