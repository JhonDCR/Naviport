import { posicionDeViaje } from './tracking.service';

describe('posicionDeViaje', () => {
  it('guarda coordenadas, fuente y fecha de la toma', () => {
    const antes = Date.now();
    const posicion = posicionDeViaje([-79.9, -2.28], 'manual', 18.5);
    expect(posicion).toMatchObject({
      type: 'Point',
      coordinates: [-79.9, -2.28],
      fuente: 'manual',
      velocidad: 18.5,
    });
    expect(posicion.timestamp!.getTime()).toBeGreaterThanOrEqual(antes);
  });

  it('omite una velocidad imposible en lugar de rechazar la posición', () => {
    expect(posicionDeViaje([0, 0], 'inicial', 999)).not.toHaveProperty(
      'velocidad',
    );
    expect(posicionDeViaje([0, 0], 'inicial')).not.toHaveProperty('velocidad');
  });
});
