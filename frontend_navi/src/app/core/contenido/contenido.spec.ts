import { describe, expect, it, vi } from 'vitest';
import * as ionicons from 'ionicons';
import { AYUDA, MANUAL } from './ayuda';
import { documentosParaPerfil } from './indice';
import { fechaVigencia, ORDEN_POLITICAS, POLITICAS } from './politicas';
import { registerNaviIcons } from '../../shared/icons';

/** Reglas de redacción que la interfaz asume: si un texto las rompe, la hoja o el diálogo se ven mal. */
describe('contenido de ayuda y políticas', () => {
  it('cada tema de ayuda tiene título, una frase y de 2 a 3 pasos', () => {
    for (const [clave, tema] of Object.entries(AYUDA)) {
      expect(tema.titulo, clave).toBeTruthy();
      expect(tema.resumen.length, clave).toBeLessThanOrEqual(90);
      expect(tema.pasos.length, clave).toBeGreaterThanOrEqual(2);
      expect(tema.pasos.length, clave).toBeLessThanOrEqual(3);
    }
  });

  it('cada política tiene tres ideas clave, secciones con contenido e ids únicos', () => {
    for (const id of ORDEN_POLITICAS) {
      const politica = POLITICAS[id];
      expect(politica.id).toBe(id);
      expect(politica.resumen).toHaveLength(3);
      const ids = politica.secciones.map(seccion => seccion.id);
      expect(new Set(ids).size, id).toBe(ids.length);
      for (const seccion of politica.secciones) {
        expect((seccion.parrafos?.length ?? 0) + (seccion.puntos?.length ?? 0), `${id}/${seccion.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('el manual tiene una versión por público y secciones con ids únicos', () => {
    for (const manual of Object.values(MANUAL)) {
      const ids = manual.secciones.map(seccion => seccion.id);
      expect(new Set(ids).size, manual.publico).toBe(ids.length);
    }
  });

  it('muestra la vigencia en español sin desfase de zona horaria', () => {
    expect(fechaVigencia('2026-12-21')).toBe('21 de diciembre de 2026');
    expect(fechaVigencia('2026-01-01')).toBe('1 de enero de 2026');
  });

  it('el bloque del Perfil enlaza el manual del rol y las tres políticas, con iconos registrados', () => {
    const registrados = new Set<string>();
    vi.spyOn(ionicons, 'addIcons').mockImplementation(iconos => {
      for (const nombre of Object.keys(iconos)) registrados.add(nombre);
    });
    registerNaviIcons();
    const entradas = documentosParaPerfil('operador');
    expect(entradas.map(entrada => entrada.id)).toEqual(['manual', 'privacidad', 'terminos', 'seguridad']);
    expect(entradas[0].documento).toBe(MANUAL.operador);
    for (const entrada of entradas) expect(registrados.has(entrada.icono), entrada.icono).toBe(true);
    vi.restoreAllMocks();
  });
});
