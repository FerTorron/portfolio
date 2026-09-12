import { describe, expect, it } from 'vitest';
import { BEARDS, BOTTOMS, BUILDS, FACES, GLASSES, HAIR_STYLES, HATS, HEADS, headGrid, styleKey, type View } from './player-sheet';

describe('grillas del sprite del jugador', () => {
  for (const view of Object.keys(HEADS) as View[]) {
    for (const hair of HAIR_STYLES) {
      for (const beard of BEARDS) {
        it(`la cabeza "${view}" con pelo ${hair} y ${beard} mide 16×16 y usa solo caracteres conocidos`, () => {
          const grid = headGrid(view, hair, beard);
          expect(grid).toHaveLength(16);
          for (const row of grid) {
            expect(row).toHaveLength(16);
            expect(row).toMatch(/^[.HhSsE]+$/);
          }
        });
      }
    }
  }

  it('la barba y el bigote se ven de frente y de costado, pero no de espaldas', () => {
    for (const view of ['front', 'side'] as const) {
      expect(headGrid(view, 'corto', 'barba')).not.toEqual(headGrid(view, 'corto'));
      expect(headGrid(view, 'corto', 'bigote')).not.toEqual(headGrid(view, 'corto'));
      expect(headGrid(view, 'corto', 'bigote')).not.toEqual(headGrid(view, 'corto', 'barba'));
    }
    expect(headGrid('back', 'corto', 'barba')).toEqual(headGrid('back', 'corto'));
  });

  it('cada combinación de estilo tiene su propia clave', () => {
    const keys = new Set<string>();
    for (const hair of HAIR_STYLES) {
      for (const hat of HATS) {
        for (const build of BUILDS) {
          for (const bottom of BOTTOMS) {
            for (const glasses of GLASSES) {
              for (const beard of BEARDS) for (const face of FACES) keys.add(styleKey({ hair, hat, build, bottom, glasses, beard, face }));
            }
          }
        }
      }
    }
    expect(keys.size).toBe(HAIR_STYLES.length * HATS.length * BUILDS.length * BOTTOMS.length * GLASSES.length * BEARDS.length * FACES.length);
    // Sin los opcionales es lo mismo que con sus valores por defecto: la hoja se comparte.
    expect(styleKey({ hair: 'corto', hat: 'ninguno', build: 'medio', bottom: 'pantalon' })).toBe(
      styleKey({ hair: 'corto', hat: 'ninguno', build: 'medio', bottom: 'pantalon', glasses: 'ninguno', beard: 'ninguna', face: 'simple' }),
    );
  });
});
