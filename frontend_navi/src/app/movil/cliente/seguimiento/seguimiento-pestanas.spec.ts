import { mapApiShipment } from '../client-shipment.mapper';
import { inTab } from './seguimiento.page';

describe('pestañas de Envíos', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const envios = [
    mapApiShipment({ id: '1', codigoContenedor: '#A', viaje: { estado: 'en_ruta' } }, now),
    mapApiShipment({ id: '2', codigoContenedor: '#B', viaje: { estado: 'retrasado' } }, now),
    mapApiShipment({ id: '3', codigoContenedor: '#C', viaje: { estado: 'finalizado' } }, now),
  ];
  const codigos = (pestana: keyof typeof inTab) => envios.filter(inTab[pestana]).map((item) => item.code);

  it('«En curso» incluye los retrasados y excluye los entregados, como en la web', () => {
    expect(codigos('en_curso')).toEqual(['#A', '#B']);
  });

  it('«Con retraso» y «Entregados» filtran solo su estado', () => {
    expect(codigos('retrasados')).toEqual(['#B']);
    expect(codigos('completados')).toEqual(['#C']);
  });

  it('el estado se llama igual que en la web', () => {
    expect(envios[1].status).toBe('RETRASADO');
    expect(envios[1].stageLabel).toBe('Con retraso');
  });
});
