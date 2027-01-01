import { barrasPorDia, barrasPorHora, datosDeViaje, estadoDeViaje, horarioVisible, llegadaDeViaje, porcentaje, rutaDeViaje, vistaTurno } from './panel-operador';

/** Hora de Guayaquil (UTC-5). */
const gye = (dia: string, hora: string) => new Date(`2026-12-${dia}T${hora}:00-05:00`);
const turno = (horarioAsignado: string, inicio?: Date) => ({ horarioAsignado, fechaInicio: inicio?.toISOString() });

describe('turno del operador', () => {
  it('cuenta lo que queda y llena una barra por hora', () => {
    const vista = vistaTurno(turno('08:00 - 16:00', gye('22', '08:05')), gye('22', '14:20'));
    expect(vista).toMatchObject({ estado: 'activo', titular: 'Quedan 1 h 40 min' });
    expect(vista.horas.map((h) => Math.round(h * 100))).toEqual([100, 100, 100, 100, 100, 100, 33, 0]);
  });

  it('usa el singular y omite lo que vale cero', () => {
    const con = (hora: string) => vistaTurno(turno('08:00 - 16:00', gye('22', '08:00')), gye('22', hora)).titular;
    expect([con('08:00'), con('15:00'), con('15:20'), con('15:59')]).toEqual(['Quedan 8 h', 'Queda 1 h', 'Quedan 40 min', 'Queda 1 min']);
  });

  it('mide igual un turno que cruza la medianoche', () => {
    const noche = turno('20:00 - 04:00', gye('21', '20:00'));
    expect(vistaTurno(noche, gye('21', '23:00')).titular).toBe('Quedan 5 h');
    expect(vistaTurno(noche, gye('22', '01:30')).titular).toBe('Quedan 2 h 30 min');
    expect(vistaTurno(noche, gye('22', '04:10'))).toMatchObject({ estado: 'vencido', titular: 'Terminó a las 04:00' });
    expect(vistaTurno(turno('16:00 - 00:00', gye('22', '16:00')), gye('22', '22:00')).titular).toBe('Quedan 2 h');
  });

  it('avisa cuando el turno quedó abierto después de su hora, aunque hoy vuelva a ser su horario', () => {
    expect(vistaTurno(turno('08:00 - 16:00', gye('22', '08:00')), gye('22', '18:00'))).toMatchObject({ estado: 'vencido', titular: 'Terminó a las 16:00' });
    expect(vistaTurno(turno('08:00 - 16:00', gye('05', '08:00')), gye('22', '10:00'))).toMatchObject({ estado: 'vencido', titular: 'Terminó el 5 dic' });
  });

  it('si se inicia fuera de su horario dice cuándo empieza', () => {
    expect(vistaTurno(turno('08:00 - 16:00', gye('22', '07:30')), gye('22', '07:40'))).toMatchObject({ estado: 'activo', titular: 'Empieza a las 08:00' });
  });

  it('sin un horario que se entienda no inventa el tiempo', () => {
    expect(vistaTurno(turno('Matutino'), gye('22', '10:00'))).toEqual({ estado: 'activo', titular: 'Turno en curso', horas: [] });
    expect([horarioVisible('08:00 - 16:00'), horarioVisible('Matutino'), horarioVisible()]).toEqual(['08:00 – 16:00', 'Matutino', '']);
  });
});

describe('viaje del operador', () => {
  const viaje = { codigo: '#BU-1', estado: 'en_ruta', origenId: { ciudad: 'Shanghai', pais: 'CHN' }, destinoId: { ciudad: 'Guayaquil', pais: 'ECU' }, fechas: { llegadaEstimada: '2026-12-02T12:00:00Z' } };

  it('escribe la ruta, la llegada y solo los datos que hay', () => {
    expect(rutaDeViaje(viaje)).toBe('Shanghái – Guayaquil');
    expect(rutaDeViaje({ origenId: 'abc', destinoId: viaje.destinoId })).toBe('');
    expect(llegadaDeViaje(viaje, gye('22', '10:00'))).toBe('20 días tarde');
    expect(llegadaDeViaje({ estado: 'programado' }, gye('22', '10:00'))).toBe('Llegada por confirmar');
    expect(datosDeViaje({ ...viaje, velocidadNudos: 21.4, resumenCarga: { contenedores: 120, toneladas: 2400 } }).map(({ valor }) => valor)).toEqual(['120', '2,400 t', '21.4 nudos']);
    expect(datosDeViaje({ ...viaje, velocidadNudos: 0 })).toEqual([]);
    expect([estadoDeViaje('retrasado'), estadoDeViaje('cancelado'), estadoDeViaje()]).toEqual(['RETRASADO', null, null]);
  });
});

describe('barras de métricas', () => {
  const ahora = new Date(2026, 11, 22, 14, 20);
  const en = (dia: number, hora: number) => new Date(2026, 11, dia, hora, 5).getTime();

  it('reparte los siete días hasta hoy', () => {
    const barras = barrasPorDia([en(22, 9), en(22, 10), en(20, 8), en(15, 8)], ahora);
    expect(barras.map(({ total }) => total)).toEqual([0, 0, 0, 0, 1, 0, 2]);
    expect(barras.map(({ alto }) => alto)).toEqual([0, 0, 0, 0, 50, 0, 100]);
    expect(barras[6]).toMatchObject({ nombre: 'Hoy', actual: true });
  });

  it('reparte las horas de hoy y junta varias si la jornada es larga', () => {
    const corta = barrasPorHora([en(22, 9), en(22, 14)], ahora);
    expect(corta.map(({ nombre }) => nombre)).toEqual(['8:00', '9:00', '10:00', '11:00', '12:00', '13:00', '14:00']);
    expect(corta.map(({ total }) => total)).toEqual([0, 1, 0, 0, 0, 0, 1]);
    const larga = barrasPorHora([en(22, 3), en(22, 13)], ahora);
    expect(larga.map(({ nombre }) => nombre)).toEqual(['1:00', '3:00', '5:00', '7:00', '9:00', '11:00', '13:00']);
    expect(larga.reduce((suma, { total }) => suma + total, 0)).toBe(2);
    expect(larga[6]).toMatchObject({ actual: true, detalle: 'de 13:00 a 14:59' });
    expect(barrasPorHora([], new Date(2026, 11, 22, 1, 0))[0].nombre).toBe('0:00');
  });

  it('solo dice 100 % si todos fueron correctos', () => {
    expect([porcentaje(1), porcentaje(299 / 300), porcentaje(73 / 74), porcentaje(0)]).toEqual([100, 99, 99, 0]);
  });
});
