import type { Palette } from '@/game/core/palette';
import { FRAME_HEIGHT, FRAME_WIDTH } from '@/game/entities/art/player-sheet';
import { SWAP_INDEX, shadeOf, type SwapColors } from '@/game/entities/palette-swap';
import { hexToRgb } from '@/game/world/minimap';

const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;

/**
 * Dibuja el frame quieto de frente con los colores elegidos: el mismo reemplazo de
 * colores índice que hace el shader, hecho sobre el canvas 2D.
 */
export function drawCharacterPreview(target: HTMLCanvasElement, sheet: HTMLCanvasElement, colors: SwapColors, p: Palette) {
  target.width = FRAME_WIDTH;
  target.height = FRAME_HEIGHT;
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  ctx.drawImage(sheet, 0, 0, FRAME_WIDTH, FRAME_HEIGHT, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);

  const replacements = new Map<number, readonly [number, number, number]>();
  for (const slot of Object.keys(SWAP_INDEX) as (keyof typeof SWAP_INDEX)[]) {
    const index = SWAP_INDEX[slot];
    replacements.set(key(...hexToRgb(index.base)), hexToRgb(colors[slot]));
    replacements.set(key(...hexToRgb(index.shade)), hexToRgb(`#${shadeOf(colors[slot], p).getHexString()}`));
  }

  const image = ctx.getImageData(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) === 0) continue;
    const replacement = replacements.get(key(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0));
    if (!replacement) continue;
    data[i] = replacement[0];
    data[i + 1] = replacement[1];
    data[i + 2] = replacement[2];
  }
  ctx.putImageData(image, 0, 0);
}
