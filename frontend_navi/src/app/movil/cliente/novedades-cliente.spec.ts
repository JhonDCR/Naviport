import { enlaceCalendario } from '../compartir';
import { MobileShipment } from '../mobile.models';
import { viajeEstimado } from '../viaje-estimado';
import { destinoDeAlerta, leerAlertas } from './alertas';
import { guardarHechos, leerHechos, preparativos } from './detalle-pedido/preparativos';
import { envioFijado, fijarEnvio } from './envio-fijado';
import { hayLlegadas } from './piezas/calendario-llegadas.component';

const HOY = new Date('2026-12-31T17:00:00Z');

describe('novedades del cliente móvil', () => {
  beforeEach(() => localStorage.clear());

  it('cada alerta abre aquello de lo que habla', () => {
    const [retraso, precio, respuesta, suelta] = leerAlertas([
      { tipo: 'retraso', titulo: 'Viaje retrasado', codigoContenedor: '#CN-1' }, { tipo: 'sistema', titulo: 'Cotización aprobada', referenciaId: 'q1' },
      { tipo: 'soporte', titulo: 'Respuesta', referenciaId: 't1' }, { tipo: 'sistema', titulo: 'Mantenimiento' },
    ]);
    expect(destinoDeAlerta(retraso)).toBe('/cliente/detalle/%23CN-1');
    expect(destinoDeAlerta(precio)).toBe('/cliente/cotizaciones');
    expect(destinoDeAlerta(respuesta)).toBe('/cliente/consultas/t1');
    expect(destinoDeAlerta(suelta)).toBeNull();
  });

  it('da los plazos según la llegada y nada si no hay fecha o ya pasó', () => {
    const pasos = preparativos('5 ene 2027', HOY);
    expect(pasos.map(({ cuando }) => cuando)).toEqual(['Ahora', 'Ahora', 'Antes del 2 ene 2027', 'Antes del 3 ene 2027', 'Antes del 4 ene 2027']);
    expect(preparativos('Sin fecha', HOY)).toEqual([]);
    expect(preparativos('20 dic 2026', HOY)).toEqual([]);
  });

  it('recuerda lo marcado en cada envío y el envío fijado', () => {
    guardarHechos('a', new Set(['aduana']));
    expect([...leerHechos('a')]).toEqual(['aduana']);
    expect(leerHechos('b').size).toBe(0);
    fijarEnvio('a');
    expect(envioFijado()).toBe('a');
    fijarEnvio(null);
    expect(envioFijado()).toBeNull();
  });

  it('estima el viaje solo entre puertos que conoce', () => {
    const viaje = viajeEstimado('Shanghái', 'Guayaquil')!;
    expect(viaje.km).toBeGreaterThan(15_000);
    expect(viaje.dias).toBeGreaterThan(20);
    expect(viajeEstimado('DEMO · Callao', 'Guayaquil')!.dias).toBeLessThan(4);
    expect(viajeEstimado('Marte', 'Guayaquil')).toBeNull();
    expect(viajeEstimado('', 'Guayaquil')).toBeNull();
  });

  it('el calendario cuenta cuatro semanas desde hoy y el evento dura un día', () => {
    const envio = (arrivalDate: string, status = 'EN RUTA') => ({ arrivalDate, status }) as MobileShipment;
    expect(hayLlegadas([envio('2 ene 2027')], HOY)).toBe(true);
    expect(hayLlegadas([envio('25 dic 2026'), envio('2 mar 2027'), envio('2 ene 2027', 'ENTREGADO')], HOY)).toBe(false);
    expect(enlaceCalendario('Llega', Date.UTC(2027, 0, 5) / 86_400_000, '', '')).toContain('dates=20270105%2F20270106');
  });
});
