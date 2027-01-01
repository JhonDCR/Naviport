import { siguientePaso } from './siguiente-paso';

const base = { origen: 'Miami', destino: 'Guayaquil', salida: 1, llegada: 2 };

describe('siguientePaso', () => {
  it('en ruta, el siguiente paso es el arribo con su fecha prevista', () => {
    expect(siguientePaso({ ...base, estado: 'en_ruta' })).toEqual({
      titulo: 'Arribo a Guayaquil', fecha: 2, detalle: 'Llegada estimada al puerto de destino.',
    });
  });

  it('con retraso avisa que la fecha se confirmará', () => {
    expect(siguientePaso({ ...base, estado: 'retrasado' })?.detalle).toContain('retraso');
  });

  it('programado, el siguiente paso es el zarpe', () => {
    expect(siguientePaso({ ...base, estado: 'programado' })).toMatchObject({ titulo: 'Zarpe desde Miami', fecha: 1 });
  });

  it('un envío entregado no tiene siguiente paso', () => {
    expect(siguientePaso({ ...base, estado: 'finalizado' })).toBeNull();
  });
});
