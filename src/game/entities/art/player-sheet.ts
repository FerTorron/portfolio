import type { Palette } from '@/game/core/palette';
import { outlineCanvas, paintCanvas, type Painter } from '@/game/core/texture';
import { SWAP_INDEX } from '../palette-swap';

/*
 * Spritesheet provisorio del jugador, generado por código. Filas: abajo, izquierda,
 * derecha, arriba. Columnas: quieto y 4 frames de caminata. Piel, remera y pelo
 * usan colores índice (ver palette-swap.ts). Se puede reemplazar por un PNG
 * dibujado a mano con el mismo layout.
 */

export const FRAME_WIDTH = 32;
export const FRAME_HEIGHT = 48;
export const FACINGS = ['down', 'left', 'right', 'up'] as const;
export type Facing = (typeof FACINGS)[number];
export const WALK_FRAMES = 4;
export const SHEET_COLUMNS = 1 + WALK_FRAMES;

export type View = 'front' | 'back' | 'side';

// Cabezas de 16×16. H/h pelo, S/s piel, E ojos. La vista lateral mira a la izquierda.
export const HEADS: Record<View, readonly string[]> = {
  front: [
    '....HHHHHHHH....',
    '..HHHHHHHHHHHH..',
    '.HHHHHHHHHHHHHh.',
    '.HHHHHHHHHHHHhh.',
    'HHHHHHHHHHHHHhhh',
    'HHHHSHHHHHHSHhhh',
    'HHSSSSSSSSSSSShh',
    'HhSSSSSSSSSSSShh',
    'HhSSESSSSSSESShh',
    'hhSSESSSSSSESShh',
    'hsSSSSSSSSSSSSsh',
    '.sSSSSSSSSSSSSs.',
    '.sSSSSSSSSSSSss.',
    '..sSSSSSSSSSss..',
    '...ssSSSSSSss...',
    '.....ssssss.....',
  ],
  back: [
    '....HHHHHHHH....',
    '..HHHHHHHHHHHH..',
    '.HHHHHHHHHHHHHh.',
    '.HHHHHHHHHHHHhh.',
    'HHHHHHHHHHHHHhhh',
    'HHHHHHHHHHHHHhhh',
    'HHHHHHHHHHHHhhhh',
    'HhHHHHHHHHHHhhhh',
    'HhHHHHHHHHHhhhhh',
    'hhHHHHHHHHHhhhhh',
    'shhHHHHHHHhhhhhs',
    '.shhhHHHHhhhhhs.',
    '.sshhhhhhhhhhss.',
    '..sshhhhhhhhss..',
    '...ssSSSSSSss...',
    '.....ssssss.....',
  ],
  side: [
    '....HHHHHHHH....',
    '..HHHHHHHHHHHH..',
    '.HHHHHHHHHHHHHh.',
    '.HHHHHHHHHHHHhh.',
    'HHHHHHHHHHHHHhhh',
    'SHHHHHHHHHHHHhhh',
    'SSSSSSHHHHHHhhhh',
    'SSSSSSSHHHHHhhhh',
    'SESSSSSsHHHhhhhh',
    'SESSSSSssHHhhhhh',
    'SSSSSSSssHhhhhh.',
    'SSSSSSSsshhhhhh.',
    '.SSSSSSssshhhh..',
    '..sSSSSsssshh...',
    '...ssSSsss......',
    '.....ssss.......',
  ],
};

interface Colors {
  skin: string;
  skinShade: string;
  shirt: string;
  shirtShade: string;
  hair: string;
  hairShade: string;
  pants: string;
  pantsShade: string;
  shoe: string;
  shoeShade: string;
  eye: string;
}

function colorsFor(p: Palette): Colors {
  return {
    skin: SWAP_INDEX.skin.base,
    skinShade: SWAP_INDEX.skin.shade,
    shirt: SWAP_INDEX.shirt.base,
    shirtShade: SWAP_INDEX.shirt.shade,
    hair: SWAP_INDEX.hair.base,
    hairShade: SWAP_INDEX.hair.shade,
    pants: p.violet,
    pantsShade: p.line,
    shoe: p.cream,
    shoeShade: p.peach,
    eye: p.night,
  };
}

function paintGrid(painter: Painter, grid: readonly string[], ox: number, oy: number, c: Colors) {
  const map: Record<string, string> = { H: c.hair, h: c.hairShade, S: c.skin, s: c.skinShade, E: c.eye };
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === undefined || ch === '.') continue;
      const color = map[ch];
      if (!color) throw new Error(`Carácter de sprite desconocido: "${ch}"`);
      painter.px(ox + x, oy + y, color);
    }
  });
}

/**
 * Fase de la caminata: -1 quieto; 0 pie cercano adelante; 1 pies juntos;
 * 2 pie cercano atrás; 3 pies juntos. En los pasos con pies juntos el cuerpo sube 1 px.
 */
export function paintCharacterFrame(p: Palette, view: View, column: number) {
  const c = colorsFor(p);
  const phase = column === 0 ? -1 : (column - 1) % WALK_FRAMES;
  const bob = phase === 1 || phase === 3 ? -1 : 0;

  const canvas = paintCanvas(FRAME_WIDTH, FRAME_HEIGHT, (painter) => {
    const { rect } = painter;

    if (view === 'side') {
      // Pierna lejana (en sombra) y después la cercana.
      const stride = phase === 0 ? -3 : phase === 2 ? 3 : 0;
      rect(15, 33, 4, 5, c.pantsShade);
      rect(16 - stride, 38, 4, 6, c.pantsShade);
      rect(15 - stride, 44, 5, 3, c.shoeShade);
      rect(13, 33, 4, 5, c.pants);
      rect(13 + stride, 38, 4, 6, c.pants);
      rect(11 + stride, 44, 6, 2, c.shoe);
      rect(11 + stride, 46, 6, 1, c.shoeShade);

      rect(15, 18 + bob, 4, 2, c.skinShade); // cuello
      rect(12, 20 + bob, 8, 13, c.shirt);
      rect(18, 20 + bob, 2, 13, c.shirtShade);
      rect(12, 33 + bob, 8, 1, c.pantsShade); // cintura

      // Brazo cercano: se balancea al revés que la pierna cercana.
      const swing = phase === 0 ? 2 : phase === 2 ? -2 : 0;
      rect(14, 21 + bob, 4, 4, c.shirtShade);
      rect(14 + swing, 25 + bob, 4, 6, c.skin);
      rect(17 + swing, 25 + bob, 1, 6, c.skinShade);
      rect(14 + swing, 31 + bob, 4, 2, c.skinShade);

      paintGrid(painter, HEADS.side, 8, 3 + bob, c);
      return;
    }

    // Vista de frente o de espaldas: la pierna que da el paso levanta el pie 2 px.
    const leftUp = phase === 0 ? 2 : 0;
    const rightUp = phase === 2 ? 2 : 0;
    rect(12, 33, 4, 11 - leftUp, c.pants);
    rect(15, 33, 1, 11 - leftUp, c.pantsShade);
    rect(16, 33, 4, 11 - rightUp, c.pants);
    rect(19, 33, 1, 11 - rightUp, c.pantsShade);
    rect(11, 44 - leftUp, 5, 2, c.shoe);
    rect(11, 46 - leftUp, 5, 1, c.shoeShade);
    rect(16, 44 - rightUp, 5, 2, c.shoe);
    rect(16, 46 - rightUp, 5, 1, c.shoeShade);

    rect(14, 18 + bob, 4, 2, c.skinShade); // cuello
    rect(10, 20 + bob, 12, 13, c.shirt);
    rect(20, 20 + bob, 2, 13, c.shirtShade);
    rect(10, 33 + bob, 12, 1, c.pantsShade); // cintura

    // Brazos: el opuesto a la pierna que avanza sube 1 px.
    const armLeftUp = phase === 2 ? 1 : 0;
    const armRightUp = phase === 0 ? 1 : 0;
    for (const [x, up, shadeX] of [
      [7, armLeftUp, 7],
      [22, armRightUp, 24],
    ] as const) {
      const top = 21 + bob - up;
      rect(x + (x === 7 ? 1 : 0), top, 2, 1, c.shirt);
      rect(x, top + 1, 3, 3, c.shirt);
      rect(shadeX, top + 1, 1, 3, c.shirtShade);
      rect(x, top + 4, 3, 6, c.skin);
      rect(shadeX, top + 4, 1, 6, c.skinShade);
      rect(x, top + 10, 3, 2, c.skinShade);
    }

    paintGrid(painter, view === 'front' ? HEADS.front : HEADS.back, 8, 3 + bob, c);
  });

  outlineCanvas(canvas, p.line);
  return canvas;
}

export function createPlayerSheet(p: Palette): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = FRAME_WIDTH * SHEET_COLUMNS;
  sheet.height = FRAME_HEIGHT * FACINGS.length;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;

  FACINGS.forEach((facing, row) => {
    const view: View = facing === 'down' ? 'front' : facing === 'up' ? 'back' : 'side';
    for (let column = 0; column < SHEET_COLUMNS; column++) {
      const frame = paintCharacterFrame(p, view, column);
      const x = column * FRAME_WIDTH;
      const y = row * FRAME_HEIGHT;
      if (facing === 'right') {
        // La derecha es el espejo de la izquierda.
        ctx.save();
        ctx.translate(x + FRAME_WIDTH, y);
        ctx.scale(-1, 1);
        ctx.drawImage(frame, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(frame, x, y);
      }
    }
  });
  return sheet;
}
