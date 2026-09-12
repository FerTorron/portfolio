import type { Palette } from '@/game/core/palette';
import { drawText, measureText } from '@/game/core/pixel-font';
import type { Painter } from '@/game/core/texture';
import { hexToRgb } from '@/game/world/minimap';

/*
 * Postal del modo foto: la vista del juego en píxeles internos con el cielo detrás
 * (el canvas es transparente y el degradé es CSS), marco crema, un renglón con la
 * fuente pixel y todo agrandado a escala entera.
 */

export const POSTCARD = { border: 10, band: 20, line: 10, scale: 3 } as const;
const TITLE = 'SALUDOS DESDE VICE AIRES';

/** En ventanas angostas el detalle no entra al lado del título: va en un segundo renglón. */
export function postcardLines(frameWidth: number, detail: string) {
  return measureText(TITLE) + 12 + measureText(detail) > frameWidth ? 2 : 1;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const STOPS = [0, 0.38, 0.72, 1] as const;

export function postcardSize(frameWidth: number, frameHeight: number, lines = 1) {
  return { width: frameWidth + POSTCARD.border * 2, height: frameHeight + POSTCARD.border + POSTCARD.band + (lines - 1) * POSTCARD.line };
}

export function composePostcard(frame: HTMLCanvasElement, sky: readonly string[] | null, p: Palette, detalle: string) {
  const detail = detalle.toUpperCase();
  const lines = postcardLines(frame.width, detail);
  const { width, height } = postcardSize(frame.width, frame.height, lines);
  const { border, band, scale } = POSTCARD;
  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const ctx = small.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = p.cream;
  ctx.fillRect(0, 0, width, height);

  // El cielo con las mismas cuatro paradas que el degradé CSS, tramado para quedar en la paleta.
  const colors = (sky ?? [p.violet, p.pink, p.orange, p.amber]).map((color) => hexToRgb(color));
  const image = ctx.createImageData(frame.width, frame.height);
  for (let y = 0; y < frame.height; y++) {
    const t = y / Math.max(1, frame.height - 1);
    const segment = t < STOPS[1] ? 0 : t < STOPS[2] ? 1 : 2;
    const from = STOPS[segment] ?? 0;
    const to = STOPS[segment + 1] ?? 1;
    const local = (t - from) / (to - from);
    for (let x = 0; x < frame.width; x++) {
      const threshold = ((BAYER4[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
      const [r, g, b] = colors[local > threshold ? segment + 1 : segment] ?? [0, 0, 0];
      const i = (y * frame.width + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, border, border);
  ctx.drawImage(frame, border, border);

  const painter: Painter = {
    ctx,
    px: (x, y, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    },
    rect: (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    },
  };
  painter.rect(border - 1, border - 1, frame.width + 2, 1, p.night);
  painter.rect(border - 1, border + frame.height, frame.width + 2, 1, p.night);
  painter.rect(border - 1, border - 1, 1, frame.height + 2, p.night);
  painter.rect(border + frame.width, border - 1, 1, frame.height + 2, p.night);
  const textY = border + frame.height + Math.round((band - 7) / 2);
  drawText(painter, TITLE, border, textY, p.pink);
  if (lines === 1) drawText(painter, detail, width - border - measureText(detail), textY, p.night);
  else drawText(painter, detail, border, textY + POSTCARD.line, p.night);

  const big = document.createElement('canvas');
  big.width = width * scale;
  big.height = height * scale;
  const bigCtx = big.getContext('2d');
  if (!bigCtx) throw new Error('Canvas 2D no disponible');
  bigCtx.imageSmoothingEnabled = false;
  bigCtx.drawImage(small, 0, 0, big.width, big.height);
  return big;
}
