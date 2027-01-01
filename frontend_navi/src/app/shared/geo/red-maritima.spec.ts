import { describe, expect, it } from 'vitest';
import { rutaPorMar } from './red-maritima';

const puertos = ['Shanghai', 'Miami', 'Guayaquil', 'Manzanillo', 'Callao', 'Cartagena', 'Balboa', 'Puerto Limón'];

describe('rutaPorMar', () => {
  it('une cualquier par de los puertos en uso, en los dos sentidos', () => {
    for (const origen of puertos) for (const destino of puertos) {
      if (origen !== destino) expect(rutaPorMar({ ciudad: origen }, { ciudad: destino })?.length, `${origen} → ${destino}`).toBeGreaterThan(2);
    }
  });

  it('pasa por el Canal de Panamá para cambiar de océano', () => {
    const ruta = rutaPorMar({ ciudad: 'Balboa' }, { ciudad: 'Puerto Limón' });
    expect(ruta).toContainEqual([-79.95, 9.6]);
    expect(rutaPorMar({ ciudad: 'Callao' }, { ciudad: 'Balboa' })?.every(([, lat]) => lat < 9)).toBe(true);
  });

  it('un puerto nuevo sirve si el servidor da su ubicación; sin ella no se inventa', () => {
    expect(rutaPorMar({ ciudad: 'Valparaíso', punto: [-71.6, -33] }, { ciudad: 'Guayaquil' })).not.toBeNull();
    expect(rutaPorMar({ ciudad: 'Valparaíso' }, { ciudad: 'Guayaquil' })).toBeNull();
  });
});
