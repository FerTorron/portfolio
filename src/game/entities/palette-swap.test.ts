import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE_TOKENS } from '@/game/core/palette';
import { SWAP_INDEX, swapSlotForLinear, type SwapSlot } from './palette-swap';

/** De hex sRGB a canales lineales, como los lee el shader después de decodificar la textura. */
function linear(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((shift) => {
    const c = ((value >> shift) & 0xff) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
}

const css = readFileSync(resolve(process.cwd(), 'src/styles/global.css'), 'utf8');
const tokenHex = (token: string) => {
  const match = new RegExp(`--${token}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!match?.[1]) throw new Error(`Falta --${token} en global.css`);
  return match[1];
};

describe('reemplazo de colores índice', () => {
  it('reconoce cada color índice con su zona y su sombra', () => {
    for (const slot of Object.keys(SWAP_INDEX) as SwapSlot[]) {
      expect(swapSlotForLinear(...linear(SWAP_INDEX[slot].base))).toEqual({ slot, shade: false });
      expect(swapSlotForLinear(...linear(SWAP_INDEX[slot].shade))).toEqual({ slot, shade: true });
    }
  });

  it('ningún token de la paleta se confunde con un color índice', () => {
    for (const token of PALETTE_TOKENS) expect(swapSlotForLinear(...linear(tokenHex(token))), token).toBeNull();
  });
});
