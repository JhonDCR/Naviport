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
        }],
      }],
    });

    const errors = await validate(layout, { whitelist: true, forbidNonWhitelisted: true });

    expect(errors).toHaveLength(0);
    expect(() => validateLayout(layout)).not.toThrow();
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

  it('acepta las métricas y visuales del resumen ejecutivo', () => {
    const layout = {
      active: '11111111-1111-4111-8111-111111111111',
      boards: [{
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Resumen ejecutivo',
        template: 'executive',
        widgets: [{
          id: '22222222-2222-4222-8222-222222222222',
          kind: 'kpi',
          metric: 'activeTrips',
          period: 'all',
          width: 6,
          height: 'compact',
          kpiVariant: 'group',
          groupMetrics: ['activeTrips', 'monthTonnes', 'ontime'],
        }, {
          id: '33333333-3333-4333-8333-333333333333',
          kind: 'dual',
          metric: 'estimatedRevenue',
          period: 'all',
          width: 6,
          height: 'normal',
        }, {
          id: '44444444-4444-4444-8444-444444444444',
          kind: 'table',
          metric: 'alerts',
          period: 'all',
          width: 12,
          height: 'normal',
        }],
      }],
    } as LayoutDto;

    expect(() => validateLayout(layout)).not.toThrow();
  });
});
