import type { Palette } from '@/game/core/palette';
import { paintCanvas, type Painter } from '@/game/core/texture';

/*
 * Mural de Messi en pixel art, homenaje al que está sobre la 9 de Julio: el capitán
 * con el puño en alto, la camiseta a bastones celestes y blancos, la cinta de capitán
 * y el cielo celeste. Sin logos de marcas ni firma. Todo con tokens de la paleta.
 */

export const MESSI_MURAL = { width: 208, height: 448 } as const;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => ((BAYER4[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;

function ellipse(painter: Painter, cx: number, cy: number, rx: number, ry: number, color: (x: number, y: number) => string | null) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 > 1) continue;
      const c = color(x, y);
      if (c) painter.px(x, y, c);
    }
  }
}

function quad(painter: Painter, points: readonly (readonly [number, number])[], color: (x: number, y: number) => string | null) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i] ?? [0, 0];
        const [xj, yj] = points[j] ?? [0, 0];
        if (yi > y + 0.5 !== yj > y + 0.5 && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) continue;
      const c = color(x, y);
      if (c) painter.px(x, y, c);
    }
  }
}

export function messiMural(p: Palette) {
  const { width: W, height: H } = MESSI_MURAL;
  return paintCanvas(W, H, (painter) => {
    const { rect, px } = painter;

    // Cielo: azul noche arriba, celeste abajo, tramado entre bandas; algunas estrellas.
    const bands = [p.night, p.panel, p.violet, p.sky, p.sky];
    for (let y = 0; y < H; y++) {
      const t = (y / H) * (bands.length - 1);
      const i = Math.floor(t);
      for (let x = 0; x < W; x++) px(x, y, (t - i > bayer(x, y) ? bands[i + 1] : bands[i]) ?? p.sky);
    }
    for (const [x, y] of [
      [120, 18],
      [150, 40],
      [180, 22],
      [96, 52],
      [170, 70],
      [24, 30],
    ] as const) {
      px(x, y, p.cream);
      px(x + 1, y, p.cream);
    }

    // Camiseta: hombros anchos, bastones celestes sobre blanco, sombra a la derecha.
    const jersey = (x: number, y: number) => {
      const stripe = Math.floor((x - 18) / 26) % 2 === 1;
      const shade = x > 168 || (y > 400 && x > 150);
      if (stripe) return shade ? p.violet : p.sky;
      return shade ? p.sand : p.cream;
    };
    quad(painter, [[18, 262], [96, 214], [156, 214], [208, 250], [208, 448], [10, 448]], jersey);
    // Cuello en V
    quad(painter, [[100, 214], [152, 214], [126, 246]], () => p.night);
    quad(painter, [[106, 214], [146, 214], [126, 238]], () => p.peach);
    // Escudo con tres estrellas y la cinta de capitán en el otro brazo.
    rect(160, 280, 16, 18, p.night);
    rect(162, 282, 12, 7, p.sky);
    rect(162, 289, 12, 7, p.cream);
    for (const x of [161, 167, 173]) {
      px(x, 275, p.amber);
      px(x + 1, 276, p.amber);
    }
    quad(painter, [[176, 392], [208, 380], [208, 416], [180, 428]], () => p.teal);
    rect(184, 402, 20, 2, p.cream);

    // Brazo levantado: manga, antebrazo tatuado y el puño arriba a la izquierda.
    quad(painter, [[18, 262], [66, 226], [92, 262], [44, 300]], jersey);
    quad(painter, [[30, 250], [58, 250], [70, 100], [42, 96]], (x, y) => {
      const tattoo = (x * 3 + y) % 11 < 3 || (x + y * 2) % 17 === 0;
      if (tattoo && y > 110 && y < 240) return p.line;
      return x > 60 ? p.orange : p.peach;
    });
    ellipse(painter, 54, 74, 22, 28, (x) => (x > 66 ? p.orange : p.peach));
    for (const y of [62, 72, 82]) rect(38, y, 30, 1, p.orange);
    rect(40, 52, 26, 3, p.coral);

    // Cuello y cabeza.
    rect(108, 186, 38, 34, p.peach);
    rect(134, 186, 12, 34, p.orange);
    ellipse(painter, 126, 150, 32, 42, (x, y) => (x > 140 && y > 130 ? p.orange : p.peach));
    // Oreja
    ellipse(painter, 94, 152, 6, 10, () => p.orange);
    // Pelo peinado hacia atrás
    ellipse(painter, 124, 118, 34, 22, (_x, y) => (y < 128 ? p.line : null));
    ellipse(painter, 122, 110, 30, 14, (x) => (x % 5 === 0 ? p.night : p.line));
    // Cejas, ojos y nariz
    rect(106, 138, 14, 3, p.line);
    rect(134, 138, 14, 3, p.line);
    rect(110, 146, 8, 4, p.night);
    rect(136, 146, 8, 4, p.night);
    px(112, 147, p.cream);
    px(138, 147, p.cream);
    rect(125, 150, 3, 16, p.orange);
    rect(121, 166, 10, 3, p.orange);
    // Barba y bigote
    ellipse(painter, 126, 182, 30, 20, (_x, y) => (y > 170 ? p.line : null));
    rect(108, 170, 36, 5, p.line);
    rect(116, 180, 20, 3, p.coral);
    for (let y = 172; y < 200; y += 3) px(108 + ((y * 7) % 34), y, p.night);

    // Base del mural, como el zócalo naranja del original.
    rect(0, H - 14, W, 14, p.orange);
    rect(0, H - 14, W, 2, p.coral);
  });
}
