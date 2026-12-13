import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LayoutDto, validateLayout } from './panels.dto';

describe('Configuración de paneles', () => {
  it('acepta KPI nuevos, el ancho mínimo y colores legados con validación estricta', async () => {
    const layout = plainToInstance(LayoutDto, {
      active: '11111111-1111-4111-8111-111111111111',
      boards: [{
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Operación',
        template: 'operation',
        widgets: [{
          id: '22222222-2222-4222-8222-222222222222',
          kind: 'kpi',
          metric: 'occupancy',
          period: 'all',
          width: 2,
          height: 'compact',
          kpiVariant: 'target',
          target: 80,
          groupMetrics: ['occupancy', 'ontime'],
        }, {
          id: '33333333-3333-4333-8333-333333333333',
          kind: 'bar',
          metric: 'routes',
          period: 'all',
          width: 3,
          height: 'normal',
          color: '#005cff',
          title: 'Rutas con más viajes',
          palette: 'multi',
          x: 9,
          y: 4,
        }, {
          id: '44444444-4444-4444-8444-444444444444',
          kind: 'map',
          metric: 'trips',
          period: 'all',
          width: 6,
          height: 'tall',
          mapStyle: 'satellite',
        }],
      }],
    });

    const errors = await validate(layout, { whitelist: true, forbidNonWhitelisted: true });

    expect(errors).toHaveLength(0);
    expect(() => validateLayout(layout)).not.toThrow();
  });

  it('rechaza posiciones que salen del lienzo o están incompletas', () => {
    const widget = { id: '22222222-2222-4222-8222-222222222222', kind: 'bar', metric: 'trips', period: 'all', height: 'normal' };
    const layout = (extra: object) => ({
      active: '11111111-1111-4111-8111-111111111111',
      boards: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Operación', template: 'operation', widgets: [{ ...widget, ...extra }] }],
    }) as LayoutDto;

    expect(() => validateLayout(layout({ width: 6, x: 8, y: 0 }))).toThrow('La posición del widget no cabe en el lienzo');
    expect(() => validateLayout(layout({ width: 6, x: 0 }))).toThrow('La posición del widget no cabe en el lienzo');
    expect(() => validateLayout(layout({ width: 6, x: 6, y: 3 }))).not.toThrow();
  });

  it('rechaza métricas no disponibles en el grupo de un KPI', () => {
    const layout = {
      active: '11111111-1111-4111-8111-111111111111',
      boards: [{
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Operación',
        template: 'operation',
        widgets: [{
          id: '22222222-2222-4222-8222-222222222222',
          kind: 'kpi',
          metric: 'occupancy',
          period: 'all',
          width: 2,
          height: 'compact',
          groupMetrics: ['routes'],
        }],
      }],
    } as LayoutDto;

    expect(() => validateLayout(layout)).toThrow('La métrica del grupo no es compatible con el KPI');
  });
});
