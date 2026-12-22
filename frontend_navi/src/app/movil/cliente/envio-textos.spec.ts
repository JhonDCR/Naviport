import { agendaDeLlegadas, repartoPorEstado, routeText, titularLlegada } from './envio-textos';
import { mapApiShipment } from './client-shipment.mapper';

describe('textos de un envío', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const envio = (viaje: object, id = '1') => mapApiShipment({ id, codigoContenedor: `#${id}`, viaje: { origen: 'Shanghai', destino: 'Guayaquil', ...viaje } }, now);
  const enRuta = (fecha: string, dias: number, id?: string) => envio({ estado: 'en_ruta', llegadaEstimada: `${fecha}T12:00:00Z`, diasRestantes: dias }, id);

  it('el titular dice cuánto falta y la frase, cuándo y dónde', () => {
    expect(titularLlegada(enRuta('2026-12-26', 5))).toEqual({ cifra: '5 días', frase: 'Llega a Guayaquil el 26 dic 2026' });
    expect(titularLlegada(enRuta('2026-12-22', 1)).cifra).toBe('1 día');
    expect(titularLlegada(enRuta('2026-12-21', 0)).cifra).toBe('Hoy');
    expect(titularLlegada(envio({ estado: 'finalizado', llegadaEstimada: '2026-12-01T12:00:00Z' })))
      .toEqual({ cifra: 'Entregado', frase: 'Llegó a Guayaquil el 1 dic 2026' });
  });

  it('con la fecha vencida o sin fecha no inventa una llegada', () => {
    expect(titularLlegada(envio({ estado: 'retrasado', llegadaEstimada: '2026-12-18T12:00:00Z', diasRestantes: 0 })))
      .toEqual({ cifra: 'Sin nueva fecha', frase: 'Se esperaba en Guayaquil el 18 dic 2026' });
    expect(titularLlegada(envio({ estado: 'en_ruta' }))).toEqual({ cifra: 'Sin nueva fecha', frase: 'La naviera aún no confirma la llegada' });
  });

  it('la agenda pone primero lo que espera fecha y ordena el resto por mes', () => {
    const grupos = agendaDeLlegadas([
      enRuta('2027-01-10', 20, 'A'), enRuta('2026-12-30', 9, 'B'), envio({ estado: 'retrasado' }, 'C'), enRuta('2026-12-24', 3, 'D'),
    ]);
    expect(grupos.map((grupo) => [grupo.titulo, grupo.envios.map((item) => item.id)])).toEqual([
      ['Esperan nueva fecha', ['C']], ['Diciembre 2026', ['D', 'B']], ['Enero 2027', ['A']],
    ]);
  });

  it('los entregados van del más reciente al más antiguo', () => {
    const entregado = (fecha: string, id: string) => envio({ estado: 'finalizado', llegadaEstimada: `${fecha}T12:00:00Z` }, id);
    expect(agendaDeLlegadas([entregado('2026-10-02', 'A'), entregado('2026-12-02', 'B')]).map((grupo) => grupo.titulo))
      .toEqual(['Diciembre 2026', 'Octubre 2026']);
  });

  it('reparte los envíos por estado, sin los que no tienen ninguno', () => {
    const reparto = repartoPorEstado([enRuta('2026-12-26', 5, 'A'), enRuta('2026-12-28', 7, 'B'), envio({ estado: 'retrasado' }, 'C')]);
    expect(reparto.map(({ nombre, total }) => [nombre, total])).toEqual([['En ruta', 2], ['Con retraso', 1]]);
  });

  it('sin puertos lo dice una sola vez', () => {
    expect(routeText(envio({ estado: 'en_ruta', origen: undefined, destino: undefined }))).toBe('Ruta por confirmar');
    expect(routeText(enRuta('2026-12-26', 5))).toBe('Shanghai – Guayaquil');
  });
});
