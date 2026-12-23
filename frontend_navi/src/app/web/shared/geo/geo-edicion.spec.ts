import { TestBed } from '@angular/core/testing';
import { GeoAvisos } from './geo-avisos';
import { GeoCapaCalor } from './geo-capa-calor';
import { GeoCapaPuntos } from './geo-capa-puntos';
import { anilloRegular, crearFigura } from './geo-dibujo';
import { GeoEdicion, validarPunto } from './geo-edicion';
import { GeoEstado } from './geo-estado';
import { GeoEtiquetas } from './geo-etiquetas';
import { GeoLienzo } from './geo-lienzo';
import { GeoPruebaCarga } from './geo-prueba-carga';
import { proveerEstado, puntoDePrueba } from './geo-pruebas';
import { GeoRegistro } from './geo-registro';
import type { BorradorPunto } from './geo.models';
import { GeoService } from './geo.service';

const valido: BorradorPunto = { nombre: 'Guayaquil', codigo: 'ECGYE', tipo: 'puerto', lat: -2.2, lng: -79.9, radioKm: 25, notas: '', imagen: null, zona: null };

describe('validarPunto', () => {
  it('acepta un punto completo y sin código', () => {
    expect(validarPunto(valido)).toBe('');
    expect(validarPunto({ ...valido, codigo: '' })).toBe('');
  });

  it.each([
    [{ nombre: ' a ' }, 'nombre'], [{ codigo: 'E1' }, 'UN/LOCODE'], [{ lat: 91 }, 'latitud'], [{ lat: Number.NaN }, 'latitud'],
    [{ lng: -181 }, 'longitud'], [{ radioKm: 501 }, 'radio'],
  ])('explica qué corregir: %o', (cambio, texto) => {
    expect(validarPunto({ ...valido, ...cambio })).toContain(texto);
  });
});

describe('GeoEdicion', () => {
  const api = { crearPunto: vi.fn(), eventos: vi.fn(async () => []) };

  function crear(modo: 'admin' | 'gerente') {
    TestBed.configureTestingModule({
      providers: [
        ...proveerEstado(modo), GeoLienzo, GeoEtiquetas, GeoAvisos, GeoCapaPuntos, GeoCapaCalor, GeoPruebaCarga, GeoRegistro, GeoEdicion,
        { provide: GeoService, useValue: api },
      ],
    });
    return { edicion: TestBed.inject(GeoEdicion), estado: TestBed.inject(GeoEstado) };
  }
  beforeEach(() => vi.clearAllMocks());

  it('Gerencia no puede editar un puerto: solo ve su detalle', () => {
    const { edicion } = crear('gerente');
    edicion.editar(puntoDePrueba({ tipo: 'puerto' }));
    expect(edicion.borrador()).toBeNull();
    edicion.editar(puntoDePrueba({ tipo: 'alerta' }));
    expect(edicion.borrador()?.id).toBe('punto-1');
  });

  it('limita a 500 km el radio de una figura y lo avisa', () => {
    const { edicion } = crear('admin');
    const circulo = crearFigura('circulo', anilloRegular('circulo', [-80, 0], 900), 1, 900);
    edicion.nuevoDesdeFigura(circulo, edicion.zonaDe(circulo));
    expect(edicion.borrador()).toMatchObject({ id: null, tipo: 'alerta', radioKm: 500, zona: null });
    expect(edicion.error()).toContain('500');
  });

  it('si la API falla conserva lo escrito y deja reintentar', async () => {
    const { edicion, estado } = crear('admin');
    const alGuardar = vi.fn();
    edicion.nuevo([-80, 0]);
    edicion.cambiar('nombre', 'Zona nueva');
    api.crearPunto.mockRejectedValueOnce(new Error('sin red'));
    await edicion.guardar(alGuardar);
    expect(edicion.error()).toContain('No pudimos guardar');
    expect(edicion.borrador()?.nombre).toBe('Zona nueva');
    expect(edicion.guardando()).toBe(false);

    api.crearPunto.mockResolvedValueOnce(puntoDePrueba({ id: 'nuevo' }));
    await edicion.guardar(alGuardar);
    expect(alGuardar).toHaveBeenCalledWith('nuevo');
    expect(estado.puntos()).toHaveLength(1);
    expect(edicion.borrador()).toBeNull();
  });
});
