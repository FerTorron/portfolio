import type { Palette } from '@/game/core/palette';
import { outlineCanvas, paintCanvas, type Painter } from '@/game/core/texture';

/*
 * Animales de Vice Aires dibujados por código: perros, palomas, el gato del techo y
 * el flamenco volando. Hojas con el mismo orden de filas que los personajes cuando
 * caminan (abajo, izquierda, derecha, arriba); la derecha es el espejo de la izquierda.
 */

type FramePainter = (painter: Painter, column: number) => void;
type SheetRow = { paint: FramePainter } | { mirrorOf: number };

function buildSheet(width: number, height: number, columns: number, rows: readonly SheetRow[], outline: string) {
  const sheet = document.createElement('canvas');
  sheet.width = width * columns;
  sheet.height = height * rows.length;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;
  const frames: HTMLCanvasElement[][] = [];
  rows.forEach((row, r) => {
    const list: HTMLCanvasElement[] = [];
    for (let c = 0; c < columns; c++) {
      if ('paint' in row) {
        const frame = paintCanvas(width, height, (painter) => row.paint(painter, c));
        outlineCanvas(frame, outline);
        ctx.drawImage(frame, c * width, r * height);
        list.push(frame);
      } else {
        const source = frames[row.mirrorOf]?.[c];
        if (!source) throw new Error('Fila espejo inexistente');
        ctx.save();
        ctx.translate((c + 1) * width, r * height);
        ctx.scale(-1, 1);
        ctx.drawImage(source, 0, 0);
        ctx.restore();
        list.push(source);
      }
    }
    frames.push(list);
  });
  return sheet;
}

// ── Perros ──────────────────────────────────────────────────────────────────

export const DOG_FRAME = { width: 22, height: 18, columns: 3 } as const;

/** Perro de paseo: quieto y dos pasos por fila. `coat` y `spot` son tokens de la paleta. */
export function dogSheet(p: Palette, coat: string, spot: string) {
  const legs = (rect: Painter['rect'], column: number, xs: readonly number[], y: number, h: number) => {
    xs.forEach((x, i) => {
      const lift = column !== 0 && (i + column) % 2 === 0 ? 1 : 0;
      rect(x, y, 2, h - lift, i % 2 === 0 ? coat : spot);
    });
  };
  const side: FramePainter = ({ rect, px }, column) => {
    const wag = column === 2 ? 1 : 0;
    px(18, 6 - wag, coat);
    px(19, 5 - wag, coat);
    px(19, 4 - wag, spot);
    rect(7, 8, 12, 5, coat);
    rect(8, 12, 10, 1, spot);
    legs(rect, column, [8, 10, 15, 17], 13, 4);
    rect(3, 4, 6, 6, coat);
    rect(1, 7, 3, 3, coat);
    px(1, 7, p.night);
    px(5, 6, p.night);
    rect(6, 3, 2, 3, spot);
    rect(8, 7, 1, 5, p.coral);
  };
  return buildSheet(DOG_FRAME.width, DOG_FRAME.height, DOG_FRAME.columns, [
    {
      paint: ({ rect, px }, column) => {
        rect(7, 9, 8, 5, coat);
        legs(rect, column, [7, 13], 14, 3);
        rect(6, 2, 10, 8, coat);
        rect(5, 2, 2, 5, spot);
        rect(15, 2, 2, 5, spot);
        px(8, 5, p.night);
        px(13, 5, p.night);
        rect(9, 6, 4, 3, spot);
        rect(10, 6, 2, 1, p.night);
        rect(7, 10, 8, 1, p.coral);
      },
    },
    { paint: side },
    { mirrorOf: 1 },
    {
      paint: ({ rect }, column) => {
        rect(6, 6, 10, 8, coat);
        legs(rect, column, [7, 13], 14, 3);
        rect(7, 2, 8, 5, coat);
        rect(6, 2, 2, 3, spot);
        rect(14, 2, 2, 3, spot);
        rect(7, 6, 8, 1, p.coral);
        rect(10 + (column === 2 ? 1 : column === 1 ? -1 : 0), 9, 2, 4, spot);
      },
    },
  ], p.line);
}

// ── Palomas ─────────────────────────────────────────────────────────────────

/** Columnas: parada, picoteando, alas arriba, alas abajo. Filas: izquierda y derecha. */
export const PIGEON_FRAME = { width: 14, height: 12, columns: 4 } as const;

export function pigeonSheet(p: Palette) {
  const paint: FramePainter = ({ rect, px }, column) => {
    const at = (x: number, y: number, c: string) => px(x + 1, y + 1, c);
    const box = (x: number, y: number, w: number, h: number, c: string) => rect(x + 1, y + 1, w, h, c);
    if (column <= 1) {
      box(4, 4, 6, 3, p.sky);
      box(5, 7, 4, 1, p.sky);
      box(6, 4, 4, 2, p.violet);
      box(10, 5, 2, 2, p.violet);
      at(6, 8, p.coral);
      at(8, 8, p.coral);
      if (column === 0) {
        box(2, 1, 3, 3, p.sky);
        at(2, 2, p.night);
        at(1, 2, p.amber);
        box(3, 4, 2, 2, p.teal);
      } else {
        box(1, 4, 3, 3, p.sky);
        at(1, 5, p.night);
        at(0, 6, p.amber);
        box(3, 5, 2, 1, p.teal);
      }
    } else {
      box(3, 5, 7, 3, p.sky);
      box(1, 4, 3, 3, p.sky);
      at(1, 5, p.night);
      at(0, 5, p.amber);
      box(3, 5, 1, 2, p.teal);
      box(10, 6, 2, 1, p.violet);
      if (column === 2) {
        box(4, 1, 2, 4, p.violet);
        box(7, 0, 2, 5, p.violet);
      } else {
        box(4, 8, 5, 2, p.violet);
      }
    }
  };
  return buildSheet(PIGEON_FRAME.width, PIGEON_FRAME.height, PIGEON_FRAME.columns, [{ paint }, { mirrorOf: 0 }], p.line);
}

// ── Gato del techo ──────────────────────────────────────────────────────────

/** Frames: sentado con la cola a un lado, al otro, maullando y durmiendo enroscado. */
export const CAT_FRAME = { width: 20, height: 18, frames: 4 } as const;

export function catSheet(p: Palette) {
  return paintCanvas(CAT_FRAME.width * CAT_FRAME.frames, CAT_FRAME.height, (painter) => {
    for (let frame = 0; frame < CAT_FRAME.frames; frame++) {
      const ox = frame * CAT_FRAME.width;
      const { rect, px } = { rect: (x: number, y: number, w: number, h: number, c: string) => painter.rect(ox + x, y, w, h, c), px: (x: number, y: number, c: string) => painter.px(ox + x, y, c) };
      if (frame === 3) {
        rect(4, 10, 12, 6, p.orange);
        rect(6, 10, 2, 6, p.amber);
        rect(11, 10, 2, 6, p.amber);
        rect(3, 9, 5, 4, p.orange);
        px(3, 8, p.orange);
        px(7, 8, p.orange);
        rect(4, 11, 2, 1, p.line);
        rect(14, 13, 4, 2, p.orange);
        continue;
      }
      rect(7, 8, 7, 8, p.orange);
      rect(9, 9, 2, 6, p.amber);
      rect(6, 15, 3, 1, p.cream);
      rect(11, 15, 3, 1, p.cream);
      if (frame === 1) {
        rect(14, 12, 3, 2, p.orange);
        rect(16, 8, 2, 5, p.orange);
      } else {
        rect(14, 13, 4, 2, p.orange);
        rect(17, 14, 2, 2, p.amber);
      }
      rect(5, 2, 8, 7, p.orange);
      px(5, 1, p.orange);
      px(6, 1, p.orange);
      px(11, 1, p.orange);
      px(12, 1, p.orange);
      px(6, 2, p.pink);
      px(11, 2, p.pink);
      px(7, 5, p.teal);
      px(10, 5, p.teal);
      px(8, 6, p.pink);
      if (frame === 2) {
        rect(8, 7, 2, 1, p.night);
        // "Miau": una nota que se asoma arriba a la derecha.
        rect(15, 1, 1, 4, p.cream);
        rect(16, 1, 2, 1, p.cream);
        rect(14, 4, 2, 2, p.cream);
      }
    }
  });
}

// ── Flamenco volando ────────────────────────────────────────────────────────

/** Cuatro frames: alas arriba y abajo mirando a la izquierda, y lo mismo a la derecha. */
export const FLYING_FLAMINGO_FRAME = { width: 34, height: 18, frames: 4 } as const;

export function flyingFlamingo(p: Palette) {
  const { width: W, height: H } = FLYING_FLAMINGO_FRAME;
  const left = [0, 1].map((frame) =>
    paintCanvas(W, H, ({ rect, px }) => {
      rect(11, 8, 10, 4, p.pink);
      rect(12, 7, 8, 1, p.coral);
      rect(4, 8, 8, 1, p.pink);
      rect(2, 7, 3, 3, p.pink);
      px(1, 9, p.night);
      px(0, 10, p.night);
      px(3, 8, p.night);
      rect(21, 10, 11, 1, p.coral);
      if (frame === 0) {
        rect(13, 2, 3, 6, p.coral);
        rect(16, 1, 3, 7, p.pink);
        rect(16, 1, 3, 1, p.night);
      } else {
        rect(13, 12, 3, 5, p.coral);
        rect(16, 12, 3, 5, p.pink);
        rect(16, 16, 3, 1, p.night);
      }
    }),
  );
  const sheet = document.createElement('canvas');
  sheet.width = W * 4;
  sheet.height = H;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;
  left.forEach((frame, i) => {
    outlineCanvas(frame, p.line);
    ctx.drawImage(frame, i * W, 0);
    ctx.save();
    ctx.translate((i + 3) * W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(frame, 0, 0);
    ctx.restore();
  });
  return sheet;
}
