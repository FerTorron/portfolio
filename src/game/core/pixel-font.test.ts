import { describe, expect, it } from 'vitest';
import { GLYPH_HEIGHT, GLYPH_WIDTH, SUPPORTED_CHARACTERS, canRender, glyphFor, measureText } from './pixel-font';

describe('fuente pixel 5×7', () => {
  it.each(SUPPORTED_CHARACTERS)('el glifo "%s" mide 5×7 y solo usa . y #', (ch) => {
    const glyph = glyphFor(ch);
    expect(glyph).toHaveLength(GLYPH_HEIGHT);
    for (const row of glyph) expect(row).toMatch(new RegExp(`^[.#]{${GLYPH_WIDTH}}$`));
  });

  it('normaliza acentos y conserva la Ñ', () => {
    expect(glyphFor('Í')).toBe(glyphFor('I'));
    expect(glyphFor('ñ')).toBe(glyphFor('Ñ'));
    expect(canRender('PALTERÍA')).toBe(true);
    expect(canRender('ÑANDÚ')).toBe(true);
  });

  it('mide texto con espaciado', () => {
    expect(measureText('AB')).toBe(11);
    expect(measureText('')).toBe(0);
  });
});
