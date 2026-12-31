import { describe, expect, it } from 'vitest';
import { primerNombre, saludoPorHora } from './saludo';

const a = (h: number) => new Date(2026, 11, 21, h, 30);

describe('saludoPorHora', () => {
  it('saluda según la franja horaria local', () => {
    expect(saludoPorHora(a(4))).toBe('Buenas noches');
    expect(saludoPorHora(a(5))).toBe('Buenos días');
    expect(saludoPorHora(a(11))).toBe('Buenos días');
    expect(saludoPorHora(a(12))).toBe('Buenas tardes');
    expect(saludoPorHora(a(18))).toBe('Buenas tardes');
    expect(saludoPorHora(a(19))).toBe('Buenas noches');
  });

  it('usa el primer nombre sin espacios sobrantes', () => {
    expect(primerNombre('  Javier Mendoza ')).toBe('Javier');
    expect(primerNombre('Operador')).toBe('Operador');
  });
});
