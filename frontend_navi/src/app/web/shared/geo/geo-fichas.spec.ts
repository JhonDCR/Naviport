import { crearFichaBuque, crearFichaPuerto, type DatosFichaBuque } from './geo-fichas';

const buque: DatosFichaBuque = {
  nombre: 'Pacific Star II',
  codigo: 'V-2026-014',
  estado: 'Demorado',
  colorEstado: '#b26a00',
  origen: 'Miami',
  destino: 'Guayaquil',
  avance: 63,
  coordenadas: '8.906° N · 79.555° O',
  actualizada: '21-dic, 05:02 p. m.',
  fuente: 'Posición registrada',
  fuenteNoReal: false,
  rutaEstimada: false,
};

describe('geo-fichas', () => {
  it('la ficha del buque muestra lo esencial y se cierra con su X', () => {
    const alCerrar = vi.fn();
    const verDetalle = vi.fn();
    const { elemento } = crearFichaBuque(buque, alCerrar, [{ texto: 'Ver detalle', principal: true, alPulsar: verDetalle }]);

    expect(elemento.getAttribute('aria-label')).toBe('Ficha de Pacific Star II');
    expect(elemento.querySelector('.geo-ficha-titulo')?.textContent).toBe('Pacific Star II');
    expect(elemento.querySelector('.geo-ficha-ruta')?.textContent).toContain('Miami');
    expect(elemento.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('63');
    expect(elemento.querySelector<HTMLElement>('.geo-ficha-nota')?.hidden).toBe(true);

    elemento.querySelector<HTMLButtonElement>('.geo-ficha-cerrar')!.click();
    expect(alCerrar).toHaveBeenCalledOnce();
    const accion = elemento.querySelector<HTMLButtonElement>('.geo-ficha-boton.principal')!;
    expect(accion.textContent).toBe('Ver detalle');
    accion.click();
    expect(verDetalle).toHaveBeenCalledOnce();
  });

  it('se actualiza en el sitio y marca la posición simulada y la ruta estimada', () => {
    const ficha = crearFichaBuque(buque, () => undefined, []);
    const boton = ficha.elemento.querySelector('.geo-ficha-cerrar');
    ficha.actualizar({ ...buque, avance: 70, fuente: 'Simulada', fuenteNoReal: true, rutaEstimada: true });

    expect(ficha.elemento.querySelector('.geo-ficha-cerrar')).toBe(boton);
    expect(ficha.elemento.querySelector('.geo-ficha-fuente')?.classList.contains('no-real')).toBe(true);
    expect(ficha.elemento.querySelector('.geo-ficha-avance b')?.textContent).toBe('70 %');
    expect(ficha.elemento.querySelector<HTMLElement>('.geo-ficha-nota')?.hidden).toBe(false);
  });

  it('no interpreta HTML en los datos', () => {
    const { elemento } = crearFichaBuque({ ...buque, nombre: '<img src=x onerror=alert(1)>' }, () => undefined, []);
    expect(elemento.querySelector('img')).toBeNull();
    expect(elemento.querySelector('.geo-ficha-titulo')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('la ficha del puerto resume los buques y avisa cuando no hay ninguno', () => {
    const datos = {
      nombre: 'Puerto de Guayaquil', tipo: 'Puerto', colorTipo: '#0f2a4a', codigo: 'ECGYE', subtitulo: '',
      coordenadas: '2.280° S · 79.910° O', filas: [{ etiqueta: 'Geocerca', valor: '30 km de radio' }],
      buques: ['A', 'B', 'C', 'D', 'E', 'F'],
    };
    const conBuques = crearFichaPuerto(datos, () => undefined, []);
    expect(conBuques.querySelectorAll('.geo-ficha-buques li')).toHaveLength(5);
    expect(conBuques.querySelector('.geo-ficha-buques .mas')?.textContent).toBe('y 2 más');
    expect(conBuques.querySelector('.geo-ficha-codigo')?.textContent).toBe('ECGYE');

    const sinBuques = crearFichaPuerto({ ...datos, codigo: null, buques: [] }, () => undefined, []);
    expect(sinBuques.querySelector('.geo-ficha-codigo')).toBeNull();
    expect(sinBuques.querySelector('.geo-ficha-etiqueta')?.textContent).toContain('Ningún buque');
  });
});
