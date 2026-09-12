import type { Palette } from '@/game/core/palette';
import { FRAME_HEIGHT, FRAME_WIDTH } from '@/game/entities/art/player-sheet';
import { SWAP_INDEX, shadeOf, type SwapColors } from '@/game/entities/palette-swap';
import { hexToRgb } from '@/game/world/minimap';

/** Niveles de diferencia por canal que todavía cuentan como el color índice. */
const TOLERANCE = 12;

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

  const replacements: { index: readonly [number, number, number]; color: readonly [number, number, number] }[] = [];
  for (const slot of Object.keys(SWAP_INDEX) as (keyof typeof SWAP_INDEX)[]) {
    const index = SWAP_INDEX[slot];
    replacements.push({ index: hexToRgb(index.base), color: hexToRgb(colors[slot]) });
    replacements.push({ index: hexToRgb(index.shade), color: hexToRgb(`#${shadeOf(colors[slot], p).getHexString()}`) });
  }

  const image = ctx.getImageData(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) === 0) continue;
    // Con tolerancia: navegadores como Brave meten ruido de un par de niveles al leer un
    // canvas (contra el fingerprinting) y con una comparación exacta quedaban píxeles sin pintar.
    const replacement = replacements.find(
      ({ index }) =>
        Math.abs((data[i] ?? 0) - index[0]) <= TOLERANCE &&
        Math.abs((data[i + 1] ?? 0) - index[1]) <= TOLERANCE &&
        Math.abs((data[i + 2] ?? 0) - index[2]) <= TOLERANCE,
    )?.color;
    if (!replacement) continue;
    data[i] = replacement[0];
    data[i + 1] = replacement[1];
    data[i + 2] = replacement[2];
  }
  ctx.putImageData(image, 0, 0);
}
