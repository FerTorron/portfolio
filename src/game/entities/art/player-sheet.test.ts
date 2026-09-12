import { describe, expect, it } from 'vitest';
import { BOTTOMS, BUILDS, HAIR_STYLES, HATS, HEADS, headGrid, styleKey, type View } from './player-sheet';

describe('grillas del sprite del jugador', () => {
  for (const view of Object.keys(HEADS) as View[]) {
    for (const hair of HAIR_STYLES) {
      it(`la cabeza "${view}" con pelo ${hair} mide 16×16 y usa solo caracteres conocidos`, () => {
        const grid = headGrid(view, hair);
        expect(grid).toHaveLength(16);
        for (const row of grid) {
          expect(row).toHaveLength(16);
          expect(row).toMatch(/^[.HhSsE]+$/);
        }
      });
    }
  }

  it('cada combinación de estilo tiene su propia clave', () => {
    const keys = new Set<string>();
    for (const hair of HAIR_STYLES) {
      for (const hat of HATS) {
        for (const build of BUILDS) for (const bottom of BOTTOMS) keys.add(styleKey({ hair, hat, build, bottom }));
      }
    }
    expect(keys.size).toBe(HAIR_STYLES.length * HATS.length * BUILDS.length * BOTTOMS.length);
  });
});
