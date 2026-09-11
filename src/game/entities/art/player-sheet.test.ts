import { describe, expect, it } from 'vitest';
import { HEADS } from './player-sheet';

describe('grillas del sprite del jugador', () => {
  for (const [view, grid] of Object.entries(HEADS)) {
    it(`la cabeza "${view}" mide 16×16 y usa solo caracteres conocidos`, () => {
      expect(grid).toHaveLength(16);
      for (const row of grid) {
        expect(row).toHaveLength(16);
        expect(row).toMatch(/^[.HhSsE]+$/);
      }
    });
  }
});
