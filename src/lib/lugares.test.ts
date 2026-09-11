import { describe, expect, it } from 'vitest';
import { validarLugares } from './lugares';
import { UBICACIONES } from './ubicaciones';

const completos = UBICACIONES.map((ubicacion) => ({ id: ubicacion, ubicacion }));

describe('validarLugares', () => {
  it('acepta exactamente un lugar por ubicación', () => {
    expect(() => validarLugares(completos)).not.toThrow();
  });

  it('falla si falta una ubicación', () => {
    expect(() => validarLugares(completos.filter((l) => l.ubicacion !== 'cabina'))).toThrow(/Falta.*cabina/);
  });

  it('falla si una ubicación está duplicada', () => {
    expect(() => validarLugares([...completos, { id: 'otra-palteria', ubicacion: 'palteria' }])).toThrow(
      /palteria.*2 lugares/,
    );
  });
});
