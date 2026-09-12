import { describe, expect, it } from 'vitest';
import { decodePixelArt, isAllowedColor } from './pixel-art';
import * as arts from './pixel-art.generated';

describe('pixel art convertido de las imágenes reales', () => {
  for (const [name, art] of Object.entries(arts)) {
    it(`${name}: tamaño exacto y solo tokens, mezclas de dos tokens o colores de marca`, () => {
      const pixels = decodePixelArt(art);
      expect(pixels.length).toBe(art.width * art.height);
      for (const spec of art.colors) expect(isAllowedColor(spec), spec).toBe(true);
      let max = -1;
      for (const index of pixels) max = Math.max(max, index);
      expect(max).toBeLessThan(art.colors.length);
    });
  }

  it('rechaza colores sueltos', () => {
    expect(isAllowedColor('#123456')).toBe(false);
    expect(isAllowedColor('sky+night+teal')).toBe(false);
    expect(isAllowedColor('sky+night')).toBe(true);
  });
});
