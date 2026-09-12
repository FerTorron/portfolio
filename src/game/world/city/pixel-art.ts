import { PALETTE_TOKENS, type Palette, type PaletteToken } from '@/game/core/palette';
import { paintCanvas } from '@/game/core/texture';

/*
 * Pixel art convertido desde imágenes reales (los logos que pasó Fer y el mural de Messi)
 * con `pnpm pixel-art` (scripts/pixel-art.mjs). Cada color es un token de la paleta, una
 * mezcla de dos tokens ("sky+night") o un color de marca documentado; se resuelven en
 * runtime, así un cambio de token también cambia estas texturas.
 */

export interface PixelArt {
  width: number;
  height: number;
  colors: readonly string[];
  /** Corridas fila por fila: letra del color (o "." transparente) y cantidad si es más de 1. */
  data: string;
}

/** Colores de marca permitidos fuera de la paleta: Mi Lavadero, TocApp, DistriDonto y los verdes de pip. */
export const BRAND_COLORS: ReadonlySet<string> = new Set([
  '#2F6BF6',
  '#0D1B3E',
  '#7B2FF2',
  '#E9A06A',
  '#3F6479',
  '#1F5B2A',
  '#3F8F35',
  '#7CC242',
  '#B5DE4C',
]);

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const isToken = (value: string): value is PaletteToken => (PALETTE_TOKENS as readonly string[]).includes(value);

export function isAllowedColor(spec: string) {
  if (BRAND_COLORS.has(spec)) return true;
  const parts = spec.split('+');
  return parts.length <= 2 && parts.every(isToken);
}

function mixHex(a: string, b: string) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  let out = '#';
  for (let i = 0; i < 3; i++) out += Math.round((channel(a, i) + channel(b, i)) / 2).toString(16).padStart(2, '0');
  return out;
}

export function resolveColor(spec: string, p: Palette) {
  if (spec.startsWith('#')) return spec;
  const [a, b] = spec.split('+');
  if (!a || !isToken(a)) throw new Error(`Color de pixel art desconocido: ${spec}`);
  if (!b) return p[a];
  if (!isToken(b)) throw new Error(`Color de pixel art desconocido: ${spec}`);
  return mixHex(p[a], p[b]);
}

/** Índice de color por píxel, -1 si es transparente. */
export function decodePixelArt(art: PixelArt) {
  const out = new Int16Array(art.width * art.height);
  let i = 0;
  let k = 0;
  while (k < art.data.length) {
    const ch = art.data[k++] ?? '.';
    let digits = '';
    while (k < art.data.length && /\d/.test(art.data[k] ?? '')) digits += art.data[k++];
    const count = digits ? Number(digits) : 1;
    const index = ch === '.' ? -1 : ALPHABET.indexOf(ch);
    out.fill(index, i, i + count);
    i += count;
  }
  if (i !== out.length) throw new Error(`Pixel art de ${art.width}×${art.height} con ${i} píxeles`);
  return out;
}

export function paintPixelArt(art: PixelArt, p: Palette) {
  const colors = art.colors.map((spec) => resolveColor(spec, p));
  const pixels = decodePixelArt(art);
  return paintCanvas(art.width, art.height, (painter) => {
    for (let y = 0; y < art.height; y++) {
      let x = 0;
      while (x < art.width) {
        const index = pixels[y * art.width + x] ?? -1;
        let end = x + 1;
        while (end < art.width && pixels[y * art.width + end] === index) end++;
        const color = colors[index];
        if (color) painter.rect(x, y, end - x, 1, color);
        x = end;
      }
    }
  });
}
