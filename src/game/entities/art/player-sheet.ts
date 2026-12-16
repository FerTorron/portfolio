import type { Palette } from '@/game/core/palette';
import { outlineCanvas, paintCanvas, type Painter } from '@/game/core/texture';
import { SWAP_INDEX } from '../palette-swap';

/*
 * Spritesheet de personajes, generado por código. Filas: abajo, izquierda, derecha,
 * arriba. Columnas: quieto, 4 frames de caminata, la piña y sentado en el piso mareado
 * (al que le pegaron). Piel, remera, pelo y pantalón
 * usan colores índice (ver palette-swap.ts). El estilo (peinado, gorro, contextura y
 * lo que lleva abajo) cambia el dibujo: cada combinación es una hoja distinta.
 */

export const FRAME_WIDTH = 32;
export const FRAME_HEIGHT = 48;
export const FACINGS = ['down', 'left', 'right', 'up'] as const;
export type Facing = (typeof FACINGS)[number];
export const WALK_FRAMES = 4;
/** Tirando una piña: el brazo estirado hacia donde mira. */
export const PUNCH_COLUMN = 1 + WALK_FRAMES;
/** Al que le pegaron: sentado en el piso, con estrellitas. */
export const HURT_COLUMN = PUNCH_COLUMN + 1;
export const SHEET_COLUMNS = HURT_COLUMN + 1;
/** Cuánto baja la mitad de arriba del cuerpo al quedar sentado. */
const HURT_DROP = 9;

export type View = 'front' | 'back' | 'side';

export const HAIR_STYLES = ['corto', 'largo', 'rulos', 'rapado'] as const;
export const HATS = ['ninguno', 'gorra', 'sombrero'] as const;
export const BUILDS = ['medio', 'robusto'] as const;
export const BOTTOMS = ['pantalon', 'short', 'pollera'] as const;
export const GLASSES = ['ninguno', 'lentes', 'sol'] as const;
export const BEARDS = ['ninguna', 'barba', 'bigote'] as const;
export const FACES = ['simple', 'pestanas'] as const;

export interface CharacterStyle {
  hair: (typeof HAIR_STYLES)[number];
  hat: (typeof HATS)[number];
  build: (typeof BUILDS)[number];
  bottom: (typeof BOTTOMS)[number];
  /** Anteojos, barba y pestañas son opcionales: los NPCs y los personajes fijos van sin. */
  glasses?: (typeof GLASSES)[number];
  beard?: (typeof BEARDS)[number];
  face?: (typeof FACES)[number];
}

export const DEFAULT_STYLE: CharacterStyle = { hair: 'corto', hat: 'ninguno', build: 'medio', bottom: 'pantalon' };

export const styleKey = (s: CharacterStyle) =>
  `${s.hair}-${s.hat}-${s.build}-${s.bottom}-${s.glasses ?? 'ninguno'}-${s.beard ?? 'ninguna'}-${s.face ?? 'simple'}`;

// Cabezas de 16×16 (pelo corto). H/h pelo, S/s piel, E ojos. La vista lateral mira a la izquierda.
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

/**
 * La cabeza según el peinado y la barba. El rapado baja un píxel la coronilla y deja el
 * pelo en sombra; la barba y el bigote vuelven pelo parte de la piel de la cara.
 */
export function headGrid(view: View, hair: CharacterStyle['hair'], beard: CharacterStyle['beard'] = 'ninguna'): readonly string[] {
  const base = HEADS[view];
  const grid =
    hair !== 'rapado'
      ? base
      : base.map((row, y) => {
          if (y === 0) return '.'.repeat(16);
          const source = y === 1 ? (base[0] ?? row) : row;
          return source.replaceAll('H', 'h');
        });
  if (beard === 'ninguna' || view === 'back') return grid;
  return grid.map((row, y) => [...row].map((ch, x) => facialHair(view === 'front', beard, x, y, ch)).join(''));
}

/** Un píxel de la cara con barba o bigote. La vista lateral mira a la izquierda (la cara está en x chico). */
function facialHair(front: boolean, beard: 'barba' | 'bigote', x: number, y: number, ch: string) {
  if (ch !== 'S' && ch !== 's') return ch;
  const hair = ch === 'S' ? 'H' : 'h';
  // Bigote: la fila de arriba de la boca.
  const mustache = front ? y === 11 && x >= 5 && x <= 10 : y === 11 && x <= 2;
  if (mustache) return hair;
  if (beard !== 'barba') return ch;
  // Barba: mentón y mandíbula, con la boca libre.
  const mouth = front ? y === 12 && x >= 6 && x <= 9 : y === 12 && x <= 1;
  if (mouth) return ch;
  const chin = front ? y >= 12 || (y === 11 && (x <= 1 || x >= 14)) : (y >= 12 && x <= 9) || (y === 11 && x >= 7 && x <= 8);
  return chin ? hair : ch;
}

/** Pestañas y anteojos: van sobre la cabeza, antes que el gorro. */
function paintFace({ rect, px }: Painter, style: CharacterStyle, view: View, ox: number, oy: number, p: Palette, eye: string) {
  if (style.face === 'pestanas') {
    if (view === 'front') {
      px(ox + 3, oy + 7, eye);
      px(ox + 12, oy + 7, eye);
    } else if (view === 'side') {
      px(ox + 2, oy + 7, eye);
    }
  }
  const glasses = style.glasses ?? 'ninguno';
  if (glasses === 'ninguno') return;
  const frame = p.night;
  if (view === 'back') {
    // De espaldas solo se ven las patillas.
    px(ox, oy + 8, frame);
    px(ox + 15, oy + 8, frame);
    return;
  }
  const lens = (x: number) => {
    if (glasses === 'sol') {
      rect(x, oy + 7, 3, 3, frame);
      px(x + 2, oy + 7, p.sky);
    } else {
      rect(x, oy + 7, 3, 1, frame);
      rect(x, oy + 10, 3, 1, frame);
      if (view === 'front') rect(x, oy + 8, 1, 2, frame);
      rect(x + 2, oy + 8, 1, 2, frame);
    }
  };
  if (view === 'front') {
    lens(ox + 3);
    lens(ox + 10);
    rect(ox + 6, oy + 8, 4, 1, frame);
  } else {
    lens(ox);
    rect(ox + 3, oy + 8, 5, 1, frame);
  }
}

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
    pants: SWAP_INDEX.pants.base,
    pantsShade: SWAP_INDEX.pants.shade,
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

/** Pelo largo: cae detrás de la cabeza hasta los hombros. Se pinta antes que la cabeza. */
function paintLongHair({ rect }: Painter, view: View, ox: number, oy: number, c: Colors) {
  if (view === 'front') {
    rect(ox, oy + 9, 2, 10, c.hair);
    rect(ox + 14, oy + 9, 2, 10, c.hairShade);
  } else if (view === 'back') {
    rect(ox + 1, oy + 12, 14, 7, c.hair);
    rect(ox + 11, oy + 12, 4, 7, c.hairShade);
  } else {
    rect(ox + 8, oy + 10, 7, 9, c.hairShade);
    rect(ox + 8, oy + 10, 3, 9, c.hair);
  }
}

/** Rulos: bultos alrededor de la coronilla. Se pintan después de la cabeza. */
function paintCurls({ px }: Painter, view: View, ox: number, oy: number, c: Colors) {
  for (const x of [3, 6, 9, 12]) px(ox + x, oy - 1, c.hair);
  const sides = view === 'side' ? [16] : [-1, 16];
  for (const side of sides) {
    for (const y of [3, 5, 7, 9]) px(ox + side, oy + y, side < 0 ? c.hair : c.hairShade);
  }
  for (const [x, y] of [
    [5, 2],
    [10, 3],
    [7, 1],
  ] as const) {
    if (view !== 'front' || y < 4) px(ox + x, oy + y, c.hairShade);
  }
}

function paintHat({ rect, px }: Painter, hat: CharacterStyle['hat'], view: View, ox: number, oy: number, p: Palette) {
  if (hat === 'gorra') {
    if (view === 'side') {
      rect(ox + 2, oy, 13, 5, p.teal);
      rect(ox + 11, oy, 4, 5, p.sky);
      rect(ox - 3, oy + 4, 7, 2, p.teal);
    } else {
      rect(ox + 1, oy, 14, 5, p.teal);
      rect(ox + 11, oy, 4, 5, p.sky);
      if (view === 'front') rect(ox, oy + 5, 16, 1, p.line);
      else px(ox + 7, oy + 4, p.amber);
    }
  } else if (hat === 'sombrero') {
    const brim = view === 'side' ? { x: ox - 3, w: 21 } : { x: ox - 3, w: 22 };
    rect(brim.x, oy + 4, brim.w, 2, p.cream);
    rect(ox + 3, oy - 2, 10, 6, p.cream);
    rect(ox + 3, oy + 2, 10, 1, p.coral);
    rect(ox + 10, oy - 2, 3, 4, p.sand);
  }
}

/**
 * Fase de la caminata: -1 quieto; 0 pie cercano adelante; 1 pies juntos;
 * 2 pie cercano atrás; 3 pies juntos. En los pasos con pies juntos el cuerpo sube 1 px.
 */
export function paintCharacterFrame(p: Palette, view: View, column: number, style: CharacterStyle = DEFAULT_STYLE): HTMLCanvasElement {
  if (column === HURT_COLUMN) return paintHurtFrame(p, view, style);
  const c = colorsFor(p);
  // La piña se tira con las piernas abiertas, como en el primer paso.
  const punch = column === PUNCH_COLUMN;
  const phase = column === 0 ? -1 : punch ? 0 : (column - 1) % WALK_FRAMES;
  const bob = phase === 1 || phase === 3 ? -1 : 0;
  const wide = style.build === 'robusto' ? 1 : 0;
  // Muslo y pantorrilla: con short o pollera se ven las piernas.
  const upper = style.bottom === 'pollera' ? [c.skin, c.skinShade] : [c.pants, c.pantsShade];
  const lower = style.bottom === 'pantalon' ? [c.pants, c.pantsShade] : [c.skin, c.skinShade];
  const [upperBase = c.pants, upperShade = c.pantsShade] = upper;
  const [lowerBase = c.pants, lowerShade = c.pantsShade] = lower;

  const canvas = paintCanvas(FRAME_WIDTH, FRAME_HEIGHT, (painter) => {
    const { rect, px } = painter;
    const headX = 8;
    const headY = 3 + bob;

    if (style.hair === 'largo') paintLongHair(painter, view, headX, headY, c);

    if (view === 'side') {
      // Pierna lejana (en sombra) y después la cercana.
      const stride = phase === 0 ? -3 : phase === 2 ? 3 : 0;
      rect(15, 33, 4, 5, upperShade);
      rect(16 - stride, 38, 4, 6, lowerShade);
      rect(15 - stride, 44, 5, 3, c.shoeShade);
      rect(13, 33, 4, 5, upperBase);
      rect(13 + stride, 38, 4, 6, lowerBase);
      rect(11 + stride, 44, 6, 2, c.shoe);
      rect(11 + stride, 46, 6, 1, c.shoeShade);

      rect(15, 18 + bob, 4, 2, c.skinShade); // cuello
      rect(12 - wide, 20 + bob, 8 + wide * 2, 13, c.shirt);
      rect(18 + wide, 20 + bob, 2, 13, c.shirtShade);
      if (style.bottom === 'pollera') {
        rect(11 - wide, 33 + bob, 9 + wide * 2, 3, c.pants);
        rect(10 - wide, 36 + bob, 11 + wide * 2, 3, c.pants);
        rect(18 + wide, 33 + bob, 2, 6, c.pantsShade);
      } else {
        rect(12 - wide, 33 + bob, 8 + wide * 2, 1, c.pantsShade); // cintura
      }

      if (punch) {
        // Piña: el brazo cercano estirado hacia adelante (la vista lateral mira a la izquierda).
        rect(13, 21 + bob, 4, 4, c.shirtShade);
        rect(6, 22 + bob, 8, 3, c.skin);
        rect(6, 24 + bob, 8, 1, c.skinShade);
        rect(1, 21 + bob, 5, 5, c.skin);
        rect(1, 25 + bob, 5, 1, c.skinShade);
        rect(1, 21 + bob, 1, 4, c.skinShade);
      } else {
        // Brazo cercano: se balancea al revés que la pierna cercana.
        const swing = phase === 0 ? 2 : phase === 2 ? -2 : 0;
        rect(14, 21 + bob, 4, 4, c.shirtShade);
        rect(14 + swing, 25 + bob, 4, 6, c.skin);
        rect(17 + swing, 25 + bob, 1, 6, c.skinShade);
        rect(14 + swing, 31 + bob, 4, 2, c.skinShade);
      }

      paintGrid(painter, headGrid('side', style.hair, style.beard), headX, headY, c);
      if (style.hair === 'rulos') paintCurls(painter, view, headX, headY, c);
      paintFace(painter, style, view, headX, headY, p, c.eye);
      paintHat(painter, style.hat, view, headX, headY, p);
      return;
    }

    // Vista de frente o de espaldas: la pierna que da el paso levanta el pie 2 px.
    const leftUp = phase === 0 ? 2 : 0;
    const rightUp = phase === 2 ? 2 : 0;
    for (const [x, up] of [
      [12, leftUp],
      [16, rightUp],
    ] as const) {
      rect(x, 33, 4, 5, upperBase);
      rect(x + 3, 33, 1, 5, upperShade);
      rect(x, 38, 4, 6 - up, lowerBase);
      rect(x + 3, 38, 1, 6 - up, lowerShade);
      rect(x - 1, 44 - up, 5, 2, c.shoe);
      rect(x - 1, 46 - up, 5, 1, c.shoeShade);
    }

    rect(14, 18 + bob, 4, 2, c.skinShade); // cuello
    rect(10 - wide, 20 + bob, 12 + wide * 2, 13, c.shirt);
    rect(20 + wide, 20 + bob, 2, 13, c.shirtShade);
    if (view === 'front') rect(14, 20 + bob, 4, 1, c.shirtShade); // cuello de la remera
    if (style.bottom === 'pollera') {
      rect(10 - wide, 33 + bob, 12 + wide * 2, 3, c.pants);
      rect(9 - wide, 36 + bob, 14 + wide * 2, 3, c.pants);
      rect(20 + wide, 33 + bob, 2 + (wide ? 1 : 0), 6, c.pantsShade);
    } else {
      rect(10 - wide, 33 + bob, 12 + wide * 2, 1, c.pantsShade); // cintura
      if (view === 'front') px(15, 33 + bob, p.amber); // hebilla
    }

    // Brazos: el opuesto a la pierna que avanza sube 1 px.
    const armLeftUp = phase === 2 ? 1 : 0;
    const armRightUp = phase === 0 ? 1 : 0;
    for (const [x, up, shadeX] of [
      [7 - wide, armLeftUp, 7 - wide],
      [22 + wide, armRightUp, 24 + wide],
    ] as const) {
      const top = 21 + bob - up;
      if (punch && x > 16) {
        if (view === 'front') {
          // De frente la piña viene hacia la cámara: el puño grande delante del pecho.
          rect(18 + wide, top, 4, 3, c.shirt);
          rect(14, top + 1, 8, 8, c.skinShade);
          rect(15, top + 2, 6, 5, c.skin);
          for (const kx of [16, 18, 20]) px(kx, top + 4, c.skinShade);
        } else {
          // De espaldas el brazo va hacia adelante: solo se ve el codo afuera.
          rect(x, top, 4, 3, c.shirt);
          rect(x + 3, top, 1, 3, c.shirtShade);
        }
        continue;
      }
      rect(x + (x < 16 ? 1 : 0), top, 2, 1, c.shirt);
      rect(x, top + 1, 3, 3, c.shirt);
      rect(shadeX, top + 1, 1, 3, c.shirtShade);
      rect(x, top + 4, 3, 6, c.skin);
      rect(shadeX, top + 4, 1, 6, c.skinShade);
      rect(x, top + 10, 3, 2, c.skinShade);
    }

    paintGrid(painter, headGrid(view, style.hair, style.beard), headX, headY, c);
    if (style.hair === 'rulos') paintCurls(painter, view, headX, headY, c);
    paintFace(painter, style, view, headX, headY, p, c.eye);
    paintHat(painter, style.hat, view, headX, headY, p);
  });

  outlineCanvas(canvas, p.line);
  return canvas;
}

/**
 * Sentado en el piso después de una piña: la mitad de arriba del cuadro quieto baja
 * HURT_DROP píxeles, las piernas quedan estiradas y arriba de la cabeza giran estrellitas.
 */
function paintHurtFrame(p: Palette, view: View, style: CharacterStyle) {
  const idle = paintCharacterFrame(p, view, 0, style);
  const c = colorsFor(p);
  const upperBase = style.bottom === 'pollera' ? c.skin : c.pants;
  const lowerBase = style.bottom === 'pantalon' ? c.pants : c.skin;
  const lowerShade = style.bottom === 'pantalon' ? c.pantsShade : c.skinShade;
  const canvas = paintCanvas(FRAME_WIDTH, FRAME_HEIGHT, (painter) => {
    const { rect, px, ctx } = painter;
    // Torso, cabeza y brazos (hasta la cintura), más abajo.
    const cut = 37;
    ctx.drawImage(idle, 0, 0, FRAME_WIDTH, cut, 0, HURT_DROP, FRAME_WIDTH, cut);
    if (view === 'side') {
      // Piernas estiradas hacia adelante (a la izquierda) y la punta del pie hacia arriba.
      rect(4, 42, 12, 3, lowerBase);
      rect(4, 44, 12, 1, lowerShade);
      rect(12, 41, 5, 4, upperBase);
      rect(1, 39, 4, 6, c.shoe);
      rect(1, 44, 4, 1, c.shoeShade);
    } else {
      // De frente las piernas vienen hacia la cámara; de espaldas apenas asoman los pies.
      if (view === 'front') {
        rect(10, 42, 5, 2, upperBase);
        rect(17, 42, 5, 2, upperBase);
      }
      rect(8, 44, 6, 2, c.shoe);
      rect(18, 44, 6, 2, c.shoe);
      rect(8, 46, 6, 1, c.shoeShade);
      rect(18, 46, 6, 1, c.shoeShade);
    }
    // Estrellitas del mareo.
    for (const [x, y] of [
      [6, 5],
      [16, 2],
      [26, 6],
    ] as const) {
      rect(x - 1, y, 3, 1, p.amber);
      rect(x, y - 1, 1, 3, p.amber);
      px(x, y, p.cream);
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

export function createCharacterSheet(p: Palette, style: CharacterStyle = DEFAULT_STYLE): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = FRAME_WIDTH * SHEET_COLUMNS;
  sheet.height = FRAME_HEIGHT * FACINGS.length;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;

  FACINGS.forEach((facing, row) => {
    const view: View = facing === 'down' ? 'front' : facing === 'up' ? 'back' : 'side';
    for (let column = 0; column < SHEET_COLUMNS; column++) {
      const frame = paintCharacterFrame(p, view, column, style);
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

export const createPlayerSheet = (p: Palette) => createCharacterSheet(p, DEFAULT_STYLE);

/** Hojas compartidas por estilo: los peatones con el mismo dibujo usan la misma. */
const sheetCache = new WeakMap<Palette, Map<string, HTMLCanvasElement>>();

export function cachedCharacterSheet(p: Palette, style: CharacterStyle) {
  let byStyle = sheetCache.get(p);
  if (!byStyle) {
    byStyle = new Map();
    sheetCache.set(p, byStyle);
  }
  const key = styleKey(style);
  let sheet = byStyle.get(key);
  if (!sheet) {
    sheet = createCharacterSheet(p, style);
    byStyle.set(key, sheet);
  }
  return sheet;
}
