import type { Palette } from '@/game/core/palette';
import { drawText, measureText } from '@/game/core/pixel-font';
import { outlineCanvas, paintCanvas, type Painter } from '@/game/core/texture';
import { paintCharacterFrame } from '@/game/entities/art/player-sheet';
import { SWAP_INDEX } from '@/game/entities/palette-swap';
import { paintPixelArt, type PixelArt } from './pixel-art';
import type { Sticker } from './stickers';
import { BLUE_HOUR_LOGO, DONTO_LOGO, MI_LAVADERO_LOGO, PIP_MASCOT } from './pixel-art.generated';

/*
 * Arte pixel de la ciudad, generado por código: carteles, logos y sprites.
 * Excepciones a la paleta, documentadas: los colores de marca de Reclee, Mi Lavadero,
 * y DistriDonto, y los verdes de la palta de pip (la paleta no tiene verde).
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

/**
 * Placa con un logo convertido de la imagen real (pixel-art.generated.ts). Con `background`
 * nulo no hay placa: queda el dibujo con su contorno.
 */
function logoPlate(p: Palette, art: PixelArt, background: string | null, padX: number, padY: number, extra?: (painter: Painter) => void) {
  const logo = paintPixelArt(art, p);
  const W = art.width + padX * 2 + 2;
  const H = art.height + padY * 2 + 2;
  const canvas = paintCanvas(W, H, (painter) => {
    if (background) painter.rect(1, 1, W - 2, H - 2, background);
    painter.ctx.drawImage(logo, padX + 1, padY + 1);
    extra?.(painter);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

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

/** El logo de Mi Lavadero, convertido de la imagen de la marca, sobre azul oscuro. */
export function lavaderoSign(p: Palette) {
  return logoPlate(p, MI_LAVADERO_LOGO, MI_LAVADERO.navy, 6, 5);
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

/** Cartel verde con el nombre del proyecto (Fer no quería que dijera "Paltería"). */
export function palteriaSign(p: Palette) {
  // En mayúsculas: la "p" minúscula de la fuente pixel no tiene cola y se leía "PiP".
  const W = measureText('PIP', 1, 2) + 28;
  const canvas = paintCanvas(W, 26, (painter) => {
    painter.rect(1, 1, W - 2, 24, PALTA.skin);
    painter.rect(3, 3, W - 6, 20, PALTA.skinLight);
    centeredText(painter, 'PIP', W, 6, p.cream, 2);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** La palta de pip con el joystick y la racha con el fueguito, convertida de la imagen del proyecto. */
export function pipMascot(p: Palette) {
  return logoPlate(p, PIP_MASCOT, null, 0, 0);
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

// ── Club de Sospechosos y ferretería ────────────────────────────────────────

/** Club de Sospechosos: una lupa, el nombre en dos líneas y filetes ámbar, como un cartel de noche. */
export function clubSign(p: Palette) {
  const W = 122;
  const H = 40;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.night);
    painter.rect(3, 3, W - 6, 1, p.amber);
    painter.rect(3, H - 4, W - 6, 1, p.amber);
    circle(painter, 14, 18, 5, p.sky);
    painter.px(12, 16, p.cream);
    painter.px(13, 15, p.cream);
    for (let a = 0; a < 32; a++) {
      const angle = (a / 32) * Math.PI * 2;
      painter.px(14 + Math.round(Math.cos(angle) * 6), 18 + Math.round(Math.sin(angle) * 6), p.amber);
    }
    for (let i = 0; i < 7; i++) painter.rect(18 + i, 22 + i, 2, 2, p.amber);
    drawText(painter, 'CLUB DE', 32, 8, p.amber, 1, 2);
    drawText(painter, 'SOSPECHOSOS', 32, 26, p.cream);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/**
 * El logo de DistriDonto: "Donto" manuscrito convertido de la imagen de la marca, y
 * "DISTRIBUIDORA" con la fuente pixel en el mismo lugar que en el original.
 */
export function ferreteriaSign(p: Palette) {
  const padX = 7;
  const padY = 5;
  return logoPlate(p, DONTO_LOGO, p.cream, padX, padY, (painter) => {
    const label = 'DISTRIBUIDORA';
    const right = padX + 1 + Math.round(DONTO_LOGO.width * 0.96);
    drawText(painter, label, right - measureText(label), padY + 1 + Math.round(DONTO_LOGO.height * 0.74), DONTO.orange);
  });
}

// ── Odex Motor ──────────────────────────────────────────────────────────────

/** Marquesina de Odex Motor, la agencia de autos usados: un auto y el nombre en dos líneas. */
export function odexMarquee(p: Palette) {
  const W = 98;
  const H = 40;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.night);
    painter.rect(3, 3, W - 6, 1, p.pink);
    painter.rect(3, H - 4, W - 6, 1, p.pink);
    // El auto, de perfil: techo, carrocería, ventanilla y ruedas.
    painter.rect(9, 14, 12, 6, p.coral);
    painter.rect(11, 15, 4, 4, p.sky);
    painter.rect(16, 15, 4, 4, p.sky);
    painter.rect(5, 20, 22, 6, p.coral);
    painter.rect(5, 22, 22, 1, p.amber);
    circle(painter, 10, 26, 3, p.line);
    circle(painter, 22, 26, 3, p.line);
    painter.px(10, 26, p.cream);
    painter.px(22, 26, p.cream);
    drawText(painter, 'ODEX', 34, 6, p.pink, 1, 2);
    drawText(painter, 'MOTOR', 34, 22, p.cream, 1, 2);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

// ── Blue Hour y taller ──────────────────────────────────────────────────────

/** El logo de Blue Hour, convertido de la imagen de la marca: letras finas y la O en arco, claro sobre noche. */
export function blueHourSign(p: Palette) {
  return logoPlate(p, BLUE_HOUR_LOGO, p.night, 8, 6);
}

// ── Figuritas y subte ───────────────────────────────────────────────────────

/** Tamaño en pantalla de cada frame de la figurita tirada en el piso. */
export const STICKER_CARD = { width: 14, height: 11 } as const;

/**
 * Figurita tirada en el piso, ya dibujada como se ve desde la cámara: una carta chica,
 * achatada y torcida (cada dos filas se corre un píxel hacia `lean`), borde crema, el
 * color de la tecnología y una marca con su tinta. Dos frames: un brillo que cambia de esquina.
 */
export function stickerCard(p: Palette, sticker: Sticker, lean: 1 | -1) {
  const { width: W, height: H } = STICKER_CARD;
  const CARD_W = 8;
  const CARD_H = 7;
  const canvas = paintCanvas(W * 2, H, (painter) => {
    for (const frame of [0, 1]) {
      const ox = frame * W;
      const shiftAt = (row: number) => Math.floor(row / 2) * lean;
      const left = (row: number) => ox + 3 - (lean < 0 ? shiftAt(CARD_H - 1) : 0) + shiftAt(row);
      for (let row = 0; row < CARD_H; row++) {
        const y = 2 + row;
        const x = left(row);
        const edge = row === 0 || row === CARD_H - 1;
        painter.rect(x, y, CARD_W, 1, edge ? p.cream : p[sticker.color]);
        if (!edge) {
          painter.px(x, y, p.cream);
          painter.px(x + CARD_W - 1, y, p.cream);
        }
      }
      // Marca de la tecnología: una rayita con su tinta en el medio de la carta.
      painter.rect(left(3) + 2, 5, 4, 1, p[sticker.ink]);
      painter.rect(left(4) + 3, 6, 2, 1, p[sticker.ink]);
      const [sx, sy] = frame === 0 ? [left(0) + CARD_W, 1] : [left(CARD_H - 1) - 1, 2 + CARD_H];
      painter.px(sx, sy, p.amber);
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Cartel de la boca de subte: "SUBTE" y los círculos de las líneas B, C y D. */
export function subteSign(p: Palette) {
  const W = 40;
  const H = 22;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.night);
    painter.rect(2, 2, W - 4, 1, p.cream);
    centeredText(painter, 'SUBTE', W, 5, p.cream);
    ([
      [11, p.coral],
      [20, p.sky],
      [29, p.teal],
    ] as const).forEach(([x, color]) => circle(painter, x, 16, 2.6, color));
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/**
 * Avión de pasajeros visto de costado. Cuatro frames: mirando a la derecha con las luces
 * prendidas y apagadas, y lo mismo mirando a la izquierda.
 */
export function airplane(p: Palette) {
  const W = 60;
  const H = 22;
  const right = paintCanvas(W * 2, H, (painter) => {
    for (const frame of [0, 1]) {
      const ox = frame * W;
      const r = (x: number, y: number, w: number, h: number, c: string) => painter.rect(ox + x, y, w, h, c);
      // Deriva, alas y fuselaje.
      r(6, 2, 7, 8, p.teal);
      r(5, 3, 2, 7, p.teal);
      r(26, 5, 12, 2, p.sand);
      r(20, 15, 16, 3, p.sand);
      r(6, 9, 46, 6, p.cream);
      r(52, 10, 3, 4, p.cream);
      r(55, 11, 2, 2, p.cream);
      r(8, 12, 44, 1, p.coral);
      for (let x = 16; x < 48; x += 3) r(x, 10, 2, 1, p.sky);
      r(50, 10, 2, 1, p.night);
      r(8, 14, 44, 1, p.sand);
      if (frame === 0) {
        r(24, 17, 2, 1, p.pink);
        r(5, 2, 1, 1, p.cream);
      }
    }
  });
  const canvas = paintCanvas(W * 4, H, (painter) => {
    painter.ctx.drawImage(right, 0, 0);
    painter.ctx.save();
    painter.ctx.translate(W * 4, 0);
    painter.ctx.scale(-1, 1);
    // Espejado: los frames de la izquierda quedan en las columnas 2 y 3.
    painter.ctx.drawImage(right, W, 0, W, H, 0, 0, W, H);
    painter.ctx.drawImage(right, 0, 0, W, H, W, 0, W, H);
    painter.ctx.restore();
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Cartel de neón del kiosco que no cierra nunca. */
export function kioscoSign(p: Palette) {
  const W = 58;
  const H = 28;
  const canvas = paintCanvas(W, H, (painter) => {
    painter.rect(1, 1, W - 2, H - 2, p.night);
    painter.rect(3, 3, W - 6, 1, p.pink);
    painter.rect(3, H - 4, W - 6, 1, p.pink);
    centeredText(painter, 'KIOSCO', W, 7, p.amber);
    centeredText(painter, '24 HS', W, 16, p.pink);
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

/** El ¡PUM! de una piña: una estrella de impacto, dos frames (se abre y se apaga). */
export function punchSpark(p: Palette) {
  const S = 18;
  const canvas = paintCanvas(S * 2, S, (painter) => {
    for (const frame of [0, 1]) {
      const ox = frame * S;
      const c = S / 2;
      const reach = frame === 0 ? 8 : 6;
      // Rayos en cruz y en diagonal; el centro claro.
      painter.rect(ox + c - 1, c - reach, 2, reach * 2, p.amber);
      painter.rect(ox + c - reach, c - 1, reach * 2, 2, p.amber);
      for (let i = 2; i < reach - 1; i++) {
        for (const [dx, dy] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const) {
          painter.px(ox + c + dx * i - (dx < 0 ? 1 : 0), c + dy * i - (dy < 0 ? 1 : 0), frame === 0 ? p.orange : p.amber);
        }
      }
      painter.rect(ox + c - 2, c - 2, 4, 4, p.cream);
    }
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

// ── Modo Martín ──────────────────────────────────────────────────────────────

/** Medidas de cada frame de las armas en la mano. */
export const WEAPON_FRAME = { width: 24, height: 12 } as const;

/**
 * Armas en la mano, vistas de costado: pistola, AK y bazuca, cada una apuntando a la
 * izquierda y a la derecha (seis frames en ese orden).
 */
export function weaponSheet(p: Palette) {
  const { width: W, height: H } = WEAPON_FRAME;
  const left: ((painter: Painter, ox: number) => void)[] = [
    // Pistola: corredera, cañón y culata.
    ({ rect }, ox) => {
      rect(ox + 8, 4, 9, 3, p.night);
      rect(ox + 8, 4, 9, 1, p.line);
      rect(ox + 14, 7, 3, 4, p.night);
      rect(ox + 13, 7, 1, 2, p.line);
    },
    // AK: cañón largo, cuerpo, cargador curvo y culata de madera.
    ({ rect, px }, ox) => {
      rect(ox + 1, 4, 6, 1, p.night);
      rect(ox + 7, 3, 9, 3, p.night);
      rect(ox + 5, 3, 3, 2, p.orange);
      rect(ox + 16, 4, 6, 3, p.orange);
      rect(ox + 16, 4, 6, 1, p.amber);
      rect(ox + 10, 6, 2, 2, p.night);
      rect(ox + 9, 8, 2, 2, p.night);
      px(ox + 8, 10, p.night);
      rect(ox + 14, 6, 2, 3, p.night);
    },
    // Bazuca: tubo grueso con la boca abierta y la mira.
    ({ rect }, ox) => {
      rect(ox + 1, 3, 22, 5, p.teal);
      rect(ox + 1, 3, 22, 1, p.sky);
      rect(ox + 1, 7, 22, 1, p.line);
      rect(ox + 0, 2, 2, 7, p.night);
      rect(ox + 21, 2, 2, 7, p.night);
      rect(ox + 9, 1, 3, 2, p.night);
      rect(ox + 12, 8, 2, 3, p.night);
    },
  ];
  const canvas = paintCanvas(W * left.length * 2, H, (painter) => {
    left.forEach((draw, i) => draw(painter, i * 2 * W));
  });
  // El frame que apunta a la derecha es el espejo del que apunta a la izquierda.
  const ctx = canvas.getContext('2d');
  if (ctx) {
    left.forEach((_, i) => {
      ctx.save();
      ctx.translate((i * 2 + 2) * W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(canvas, i * 2 * W, 0, W, H, 0, 0, W, H);
      ctx.restore();
    });
  }
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Cohete de la bazuca: dos frames, volando a la izquierda y a la derecha. */
export function rocket(p: Palette) {
  const W = 14;
  const H = 7;
  const canvas = paintCanvas(W * 2, H, ({ rect, px }) => {
    for (const [ox, dir] of [
      [0, -1],
      [W, 1],
    ] as const) {
      const nose = dir < 0 ? ox + 1 : ox + W - 4;
      const tail = dir < 0 ? ox + W - 4 : ox + 1;
      rect(ox + 3, 2, W - 6, 3, p.cream);
      rect(nose, 2, 3, 3, p.pink);
      rect(tail, 1, 3, 5, p.orange);
      px(dir < 0 ? ox + W - 1 : ox, 3, p.amber);
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Medidas de cada frame de la explosión. */
export const EXPLOSION_FRAME = { width: 44, height: 44 } as const;

/** Explosión de dibujito en cuatro frames: el destello, la bola de fuego, fuego con humo y el humo. */
export function explosion(p: Palette) {
  const { width: W, height: H } = EXPLOSION_FRAME;
  const canvas = paintCanvas(W * 4, H, ({ px }) => {
    const blobs = [
      [0, 0, 1],
      [-6, 4, 0.7],
      [7, 3, 0.75],
      [-3, -7, 0.65],
      [6, -6, 0.6],
    ] as const;
    for (let frame = 0; frame < 4; frame++) {
      const ox = frame * W;
      const grow = [0.55, 0.85, 1, 1.05][frame] ?? 1;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let best = 0;
          for (const [bx, by, r] of blobs) {
            const d = Math.hypot(x + 0.5 - W / 2 - bx * grow, y + 0.5 - H / 2 - by * grow) / (r * 18 * grow);
            best = Math.max(best, 1 - d);
          }
          if (best <= 0) continue;
          // Del borde al centro: humo, naranja, ámbar y crema; con el tiempo gana el humo.
          // Las dos primeras son puro fuego; después el borde se vuelve humo y al final todo.
          const fire = best - frame * 0.18;
          const smoke = frame === 3 || (frame === 2 && fire < 0.12);
          const color = smoke ? ((x + y) % 2 === 0 ? p.line : p.panel) : fire < 0.25 ? p.orange : fire < 0.5 ? p.amber : p.cream;
          if (frame === 3 && best < 0.25 && (x + y) % 2 === 0) continue;
          px(ox + x, y, color);
        }
      }
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/** Nube de humo del que desaparece: tres frames que se abren y se deshacen. */
export function poof(p: Palette) {
  const S = 26;
  const canvas = paintCanvas(S * 3, S, ({ px }) => {
    for (let frame = 0; frame < 3; frame++) {
      const ox = frame * S;
      const r = 6 + frame * 3;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const d = Math.min(
            Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2 - 2),
            Math.hypot(x + 0.5 - S / 2 - r * 0.55, y + 0.5 - S / 2 + 2),
            Math.hypot(x + 0.5 - S / 2 + r * 0.55, y + 0.5 - S / 2 + 1),
          );
          if (d > r * 0.7) continue;
          if (frame === 2 && (x * 3 + y) % 3 === 0) continue;
          px(ox + x, y, d < r * 0.35 ? p.cream : p.sand);
        }
      }
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}
