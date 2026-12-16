import { describe, expect, it } from 'vitest';
import { ARMAS, BLAST_RADIUS, WEAPONS, blastTargets, canjeable, normalizarCodigo, rayTarget, rotate, siguienteArma } from './weapons';

describe('modo Martín', () => {
  it('el código acepta Martín con o sin tilde, mayúsculas o espacios', () => {
    for (const texto of ['Martín', 'martin', '  MARTIN ', 'MARTÍN']) expect(canjeable(texto), texto).toBe('modo-martin');
    for (const texto of ['', 'martina', 'marti', 'tito']) expect(canjeable(texto), texto).toBeNull();
    expect(normalizarCodigo('  Mar  Tín ')).toBe('mar tin');
  });

  it('la bala le pega al primero sobre la línea, no al de atrás ni al de al lado', () => {
    const targets = [
      { x: 0, z: 8 },
      { x: 0, z: 4 },
      { x: 2, z: 3 },
      { x: 0, z: -3 },
    ];
    const out = { along: 0 };
    expect(rayTarget(0, 0, 0, 1, 16, targets, out)).toBe(1);
    expect(out.along).toBeCloseTo(4);
    expect(rayTarget(0, 0, 0, 1, 3, targets)).toBe(-1);
    expect(rayTarget(0, 0, 1, 0, 16, targets)).toBe(-1);
  });

  it('la explosión alcanza a todos los del radio', () => {
    const targets = [
      { x: 0, z: 0 },
      { x: BLAST_RADIUS - 0.1, z: 0 },
      { x: BLAST_RADIUS + 0.1, z: 0 },
    ];
    expect(blastTargets(0, 0, BLAST_RADIUS, targets)).toEqual([0, 1]);
  });

  it('las armas rotan y el desvío no cambia el largo de la dirección', () => {
    expect(ARMAS.map(siguienteArma)).toEqual(['pistola', 'ak', 'bazuca', 'puno']);
    const r = rotate(0, 1, WEAPONS.ak.spread);
    expect(Math.hypot(r.x, r.z)).toBeCloseTo(1);
    expect(WEAPONS.ak.auto).toBe(true);
  });
});
