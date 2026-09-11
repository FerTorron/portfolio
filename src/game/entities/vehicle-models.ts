import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PPU } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { drawText } from '@/game/core/pixel-font';
import { canvasTexture, paintCanvas, type Painter } from '@/game/core/texture';

/*
 * Autos y colectivos: cajas con textura pixel por cara, todas las caras de un modelo
 * en un mismo atlas (un draw call por modelo). Largo sobre el eje local +z (la
 * trompa mira hacia +z), apoyados en y = 0. Medidas en múltiplos de 1/16 para que
 * cada cara tenga píxeles enteros.
 */

type FacePainter = (painter: Painter, w: number, h: number) => void;

interface BoxSpec {
  w: number;
  h: number;
  l: number;
  y: number;
  z: number;
  faces: { px: FacePainter; nx: FacePainter; py: FacePainter; ny: FacePainter; pz: FacePainter; nz: FacePainter };
}

export interface VehicleModel {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshLambertMaterial;
  length: number;
  width: number;
}

/** Arma un modelo empaquetando las caras de todas sus cajas en un atlas por filas. */
function buildModel(boxes: readonly BoxSpec[]): VehicleModel {
  type Region = { x: number; y: number; w: number; h: number; paint: FacePainter };
  const regions: Region[][] = [];
  let atlasW = 0;
  let cursorY = 0;
  for (const box of boxes) {
    const px = (u: number) => Math.round(u * PPU);
    // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z
    const dims: [number, number, FacePainter][] = [
      [px(box.l), px(box.h), box.faces.px],
      [px(box.l), px(box.h), box.faces.nx],
      [px(box.w), px(box.l), box.faces.py],
      [px(box.w), px(box.l), box.faces.ny],
      [px(box.w), px(box.h), box.faces.pz],
      [px(box.w), px(box.h), box.faces.nz],
    ];
    const row: Region[] = [];
    let cursorX = 0;
    let rowH = 0;
    for (const [w, h, paint] of dims) {
      row.push({ x: cursorX, y: cursorY, w, h, paint });
      cursorX += w + 1;
      rowH = Math.max(rowH, h);
    }
    atlasW = Math.max(atlasW, cursorX);
    cursorY += rowH + 1;
    regions.push(row);
  }
  const atlasH = cursorY;
  const canvas = paintCanvas(atlasW, atlasH, (painter) => {
    for (const row of regions) {
      for (const r of row) {
        const offset: Painter = {
          ctx: painter.ctx,
          px: (x, y, c) => painter.px(r.x + x, r.y + y, c),
          rect: (x, y, w, h, c) => painter.rect(r.x + x, r.y + y, w, h, c),
        };
        r.paint(offset, r.w, r.h);
      }
    }
  });

  const parts = boxes.map((box, index) => {
    const geometry = new THREE.BoxGeometry(box.w, box.h, box.l).translate(0, box.y + box.h / 2, box.z);
    const uv = geometry.getAttribute('uv');
    const row = regions[index] ?? [];
    for (let face = 0; face < 6; face++) {
      const r = row[face];
      if (!r) continue;
      for (let v = face * 4; v < face * 4 + 4; v++) {
        const u = uv.getX(v);
        const vv = uv.getY(v);
        uv.setXY(v, (r.x + u * r.w) / atlasW, 1 - (r.y + (1 - vv) * r.h) / atlasH);
      }
    }
    return geometry.toNonIndexed();
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('No se pudo armar el vehículo');
  const width = Math.max(...boxes.map((b) => b.w));
  const length = Math.max(...boxes.map((b) => b.l));
  return { geometry, material: new THREE.MeshLambertMaterial({ map: canvasTexture(canvas) }), length, width };
}

const wheel = (painter: Painter, cx: number, bottom: number, r: number, p: Palette) => {
  for (let y = bottom - r * 2; y < bottom; y++) {
    for (let x = cx - r; x < cx + r; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - (bottom - r);
      if (dx * dx + dy * dy <= r * r) painter.px(x, y, dx * dx + dy * dy <= (r * 0.45) ** 2 ? p.cream : p.night);
    }
  }
};

/** Auto de dos volúmenes. `body` es un color de la paleta. */
export function createCarModel(p: Palette, body: string): VehicleModel {
  const lower: BoxSpec = {
    w: 3.25,
    h: 1.625,
    l: 7,
    y: 0,
    z: 0,
    faces: {
      // En +x la trompa (+z) queda a la izquierda de la imagen; en -x, a la derecha.
      px: (pt, w, h) => carSide(pt, w, h, p, body, true),
      nx: (pt, w, h) => carSide(pt, w, h, p, body, false),
      py: (pt, w, h) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(0, 0, w, 1, p.cream);
      },
      ny: (pt, w, h) => pt.rect(0, 0, w, h, p.night),
      pz: (pt, w, h) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(3, 8, 8, 5, p.cream);
        pt.rect(w - 11, 8, 8, 5, p.cream);
        pt.rect(14, 10, w - 28, 3, p.line);
        pt.rect(0, h - 5, w, 5, p.line);
      },
      nz: (pt, w, h) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(3, 8, 8, 4, p.coral);
        pt.rect(w - 11, 8, 8, 4, p.coral);
        pt.rect(0, h - 5, w, 5, p.line);
      },
    },
  };
  const cabin: BoxSpec = {
    w: 2.875,
    h: 1.25,
    l: 3.75,
    y: 1.625,
    z: -0.5,
    faces: {
      px: (pt, w, h) => cabinSide(pt, w, h, p, body),
      nx: (pt, w, h) => cabinSide(pt, w, h, p, body),
      py: (pt, w, h) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(4, 4, w - 8, h - 8, p.cream);
      },
      ny: (pt, w, h) => pt.rect(0, 0, w, h, p.night),
      pz: (pt, w, h) => windshield(pt, w, h, p, body),
      nz: (pt, w, h) => windshield(pt, w, h, p, body),
    },
  };
  return buildModel([lower, cabin]);
}

function carSide(pt: Painter, w: number, h: number, p: Palette, body: string, frontLeft: boolean) {
  pt.rect(0, 0, w, h, body);
  pt.rect(0, 2, w, 1, p.cream);
  pt.rect(0, h - 6, w, 6, p.line);
  const front = frontLeft ? 20 : w - 20;
  const back = frontLeft ? w - 20 : 20;
  wheel(pt, front, h, 6, p);
  wheel(pt, back, h, 6, p);
  pt.rect(Math.round(w / 2) - 1, 4, 1, h - 10, p.line);
  pt.rect(Math.round(w / 2) + 4, 7, 3, 1, p.cream);
}

function cabinSide(pt: Painter, w: number, h: number, p: Palette, body: string) {
  pt.rect(0, 0, w, h, body);
  pt.rect(4, 3, w / 2 - 6, h - 5, p.panel);
  pt.rect(w / 2 + 2, 3, w / 2 - 6, h - 5, p.panel);
  for (let i = 0; i < 5; i++) pt.px(7 + i, h - 4 - i, p.sky);
}

function windshield(pt: Painter, w: number, h: number, p: Palette, body: string) {
  pt.rect(0, 0, w, h, body);
  pt.rect(3, 3, w - 6, h - 5, p.panel);
  for (let i = 0; i < 8; i++) pt.px(6 + i, h - 4 - Math.floor(i / 2), p.sky);
}

/** Colectivo porteño en colores Miami, con franjas art decó. */
export function createBusModel(p: Palette, body: string, stripe: string): VehicleModel {
  const side = (pt: Painter, w: number, h: number, frontLeft: boolean) => {
    pt.rect(0, 0, w, h, body);
    pt.rect(0, 0, w, 6, p.cream);
    // Banda de ventanillas
    pt.rect(0, 14, w, 30, p.cream);
    for (let x = 8; x < w - 8; x += 28) {
      pt.rect(x, 16, 24, 26, p.panel);
      for (let i = 0; i < 8; i++) pt.px(x + 3 + i, 38 - i, p.sky);
    }
    // Franjas art decó
    pt.rect(0, 52, w, 4, stripe);
    pt.rect(0, 58, w, 2, p.cream);
    pt.rect(0, 62, w, 2, stripe);
    // Puertas
    const doorA = frontLeft ? 14 : w - 34;
    const doorB = Math.round(w / 2) - 10;
    for (const x of [doorA, doorB]) {
      pt.rect(x, 16, 20, h - 26, p.panel);
      pt.rect(x + 9, 16, 2, h - 26, p.line);
    }
    pt.rect(0, h - 10, w, 10, p.line);
    wheel(pt, frontLeft ? 50 : w - 50, h, 10, p);
    wheel(pt, frontLeft ? w - 44 : 44, h, 10, p);
  };
  const bus: BoxSpec = {
    w: 4,
    h: 5.5,
    l: 15,
    y: 0,
    z: 0,
    faces: {
      px: (pt, w, h) => side(pt, w, h, true),
      nx: (pt, w, h) => side(pt, w, h, false),
      py: (pt, w, h) => {
        pt.rect(0, 0, w, h, p.cream);
        pt.rect(16, 60, w - 32, 60, p.sand);
        pt.rect(0, 0, 2, h, body);
        pt.rect(w - 2, 0, 2, h, body);
      },
      ny: (pt, w, h) => pt.rect(0, 0, w, h, p.night),
      pz: (pt, w, h) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(2, 2, w - 4, 10, p.night);
        drawText(pt, '9 JULIO', 11, 4, p.amber);
        pt.rect(3, 14, w - 6, 36, p.panel);
        for (let i = 0; i < 12; i++) pt.px(6 + i, 46 - i, p.sky);
        pt.rect(0, 52, w, 4, stripe);
        pt.rect(4, 62, 10, 6, p.cream);
        pt.rect(w - 14, 62, 10, 6, p.cream);
        pt.rect(0, h - 10, w, 10, p.line);
      },
      nz: (pt, w, h) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(6, 14, w - 12, 24, p.panel);
        pt.rect(0, 52, w, 4, stripe);
        pt.rect(4, 62, 10, 6, p.coral);
        pt.rect(w - 14, 62, 10, 6, p.coral);
        pt.rect(0, h - 10, w, 10, p.line);
      },
    },
  };
  return buildModel([bus]);
}
