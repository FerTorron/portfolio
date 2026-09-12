import { describe, expect, it } from 'vitest';
import { canRender } from '@/game/core/pixel-font';
import { POSTCARD, postcardSize } from './postcard';

describe('postal', () => {
  it('suma el marco a los costados y arriba, y el renglón abajo', () => {
    expect(postcardSize(640, 360)).toEqual({ width: 640 + POSTCARD.border * 2, height: 360 + POSTCARD.border + POSTCARD.band });
  });

  it('la fuente pixel puede escribir los textos de la postal', () => {
    for (const text of ['SALUDOS DESDE VICE AIRES', '18:30 · GOLDEN HOUR · CON LLUVIA', '06:30 · MAÑANA', '13:00 · MEDIODÍA']) {
      expect(canRender(text), text).toBe(true);
    }
  });
});
