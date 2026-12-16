import { describe, expect, it } from 'vitest';
import { canRender, measureText } from '@/game/core/pixel-font';
import { PUNCH_REACH, REACTION_PAGES, pickTarget, reactionFor } from './punch';

describe('piñas', () => {
  it('le pega al que está adelante, al más cercano', () => {
    const targets = [
      { x: 0, z: 1.5 },
      { x: 0, z: 1 },
      { x: 0, z: -1 },
    ];
    expect(pickTarget(0, 0, 0, 1, targets)).toBe(1);
    expect(pickTarget(0, 0, 0, -1, targets)).toBe(2);
  });

  it('no le pega al que está atrás o lejos, salvo que esté pegado', () => {
    expect(pickTarget(0, 0, 1, 0, [{ x: -1.2, z: 0 }])).toBe(-1);
    expect(pickTarget(0, 0, 1, 0, [{ x: PUNCH_REACH + 0.1, z: 0 }])).toBe(-1);
    expect(pickTarget(0, 0, 1, 0, [{ x: 0, z: 1.3 }])).toBe(-1);
    expect(pickTarget(0, 0, 1, 0, [{ x: -0.5, z: 0.2 }])).toBe(0);
    expect(pickTarget(0, 0, 1, 0, [])).toBe(-1);
  });

  it('las frases rotan y entran en el globo con la fuente pixel', () => {
    expect(new Set([0, 1, 2, 3, 4, 5].map(reactionFor)).size).toBe(6);
    expect(reactionFor(-1)).toBeGreaterThanOrEqual(0);
    for (const line of REACTION_PAGES.flat()) {
      expect(canRender(line), line).toBe(true);
      expect(measureText(line)).toBeLessThan(140);
    }
  });
});
