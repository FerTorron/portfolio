import { describe, expect, it } from 'vitest';
import { canRender } from '@/game/core/pixel-font';
import { POSTCARD, postcardLines, postcardSize } from './postcard';

describe('postal', () => {
  it('suma el marco a los costados y arriba, y el renglón abajo', () => {
    expect(postcardSize(640, 360)).toEqual({ width: 640 + POSTCARD.border * 2, height: 360 + POSTCARD.border + POSTCARD.band });
    expect(postcardSize(240, 360, 2).height).toBe(360 + POSTCARD.border + POSTCARD.band + POSTCARD.line);
  });

  it('en una ventana angosta el detalle baja a un segundo renglón', () => {
    const detail = '20:15 · GOLDEN HOUR · CON LLUVIA';
    expect(postcardLines(640, detail)).toBe(1);
    expect(postcardLines(240, detail)).toBe(2);
  });

  it('la fuente pixel puede escribir los textos de la postal', () => {
    for (const text of ['SALUDOS DESDE VICE AIRES', '18:30 · GOLDEN HOUR · CON LLUVIA', '06:30 · MAÑANA', '13:00 · MEDIODÍA']) {
      expect(canRender(text), text).toBe(true);
    }
  });
});
