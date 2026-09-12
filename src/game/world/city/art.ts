import type { Palette } from '@/game/core/palette';
import { GLYPH_WIDTH, drawText, glyphFor, measureText } from '@/game/core/pixel-font';
import { outlineCanvas, paintCanvas, type Painter } from '@/game/core/texture';
import { paintCharacterFrame } from '@/game/entities/art/player-sheet';
import { SWAP_INDEX } from '@/game/entities/palette-swap';

/*
 * Arte pixel de la ciudad, generado por código: carteles, logos y sprites.
 * Excepciones a la paleta, documentadas: los colores de marca de Reclee, Mi Lavadero,
 * TocApp y DistriDonto, y los verdes de la palta de pip (la paleta no tiene verde).
 */

const RECLEE = {
  dot: ['#0D5A96', '#1B84B4', '#31BBB8'],
  left: ['#0D5791', '#1D88B6'],
  right: ['#2DB4BF', '#36CDBC'],
  diamond: ['#1777AF', '#2DB1BB'],
  text: '#003253',
} as const;

const PALTA = { skin: '#2F6B2F', skinLight: '#4E8F3A', flesh: '#C5E07A', pit: '#8A5A34', pitLight: '#A8764A' } as const;

/** Colores de marca de Mi Lavadero (azul del logo y el fondo azul oscuro que pidió Fer). */
const MI_LAVADERO = { blue: '#2F6BF6', navy: '#0D1B3E' } as const;

/** Violeta de la marca TocApp. */
const TOCAPP = { purple: '#7B2FF2' } as const;

/** Colores del logo de DistriDonto. */
const DONTO = { orange: '#E9A06A', slate: '#3F6479' } as const;

const circle = (painter: Painter, cx: number, cy: number, r: number, color: string) => {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) painter.px(x, y, color);
    }
  }
};

function insidePolygon(x: number, y: number, points: readonly (readonly [number, number])[]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i] ?? [0, 0];
    const [xj, yj] = points[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const polygon = (painter: Painter, points: readonly (readonly [number, number])[], color: (x: number, y: number) => string, ox = 0, oy = 0) => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      if (insidePolygon(x + 0.5, y + 0.5, points)) painter.px(ox + x, oy + y, color(x, y));
    }
  }
};

const centeredText = (painter: Painter, text: string, width: number, y: number, color: string, scale = 1) =>
  drawText(painter, text, Math.round((width - measureText(text, 1, scale)) / 2), y, color, 1, scale);

// ── Reclee ──────────────────────────────────────────────────────────────────

/** Ícono de Reclee sobre una placa crema, trazado desde el SVG de la marca a 1 px por unidad. */
export function recleeLogoBoard(p: Palette) {
  const canvas = paintCanvas(48, 48, (painter) => {
    painter.rect(2, 1, 44, 46, p.cream);
    painter.rect(1, 2, 46, 44, p.cream);
    const ox = 4;
    const oy = 6;
    // Círculo (la cabeza)
    for (let y = 1; y <= 18; y++) {
      for (let x = 11; x <= 29; x++) {
        if ((x + 0.5 - 19.9) ** 2 + (y + 0.5 - 9.8) ** 2 <= 7.9 * 7.9) {
          const band = y < 7 ? 0 : y < 12 ? 1 : 2;
          painter.px(ox + x, oy + y, RECLEE.dot[band] ?? RECLEE.dot[0]);
        }
      }
    }
    const leftWing = [
      [0.3, 17.5],
      [6, 14.6],
      [10.2, 17],
      [16.3, 23.1],
      [16.3, 24.5],
      [11.5, 28.1],
    ] as const;
    polygon(painter, leftWing, (x) => (x < 8 ? RECLEE.left[0] : RECLEE.left[1]), ox, oy);
    polygon(painter, leftWing.map(([x, y]) => [39.8 - x, y] as const), (x) => (x < 32 ? RECLEE.right[0] : RECLEE.right[1]), ox, oy);
    polygon(
      painter,
      [
        [19.2, 25.9],
        [20.8, 25.9],
        [24.8, 29.9],
        [24.8, 31.5],
        [22, 34.3],
        [17.9, 34.3],
        [15.1, 31.5],
        [15.1, 29.9],
      ],
      (_x, y) => (y < 30 ? RECLEE.diamond[0] : RECLEE.diamond[1]),
      ox,
      oy,
    );
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** "reclee" en minúsculas, placa de fachada al lado del ícono. */
export function recleeWordmark(p: Palette) {
  const canvas = paintCanvas(84, 24, (painter) => {
    painter.rect(1, 1, 82, 22, p.cream);
    centeredText(painter, 'reclee', 84, 4, RECLEE.text, 2);
    painter.rect(8, 19, 68, 2, RECLEE.dot[2]);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

// ── Lavadero ────────────────────────────────────────────────────────────────

/** Línea de un píxel entre dos puntos. */
function pixelLine(painter: Painter, x0: number, y0: number, x1: number, y1: number, color: string) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) painter.px(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), color);
}

/** El logo de Mi Lavadero sobre azul oscuro: el auto en líneas blancas con el toque azul y "MI LAVADERO". */
export function lavaderoSign(p: Palette) {
  const W = 142;
  const H = 46;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, MI_LAVADERO.navy);
    const line = (x0: number, y0: number, x1: number, y1: number, color: string = p.cream) => pixelLine(painter, x0, y0, x1, y1, color);
    // Silueta del auto: cola, luneta, techo, parabrisas y capó.
    line(24, 21, 40, 16);
    line(40, 16, 58, 8);
    line(58, 8, 86, 7);
    line(86, 7, 102, 14);
    line(102, 14, 120, 16);
    line(120, 16, 122, 20, MI_LAVADERO.blue);
    line(112, 15, 121, 16, MI_LAVADERO.blue);
    line(62, 9, 62, 15);
    line(46, 15, 98, 15);
    line(24, 21, 32, 21);
    line(46, 21, 92, 21);
    line(108, 21, 122, 21);
    for (const cx of [39, 100]) {
      for (let a = 0; a <= 12; a++) {
        const angle = (a / 12) * Math.PI;
        painter.px(cx + Math.round(Math.cos(angle) * 6), 21 - Math.round(Math.sin(angle) * 6), p.cream);
      }
    }
    const x0 = Math.round((W - measureText('MI LAVADERO', 1, 2)) / 2);
    drawText(painter, 'MI', x0, 28, MI_LAVADERO.blue, 1, 2);
    drawText(painter, 'LAVADERO', x0 + measureText('MI ', 1, 2) + 2, 28, p.cream, 1, 2);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Lavador: la vista lateral del personaje con el brazo y la esponja en dos poses. */
export function washerSheet(p: Palette) {
  const sheet = document.createElement('canvas');
  sheet.width = 64;
  sheet.height = 48;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;
  for (const [frame, lift] of [
    [0, 0],
    [1, 5],
  ] as const) {
    const base = paintCharacterFrame(p, 'side', 0);
    const bctx = base.getContext('2d');
    if (!bctx) continue;
    bctx.fillStyle = SWAP_INDEX.skin.base;
    bctx.fillRect(7, 26 - lift, 7, 3);
    bctx.fillStyle = p.amber;
    bctx.fillRect(3, 24 - lift, 5, 5);
    bctx.fillStyle = p.cream;
    bctx.fillRect(2, 21 - lift, 2, 2);
    bctx.fillRect(6, 19 - lift, 2, 2);
    outlineCanvas(base, p.line);
    ctx.drawImage(base, frame * 32, 0);
  }
  return sheet;
}

export function bubbles(p: Palette) {
  const canvas = paintCanvas(48, 16, (painter) => {
    for (const [frame, dots] of [
      [0, [[4, 10, 3], [11, 5, 2]]],
      [1, [[5, 7, 2], [10, 11, 3]]],
      [2, [[3, 4, 2], [9, 8, 3]]],
    ] as const) {
      for (const [x, y, r] of dots) circle(painter, frame * 16 + x, y, r, p.cream);
    }
  });
  outlineCanvas(canvas, p.sky);
  return canvas;
}

// ── pip ─────────────────────────────────────────────────────────────────────

export function palteriaSign(p: Palette) {
  const canvas = paintCanvas(108, 26, (painter) => {
    painter.rect(1, 1, 106, 24, PALTA.skin);
    painter.rect(3, 3, 102, 20, PALTA.skinLight);
    centeredText(painter, 'PALTERÍA', 108, 6, p.cream, 2);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** La palta de pip: carozo, carita y cachetes. */
export function avocadoMascot(p: Palette) {
  const canvas = paintCanvas(36, 44, (painter) => {
    circle(painter, 18, 28, 13, PALTA.skin);
    circle(painter, 18, 14, 9, PALTA.skin);
    circle(painter, 18, 28, 10.5, PALTA.flesh);
    circle(painter, 18, 15, 6.5, PALTA.flesh);
    circle(painter, 18, 31, 6, PALTA.pit);
    circle(painter, 16, 29, 2, PALTA.pitLight);
    painter.rect(13, 16, 2, 3, p.night);
    painter.rect(21, 16, 2, 3, p.night);
    painter.rect(15, 21, 6, 1, p.night);
    painter.px(14, 20, p.night);
    painter.px(21, 20, p.night);
    painter.rect(10, 19, 2, 1, p.coral);
    painter.rect(24, 19, 2, 1, p.coral);
    painter.rect(14, 41, 2, 3, p.night);
    painter.rect(20, 41, 2, 3, p.night);
    // El joystick que tiene en las manos, como en la imagen de pip.
    painter.rect(10, 31, 16, 7, p.cream);
    painter.rect(8, 33, 4, 6, p.sand);
    painter.rect(24, 33, 4, 6, p.sand);
    painter.rect(12, 33, 3, 1, p.night);
    painter.rect(13, 32, 1, 3, p.night);
    painter.px(21, 33, p.pink);
    painter.px(23, 34, p.teal);
    painter.px(21, 35, p.amber);
    circle(painter, 8, 35, 2, PALTA.skin);
    circle(painter, 28, 35, 2, PALTA.skin);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** La racha de pip: siete escalones del verde al coral y el fueguito arriba. */
export function streakBoard(p: Palette) {
  const canvas = paintCanvas(24, 54, (painter) => {
    const colors = [PALTA.skinLight, PALTA.skinLight, p.amber, p.amber, p.orange, p.orange, p.coral];
    colors.forEach((color, i) => {
      const y = 48 - i * 6;
      const x = 6 + Math.round(Math.sin(i * 0.6) * 3);
      painter.rect(x, y, 11, 5, color);
      painter.rect(x + 4, y + 2, 3, 1, p.cream);
    });
    polygon(painter, [[8, 12], [11, 3], [13, 7], [15, 2], [18, 12], [13, 14]], (_x, y) => (y < 6 ? p.amber : y < 10 ? p.orange : p.coral));
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

export function avocadoCrate(p: Palette) {
  const canvas = paintCanvas(26, 22, (painter) => {
    for (const x of [6, 13, 20]) {
      circle(painter, x, 6, 4, PALTA.skin);
      painter.px(x - 1, 4, PALTA.skinLight);
    }
    painter.rect(1, 8, 24, 13, p.orange);
    painter.rect(1, 11, 24, 1, p.peach);
    painter.rect(1, 15, 24, 1, p.peach);
    painter.rect(1, 8, 2, 13, p.coral);
    painter.rect(23, 8, 2, 13, p.coral);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

// ── Joyería y ferretería ────────────────────────────────────────────────────

/** Texto inclinado como una letra manuscrita: cada fila del glifo se corre a la derecha hacia arriba. */
function drawItalic(painter: Painter, text: string, x: number, y: number, color: string, scale: number) {
  let cursor = x;
  for (const ch of text) {
    glyphFor(ch).forEach((row, gy) => {
      const shift = Math.round(((6 - gy) * scale) / 3);
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] === '#') painter.rect(cursor + gx * scale + shift, y + gy * scale, scale, scale, color);
      }
    });
    cursor += (GLYPH_WIDTH + 1) * scale;
  }
}

/** Joyería sustentable de Melisa Guevara: anillo con piedra y una hojita, nombre y rubro. */
export function joyeriaSign(p: Palette) {
  const W = 122;
  const H = 40;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.night);
    painter.rect(3, 3, W - 6, 1, p.amber);
    painter.rect(3, H - 4, W - 6, 1, p.amber);
    for (let a = 0; a < 32; a++) {
      const angle = (a / 32) * Math.PI * 2;
      painter.px(15 + Math.round(Math.cos(angle) * 6), 24 + Math.round(Math.sin(angle) * 6), p.amber);
    }
    polygon(painter, [[11, 16], [15, 11], [19, 16], [15, 20]], (_x, y) => (y < 15 ? p.cream : p.sky));
    polygon(painter, [[21, 32], [25, 27], [27, 29], [23, 33]], () => p.teal);
    drawText(painter, 'JOYERÍA', 32, 8, p.amber, 1, 2);
    drawText(painter, 'MELISA GUEVARA', 32, 26, p.cream);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** El logo de DistriDonto: "Donto" manuscrito en naranja y "DISTRIBUIDORA" debajo, con un martillo. */
export function ferreteriaSign(p: Palette) {
  const W = 136;
  const H = 46;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.cream);
    painter.rect(3, 3, W - 6, H - 6, p.sand);
    painter.rect(4, 4, W - 8, H - 8, p.cream);
    drawItalic(painter, 'Donto', 10, 6, DONTO.orange, 3);
    pixelLine(painter, 14, 29, 96, 27, DONTO.orange);
    drawText(painter, 'DISTRIBUIDORA', 12, 33, DONTO.slate);
    // Martillo
    painter.rect(112, 12, 16, 6, DONTO.slate);
    painter.rect(108, 13, 4, 3, DONTO.slate);
    painter.rect(119, 18, 3, 20, DONTO.orange);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

// ── TocApp ──────────────────────────────────────────────────────────────────

/**
 * El logo de TocApp en su violeta: la estrella con las ondas y "tocapp" en blanco. Dos
 * frames: las ondas se prenden de a una, como una señal.
 */
export function tocappMarquee(p: Palette) {
  const W = 122;
  const H = 40;
  const canvas = paintCanvas(W * 2, H, (painter) => {
    for (const frame of [0, 1]) {
      const ox = frame * W;
      painter.rect(ox + 1, 1, W - 2, H - 2, TOCAPP.purple);
      const cx = ox + 24;
      const cy = 18;
      const points: [number, number][] = [];
      for (let k = 0; k < 10; k++) {
        const angle = -Math.PI / 2 + (k * Math.PI) / 5;
        const r = k % 2 === 0 ? 12 : 5;
        points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
      }
      polygon(painter, points, () => p.cream);
      // Ondas abajo a la izquierda de la estrella, separadas por un filete del violeta.
      const radii = frame === 0 ? [3, 6, 9] : [3, 6];
      for (const r of radii) {
        for (let a = 0; a <= 16; a++) {
          const angle = (a / 16) * (Math.PI / 2);
          painter.px(ox + 11 + Math.round(Math.cos(angle) * r), 32 - Math.round(Math.sin(angle) * r), p.cream);
        }
      }
      const offset: Painter = { ctx: painter.ctx, px: (x, y, c) => painter.px(ox + x, y, c), rect: (x, y, w, h, c) => painter.rect(ox + x, y, w, h, c) };
      drawText(offset, 'tocapp', 44, 13, p.cream, 1, 2);
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

// ── Blue Hour y taller ──────────────────────────────────────────────────────

/**
 * El logo de Blue Hour con letras geométricas de trazo fino: la H se une con una barra a
 * la O, que es un arco. Claro sobre noche, con un brillo celeste corrido un píxel.
 */
export function blueHourSign(p: Palette) {
  const W = 150;
  const H = 34;
  const drawLogo = (painter: Painter, ox: number, oy: number, c: string) => {
    const r = (x: number, y: number, w: number, h: number) => painter.rect(ox + x, oy + y, w, h, c);
    let x = 0;
    // B
    r(x, 0, 2, 16);
    r(x, 0, 7, 2);
    r(x, 7, 8, 2);
    r(x, 14, 8, 2);
    r(x + 7, 2, 2, 5);
    r(x + 8, 9, 2, 5);
    x += 13;
    // L
    r(x, 0, 2, 16);
    r(x, 14, 8, 2);
    x += 12;
    // U
    r(x, 0, 2, 13);
    r(x + 8, 0, 2, 13);
    r(x + 2, 14, 6, 2);
    r(x + 1, 13, 1, 1);
    r(x + 8, 13, 1, 1);
    x += 14;
    // E
    r(x, 0, 2, 16);
    r(x, 0, 9, 2);
    r(x, 7, 7, 2);
    r(x, 14, 9, 2);
    x += 20;
    // H
    r(x, 0, 2, 16);
    r(x + 8, 0, 2, 16);
    r(x, 7, 10, 2);
    x += 13;
    // O: una barra arriba, más ancha, con el arco colgando debajo hasta la base
    r(x, 0, 24, 2);
    const cx = x + 12;
    for (let yy = 2; yy < 16; yy++) {
      for (let xx = x; xx < x + 24; xx++) {
        const dx = xx + 0.5 - cx;
        const dy = Math.min(0, yy + 0.5 - 11);
        const d = Math.hypot(dx, dy);
        if (d > 7 && d <= 9.2) painter.px(ox + xx, oy + yy, c);
      }
    }
    x += 27;
    // U
    r(x, 0, 2, 13);
    r(x + 8, 0, 2, 13);
    r(x + 2, 14, 6, 2);
    r(x + 1, 13, 1, 1);
    r(x + 8, 13, 1, 1);
    x += 14;
    // R
    r(x, 0, 2, 16);
    r(x, 0, 7, 2);
    r(x, 7, 7, 2);
    r(x + 7, 2, 2, 5);
    for (let i = 0; i < 7; i++) r(x + 3 + i, 9 + i, 2, 1);
  };
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.night);
    drawLogo(painter, 12, 10, p.sky);
    drawLogo(painter, 11, 9, p.cream);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

export function cameraIcon(p: Palette) {
  const canvas = paintCanvas(24, 18, (painter) => {
    painter.rect(2, 5, 20, 12, p.night);
    painter.rect(7, 2, 8, 3, p.night);
    circle(painter, 12, 11, 4.5, p.sky);
    circle(painter, 12, 11, 2.5, p.violet);
    painter.px(11, 9, p.cream);
    painter.rect(17, 7, 3, 2, p.amber);
  });
  outlineCanvas(canvas, p.cream);
  return canvas;
}

export function tallerSign(p: Palette) {
  const canvas = paintCanvas(94, 26, (painter) => {
    painter.rect(1, 1, 92, 24, p.line);
    painter.rect(3, 3, 88, 20, p.night);
    drawText(painter, 'TALLER', 7, 6, p.amber, 1, 2);
    drawText(painter, 'IA', 80, 9, p.teal, 1, 1);
  });
  outlineCanvas(canvas, p.cream);
  return canvas;
}

// ── Calle ───────────────────────────────────────────────────────────────────

export function phoneBooth(p: Palette) {
  const canvas = paintCanvas(26, 62, (painter) => {
    painter.rect(3, 6, 20, 4, p.amber);
    painter.rect(4, 10, 18, 50, p.teal);
    painter.rect(6, 12, 14, 6, p.cream);
    painter.rect(10, 13, 6, 4, p.night);
    painter.rect(6, 20, 14, 32, p.panel);
    for (let i = 0; i < 8; i++) painter.px(8 + i, 40 - i, p.sky);
    painter.rect(12, 20, 2, 32, p.teal);
    painter.rect(4, 58, 18, 2, p.line);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

export function newsstand(p: Palette) {
  const canvas = paintCanvas(64, 60, (painter) => {
    painter.rect(2, 1, 60, 10, p.night);
    centeredText(painter, 'DIARIOS', 64, 3, p.amber, 1);
    for (let x = 2; x < 62; x += 8) {
      painter.rect(x, 11, 4, 9, p.pink);
      painter.rect(x + 4, 11, 4, 9, p.cream);
    }
    painter.rect(4, 20, 56, 38, p.teal);
    const mags = [p.pink, p.amber, p.sky, p.coral, p.violet, p.cream];
    mags.forEach((color, i) => {
      painter.rect(7 + i * 9, 24, 7, 10, color);
      painter.rect(7 + i * 9, 36, 7, 10, mags[(i + 2) % mags.length] ?? color);
    });
    painter.rect(4, 48, 56, 10, p.line);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Bandera argentina flameando: tres frames, con una columna libre entre frame y frame. */
export const FLAG_FRAME = { width: 36, height: 28 } as const;

export function argentineFlag(p: Palette) {
  const W = FLAG_FRAME.width;
  const flagW = 34;
  const flagH = 22;
  const pad = 3;
  const canvas = paintCanvas(W * 3, FLAG_FRAME.height, (painter) => {
    for (let frame = 0; frame < 3; frame++) {
      // La ola crece hacia la punta libre; junto al mástil la bandera no se mueve.
      const wave = (x: number) => Math.round(Math.sin(x / 5 + frame * 2.1) * 1.8 * (x / flagW));
      for (let x = 0; x < flagW; x++) {
        for (let y = 0; y < flagH; y++) {
          const color = y < 7 || y >= 15 ? p.sky : p.cream;
          painter.px(frame * W + x, y + pad + wave(x), color);
        }
      }
      const sx = frame * W + 15;
      const sy = 9 + pad + wave(16);
      painter.rect(sx, sy, 4, 4, p.amber);
      painter.px(sx + 1, sy - 1, p.orange);
      painter.px(sx + 2, sy + 4, p.orange);
      painter.px(sx - 1, sy + 2, p.orange);
      painter.px(sx + 4, sy + 1, p.orange);
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => ((BAYER4[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;

/** Humo de la parrilla: tres frames de bocanadas que suben. */
export function smokePuffs(p: Palette) {
  const W = 16;
  const canvas = paintCanvas(W * 3, 22, (painter) => {
    for (let frame = 0; frame < 3; frame++) {
      for (let k = 0; k < 3; k++) {
        const rise = ((frame + k) % 3) * 6;
        circle(painter, frame * W + 5 + ((k * 5 + frame * 2) % 7), 18 - rise, 2.5 + ((frame + k) % 3) * 0.6, k === 0 ? p.cream : p.sand);
      }
    }
  });
  return canvas;
}

/** Cartel del carrito. */
export function choriSign(p: Palette) {
  const text = 'CHORIPÁN';
  const W = measureText(text) + 8;
  const canvas = paintCanvas(W + 2, 13, (painter) => {
    painter.rect(1, 1, W, 11, p.cream);
    drawText(painter, text, 5, 3, p.coral);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Cartel de techo: fondo noche, borde ámbar y texto de neón. */
export function rooftopAd(p: Palette, text: string, index: number) {
  const W = measureText(text) + 14;
  const glow = [p.pink, p.sky, p.amber][index % 3] ?? p.pink;
  const canvas = paintCanvas(W + 2, 24, (painter) => {
    painter.rect(1, 1, W, 22, p.amber);
    painter.rect(3, 3, W - 4, 18, p.night);
    drawText(painter, text, 8, 8, glow);
    for (let x = 5; x < W - 3; x += 4) painter.px(x, 4, p.cream);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Caña de pescar: dos frames con la boya arriba y abajo. La caña sale hacia la izquierda. */
export function fishingRod(p: Palette) {
  const W = 48;
  const canvas = paintCanvas(W * 2, 40, (painter) => {
    for (let frame = 0; frame < 2; frame++) {
      const ox = frame * W;
      for (let i = 0; i <= 36; i++) painter.px(ox + 44 - i, 36 - Math.round(i * 0.9), p.line);
      for (let y = 4; y < 30 + frame; y += 2) painter.px(ox + 8 - Math.floor((y - 4) / 8), y, p.cream);
      painter.rect(ox + 4, 30 + frame * 2, 3, 2, p.pink);
    }
  });
  return canvas;
}

/** Mural de la medianera: atardecer de Vice Aires con el Obelisco, palmeras y el nombre. */
export const MURAL = { width: 192, height: 288 } as const;

export function mural(p: Palette) {
  const { width: W, height: H } = MURAL;
  const bands = [p.night, p.panel, p.violet, p.pink, p.coral, p.orange, p.amber];
  const horizon = 214;
  return paintCanvas(W, H, (painter) => {
    for (let y = 0; y < horizon; y++) {
      const t = (y / horizon) * (bands.length - 1);
      const i = Math.floor(t);
      for (let x = 0; x < W; x++) {
        const color = t - i > bayer(x, y) ? bands[i + 1] : bands[i];
        painter.px(x, y, color ?? p.amber);
      }
    }
    // Sol retro con franjas.
    for (let y = 120; y < horizon; y++) {
      for (let x = 46; x < 146; x++) {
        const d = Math.hypot(x + 0.5 - 96, y + 0.5 - 168);
        if (d > 48) continue;
        if (y > 170 && (y - 170) % 9 < 1 + Math.floor((y - 170) / 12)) continue;
        painter.px(x, y, y < 150 ? p.cream : p.amber);
      }
    }
    // Mar.
    painter.rect(0, horizon, W, H - horizon, p.teal);
    for (let y = horizon + 6; y < H; y += 9) {
      for (let x = (y * 7) % 13; x < W; x += 26) painter.rect(x, y, 10, 1, p.sky);
    }
    // Obelisco.
    for (let y = 58; y < horizon; y++) {
      const half = 3 + Math.round(((y - 58) / (horizon - 58)) * 5);
      painter.rect(96 - half, y, half * 2, 1, p.night);
    }
    for (let y = 44; y < 58; y++) painter.rect(96 - Math.round((y - 44) / 4.5), y, Math.round((y - 44) / 2.25) + 1, 1, p.night);
    // Palmeras a los costados.
    for (const [base, lean] of [
      [24, 1],
      [168, -1],
    ] as const) {
      for (let y = 100; y < horizon; y++) painter.rect(base + Math.round(((horizon - y) / 40) ** 2 * lean * 3), y, 4, 1, p.night);
      const topX = base + lean * 30;
      for (let a = 0; a < 7; a++) {
        const angle = Math.PI * (0.05 + a * 0.15);
        for (let r = 0; r < 26; r++) {
          const droop = (r / 26) ** 2 * 10;
          painter.rect(topX + Math.round(Math.cos(angle) * r * (a < 3.5 ? 1 : 1)), 100 - Math.round(Math.sin(angle) * r * 0.7) + Math.round(droop), 2, 2, p.night);
        }
      }
    }
    // Nombre arriba.
    const text = 'VICE AIRES';
    const tx = Math.round((W - measureText(text, 1, 2)) / 2);
    drawText(painter, text, tx + 2, 18, p.pink, 1, 2);
    drawText(painter, text, tx, 16, p.cream, 1, 2);
    // Marco.
    painter.rect(0, 0, W, 3, p.cream);
    painter.rect(0, H - 3, W, 3, p.cream);
    painter.rect(0, 0, 3, H, p.cream);
    painter.rect(W - 3, 0, 3, H, p.cream);
  });
}

/** Paraguas abierto visto de costado: cúpula con gajos y el mango. */
export function umbrella(p: Palette, canopy: string, trim: string) {
  const canvas = paintCanvas(28, 14, (painter) => {
    for (let y = 1; y <= 7; y++) {
      const half = Math.round(Math.sqrt(1 - ((7.5 - y) / 7) ** 2) * 12);
      painter.rect(14 - half, y, half * 2, 1, (y + Math.floor((14 - half) / 4)) % 5 === 0 ? trim : canopy);
    }
    for (let x = 3; x < 25; x += 6) painter.rect(x, 7, 3, 1, trim);
    painter.rect(13, 1, 1, 7, trim);
    painter.rect(13, 8, 1, 5, p.line);
    painter.px(12, 12, p.line);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Tabla de skate vista de costado, con ruedas. */
export function skateboard(p: Palette) {
  const canvas = paintCanvas(22, 6, (painter) => {
    painter.rect(2, 1, 18, 2, p.pink);
    painter.px(1, 0, p.pink);
    painter.px(20, 0, p.pink);
    painter.rect(4, 3, 2, 2, p.cream);
    painter.rect(16, 3, 2, 2, p.cream);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Globo de diálogo con dos renglones por página; cada página es un frame con su propio contorno. */
export function speechBubble(p: Palette, pages: readonly (readonly string[])[]) {
  const lineWidth = Math.max(...pages.flat().map((text) => measureText(text)));
  const W = lineWidth + 12;
  const bodyHeight = 25;
  const H = bodyHeight + 6;
  const canvas = paintCanvas(W * pages.length, H, (painter) => {
    pages.forEach((lines, page) => {
      const ox = page * W;
      painter.rect(ox + 2, 1, W - 4, bodyHeight, p.cream);
      painter.rect(ox + 1, 2, W - 2, bodyHeight - 2, p.cream);
      const mid = ox + Math.floor(W / 2);
      painter.rect(mid - 2, bodyHeight + 1, 5, 2, p.cream);
      painter.rect(mid - 1, bodyHeight + 3, 3, 1, p.cream);
      painter.px(mid, bodyHeight + 4, p.cream);
      lines.forEach((text, line) => drawText(painter, text, ox + Math.round((W - measureText(text)) / 2), 5 + line * 10, p.night));
    });
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Flamenco parado en un semáforo: dos frames (apoya una pata o las dos). */
export function flamingo(p: Palette) {
  const W = 22;
  const canvas = paintCanvas(W * 2, 36, (painter) => {
    for (const frame of [0, 1]) {
      const ox = frame * W;
      const at = (x: number, y: number, c: string) => painter.px(ox + x, y, c);
      for (let y = 9; y <= 15; y++) {
        for (let x = 4; x <= 15; x++) {
          if (((x + 0.5 - 9.5) / 6) ** 2 + ((y + 0.5 - 12) / 3.5) ** 2 <= 1) at(x, y, y < 11 ? p.coral : p.pink);
        }
      }
      for (const [x, y] of [
        [14, 9], [15, 8], [15, 7], [14, 6], [14, 5], [15, 4], [16, 3],
      ] as const) {
        at(x, y, p.pink);
      }
      painter.rect(ox + 15, 1, 3, 3, p.pink);
      at(18, 2, p.cream);
      at(19, 3, p.night);
      at(16, 2, p.night);
      painter.rect(ox + 9, 16, 1, 19, p.coral);
      if (frame === 0) {
        painter.rect(ox + 11, 16, 1, 19, p.coral);
      } else {
        painter.rect(ox + 11, 16, 1, 6, p.coral);
        painter.rect(ox + 11, 22, 3, 1, p.coral);
      }
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}
