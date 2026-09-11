/*
 * La paleta se lee de los tokens CSS de global.css en runtime: el juego no
 * duplica los valores, así que cambiar un token cambia también las texturas.
 */

const TOKENS = [
  'cream',
  'sand',
  'peach',
  'sky',
  'night',
  'panel',
  'line',
  'pink',
  'coral',
  'orange',
  'amber',
  'teal',
  'violet',
] as const;

export const PALETTE_TOKENS: readonly PaletteToken[] = TOKENS;
export type PaletteToken = (typeof TOKENS)[number];
export type Palette = Readonly<Record<PaletteToken, string>>;

export function readPalette(root: HTMLElement = document.documentElement): Palette {
  const style = getComputedStyle(root);
  const palette = {} as Record<PaletteToken, string>;
  for (const token of TOKENS) {
    const value = style.getPropertyValue(`--${token}`).trim();
    if (!value) throw new Error(`Falta el token CSS --${token}`);
    palette[token] = value;
  }
  return palette;
}
