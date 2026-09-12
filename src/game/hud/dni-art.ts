import type { Palette } from '@/game/core/palette';
import { drawText, measureText } from '@/game/core/pixel-font';
import { paintCanvas, type Painter } from '@/game/core/texture';
import { cachedCharacterSheet } from '@/game/entities/art/player-sheet';
import { estiloDe, type Personaje } from '@/game/state/store';
import { SEXO_LABEL, barrioDe, fechaDni, firmaDe, lineaMrz, numeroDeVecino, type Vecino } from '@/game/state/vecino';
import { drawCharacterPreview } from './character-preview';

/*
 * El carnet de vecino de Vice Aires, en pixel art a tamaño real (un píxel del dibujo es
 * un píxel del canvas) con la fuente pixel y la paleta del juego. Es un documento del
 * juego: no copia el diseño ni los escudos de un documento real.
 */

export const DNI = { width: 176, height: 112 } as const;
/** Cuánto se agranda al descargarlo: 1056×672. */
const ESCALA_PNG = 6;

/** Sol retro de fondo: la mitad de abajo cortada en franjas cada vez más anchas. */
function sol({ px }: Painter, cx: number, cy: number, r: number, color: string) {
  for (let y = -r; y <= r; y++) {
    if (y > 0 && y % 5 >= 5 - Math.ceil((y / r) * 3)) continue;
    for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) px(cx + x, cy + y, color);
  }
}

/** Línea de un píxel de ancho (Bresenham). */
function linea({ px }: Painter, x0: number, y0: number, x1: number, y1: number, color: string) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(x, y, color);
    if (x === x1 && y === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

export function dibujarDni(p: Palette, vecino: Vecino, personaje: Personaje): HTMLCanvasElement {
  const { width: W, height: H } = DNI;
  const retrato = document.createElement('canvas');
  const colores = { skin: p[personaje.skin], shirt: p[personaje.shirt], hair: p[personaje.hair], pants: p[personaje.pants] };
  drawCharacterPreview(retrato, cachedCharacterSheet(p, estiloDe(personaje)), colores, p);

  return paintCanvas(W, H, (painter) => {
    const { rect, ctx } = painter;
    // Carnet con las esquinas recortadas.
    rect(1, 1, W - 2, H - 2, p.cream);
    rect(1, 0, W - 2, 1, p.line);
    rect(1, H - 1, W - 2, 1, p.line);
    rect(0, 1, 1, H - 2, p.line);
    rect(W - 1, 1, 1, H - 2, p.line);

    // Franja de noche con el atardecer abajo.
    rect(1, 1, W - 2, 16, p.night);
    [p.violet, p.pink, p.orange, p.amber].forEach((color, i) => rect(1, 17 + i, W - 2, 1, color));
    drawText(painter, 'VICE AIRES', 6, 5, p.amber);
    const titulo = 'DOC. DE VECINO';
    drawText(painter, titulo, W - 6 - measureText(titulo), 5, p.cream);

    sol(painter, 142, 62, 22, p.sand);

    // Foto de cuerpo entero sobre celeste.
    rect(6, 25, 40, 56, p.line);
    rect(7, 26, 38, 54, p.sky);
    ctx.drawImage(retrato, 10, 31);

    const campo = (etiqueta: string, valor: string, x: number, y: number) => {
      drawText(painter, etiqueta, x, y, p.violet);
      drawText(painter, valor, x, y + 9, p.night);
    };
    campo('NOMBRE', vecino.nombre.toLocaleUpperCase('es'), 52, 25);
    campo('SEXO', SEXO_LABEL[vecino.sexo].toUpperCase(), 52, 46);
    campo('NÚMERO', numeroDeVecino(vecino.nombre, vecino.sexo), 112, 46);
    campo('BARRIO', barrioDe(vecino.nombre, vecino.sexo), 52, 67);
    campo('DESDE', fechaDni(vecino.desde), 112, 67);

    // Firma sobre su renglón.
    const firma = firmaDe(vecino.nombre);
    for (let i = 1; i < firma.length; i++) {
      const a = firma[i - 1];
      const b = firma[i];
      if (a && b) linea(painter, 54 + a[0], 86 + a[1], 54 + b[0], 86 + b[1], p.night);
    }
    rect(52, 98, 70, 1, p.sand);
    drawText(painter, 'FIRMA', 12, 88, p.violet);

    drawText(painter, lineaMrz(vecino), 5, 101, p.line);
  });
}

/** El carnet agrandado sin suavizado, como PNG para descargar o compartir. */
export function dniComoPng(carnet: HTMLCanvasElement): Promise<Blob | null> {
  const grande = document.createElement('canvas');
  grande.width = carnet.width * ESCALA_PNG;
  grande.height = carnet.height * ESCALA_PNG;
  const ctx = grande.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(carnet, 0, 0, grande.width, grande.height);
  return new Promise((resolve) => grande.toBlob(resolve, 'image/png'));
}
