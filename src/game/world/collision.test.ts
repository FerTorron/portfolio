import { describe, expect, it } from 'vitest';
import { CollisionGrid, footprintRect, moveAndSlide, reachableCells } from './collision';

const FEET = { halfX: 0.4, halfZ: 0.25 };

/** Grilla de 10×10 celdas de 1 unidad, con origen en (0, 0). */
function grid() {
  return new CollisionGrid(10, 10, 0, 0, 1);
}

describe('CollisionGrid', () => {
  it('bloquea todo lo que está fuera de la grilla', () => {
    const g = grid();
    expect(g.isBlockedCell(-1, 0)).toBe(true);
    expect(g.isBlockedCell(0, 10)).toBe(true);
    expect(g.isBlockedCell(5, 5)).toBe(false);
  });

  it('blockRect marca solo las celdas invadidas (borde máximo abierto)', () => {
    const g = grid();
    g.blockRect({ minX: 2, minZ: 2, maxX: 4, maxZ: 3 });
    expect(g.blockedCells()).toEqual([
      { col: 2, row: 2 },
      { col: 3, row: 2 },
    ]);
  });

  it('una caja apoyada sobre el borde de una celda bloqueada no la invade', () => {
    const g = grid();
    g.setBlockedCell(5, 5);
    expect(g.overlaps({ minX: 4, minZ: 5, maxX: 5, maxZ: 6 })).toBe(false);
    expect(g.overlaps({ minX: 4, minZ: 5, maxX: 5.001, maxZ: 6 })).toBe(true);
  });
});

describe('reachableCells', () => {
  it('no entra a un recinto cerrado aunque adentro haya celdas libres', () => {
    const g = grid();
    // Paredes alrededor de la celda (7, 7)
    for (const [c, r] of [
      [6, 6], [7, 6], [8, 6],
      [6, 7], [8, 7],
      [6, 8], [7, 8], [8, 8],
    ] as const) {
      g.setBlockedCell(c, r);
    }
    const reachable = reachableCells(g, FEET, 1.5, 1.5);
    expect(reachable.has('7,7')).toBe(false);
    expect(reachable.has('9,9')).toBe(true);
  });

  it('pasa por un pasillo de una celda de ancho', () => {
    const g = grid();
    g.blockRect({ minX: 0, minZ: 5, maxX: 4, maxZ: 6 });
    g.blockRect({ minX: 5, minZ: 5, maxX: 10, maxZ: 6 });
    expect(reachableCells(g, FEET, 1.5, 1.5).has('2,8')).toBe(true);
  });
});

describe('moveAndSlide', () => {
  it('sin obstáculos recorre el desplazamiento completo', () => {
    const r = moveAndSlide(grid(), 2.5, 2.5, 1.2, -0.7, FEET);
    expect(r.x).toBeCloseTo(3.7);
    expect(r.z).toBeCloseTo(1.8);
    expect(r.blockedX || r.blockedZ).toBe(false);
  });

  it('se detiene apoyado exactamente contra la pared', () => {
    const g = grid();
    g.blockRect({ minX: 5, minZ: 0, maxX: 6, maxZ: 10 });
    const r = moveAndSlide(g, 3, 4.5, 2, 0, FEET);
    expect(r.blockedX).toBe(true);
    expect(r.x).toBeCloseTo(5 - FEET.halfX, 9);
    expect(g.overlaps(footprintRect(r.x, r.z, FEET))).toBe(false);
  });

  it('en diagonal contra una pared se desliza por el otro eje', () => {
    const g = grid();
    g.blockRect({ minX: 5, minZ: 0, maxX: 6, maxZ: 10 });
    const r = moveAndSlide(g, 4.5, 3, 1, 1, FEET);
    expect(r.blockedX).toBe(true);
    expect(r.blockedZ).toBe(false);
    expect(r.z).toBeCloseTo(4);
  });

  it('no atraviesa una pared de una celda con un frame muy largo', () => {
    const g = grid();
    g.blockRect({ minX: 5, minZ: 0, maxX: 6, maxZ: 10 });
    const r = moveAndSlide(g, 2, 4.5, 6, 0, FEET);
    expect(r.x).toBeLessThan(5);
    expect(g.overlaps(footprintRect(r.x, r.z, FEET))).toBe(false);
  });

  it('en diagonal contra la esquina exterior de un bloque se desliza, no se traba', () => {
    const g = grid();
    g.setBlockedCell(5, 5);
    // La caja arranca abajo a la izquierda de la esquina (5, 5), sin tocarla, y va en diagonal hacia ella.
    const r = moveAndSlide(g, 4.55, 4.7, 0.5, 0.5, FEET);
    expect(r.x).toBeCloseTo(5.05);
    expect(r.blockedZ).toBe(true);
    expect(r.z).toBeCloseTo(5 - FEET.halfZ, 9);
    expect(g.overlaps(footprintRect(r.x, r.z, FEET))).toBe(false);
  });

  it('caminar pegado y en paralelo a una pared no frena', () => {
    const g = grid();
    g.blockRect({ minX: 5, minZ: 0, maxX: 6, maxZ: 10 });
    const r = moveAndSlide(g, 5 - FEET.halfX, 2, 0, 3, FEET);
    expect(r.blockedZ).toBe(false);
    expect(r.z).toBeCloseTo(5);
  });

  it('no sale por el borde del mapa', () => {
    const r = moveAndSlide(grid(), 1, 1, -5, -5, FEET);
    expect(r.x).toBeCloseTo(FEET.halfX, 9);
    expect(r.z).toBeCloseTo(FEET.halfZ, 9);
  });

  it('superpuesto con una pared no puede meterse más adentro', () => {
    const g = grid();
    g.blockRect({ minX: 5, minZ: 0, maxX: 7, maxZ: 10 });
    // La caja arranca invadiendo la primera columna de una pared de dos columnas.
    const deeper = moveAndSlide(g, 5.1, 4.5, 1, 0, FEET);
    expect(deeper.blockedX).toBe(true);
    expect(deeper.x).toBeLessThan(6);
    const out = moveAndSlide(g, 5.1, 4.5, -1, 0, FEET);
    expect(out.x).toBeCloseTo(4.1);
  });

  it('un obstáculo dinámico frena igual que una pared y se puede rodear', () => {
    const g = grid();
    const auto = { minX: 5, maxX: 7, minZ: 3, maxZ: 6 };
    const r = moveAndSlide(g, 3, 4.5, 3, 0, FEET, [auto]);
    expect(r.blockedX).toBe(true);
    expect(r.x).toBeCloseTo(5 - FEET.halfX, 9);
    const libre = moveAndSlide(g, 3, 8, 3, 0, FEET, [auto]);
    expect(libre.x).toBeCloseTo(6);
  });

  it('si aparece adentro de un bloque puede salir', () => {
    const g = grid();
    g.setBlockedCell(5, 5);
    const r = moveAndSlide(g, 5.5, 5.5, -2, 0, FEET);
    expect(r.x).toBeCloseTo(3.5);
  });
});
