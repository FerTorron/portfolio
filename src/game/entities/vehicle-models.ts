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
 *
 * Cada cara pinta además un segundo atlas con lo que brilla de noche (faros, luces
 * traseras, ventanillas del colectivo): es el emissiveMap del material, apagado de día.
 */

/** `glow` pinta sobre el atlas de luces, con las mismas coordenadas de la cara. */
type FacePainter = (painter: Painter, w: number, h: number, glow: Painter) => void;

interface BoxSpec {
  w: number;
  h: number;
  l: number;
  /** Corrimiento lateral del centro (0 si se omite). */
  x?: number;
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
  const offset = (painter: Painter, r: Region): Painter => ({
    ctx: painter.ctx,
    px: (x, y, c) => painter.px(r.x + x, r.y + y, c),
    rect: (x, y, w, h, c) => painter.rect(r.x + x, r.y + y, w, h, c),
  });
  let canvas: HTMLCanvasElement | undefined;
  const glowCanvas = paintCanvas(atlasW, atlasH, (glow) => {
    canvas = paintCanvas(atlasW, atlasH, (painter) => {
      for (const row of regions) {
        for (const r of row) r.paint(offset(painter, r), r.w, r.h, offset(glow, r));
      }
    });
  });
  if (!canvas) throw new Error('No se pudo pintar el vehículo');

  const parts = boxes.map((box, index) => {
    const geometry = new THREE.BoxGeometry(box.w, box.h, box.l).translate(box.x ?? 0, box.y + box.h / 2, box.z);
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
  const material = new THREE.MeshLambertMaterial({
    map: canvasTexture(canvas),
    emissiveMap: canvasTexture(glowCanvas),
    emissive: new THREE.Color(1, 1, 1),
    emissiveIntensity: 0,
  });
  return { geometry, material, length, width };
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

const plain = (color: string): FacePainter => (pt, w, h) => pt.rect(0, 0, w, h, color);

/** Parte baja de un auto: laterales, trompa con faros y cola con luces. `top` pinta el techo de la caja. */
function carLower(p: Palette, body: string, top: FacePainter): BoxSpec {
  return {
    w: 3.25,
    h: 1.625,
    l: 7,
    y: 0,
    z: 0,
    faces: {
      // En +x la trompa (+z) queda a la izquierda de la imagen; en -x, a la derecha.
      px: (pt, w, h) => carSide(pt, w, h, p, body, true),
      nx: (pt, w, h) => carSide(pt, w, h, p, body, false),
      py: top,
      ny: plain(p.night),
      pz: (pt, w, h, glow) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(3, 8, 8, 5, p.cream);
        pt.rect(w - 11, 8, 8, 5, p.cream);
        pt.rect(14, 10, w - 28, 3, p.line);
        pt.rect(0, h - 5, w, 5, p.line);
        glow.rect(3, 8, 8, 5, p.cream);
        glow.rect(w - 11, 8, 8, 5, p.cream);
      },
      nz: (pt, w, h, glow) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(3, 8, 8, 4, p.coral);
        pt.rect(w - 11, 8, 8, 4, p.coral);
        pt.rect(0, h - 5, w, 5, p.line);
        glow.rect(3, 8, 8, 4, p.pink);
        glow.rect(w - 11, 8, 8, 4, p.pink);
      },
    },
  };
}

/** Auto de dos volúmenes. `body` es un color de la paleta. */
export function createCarModel(p: Palette, body: string): VehicleModel {
  const lower = carLower(p, body, (pt, w, h) => {
    pt.rect(0, 0, w, h, body);
    pt.rect(0, 0, w, 1, p.cream);
  });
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
      ny: plain(p.night),
      pz: (pt, w, h) => windshield(pt, w, h, p, body),
      nz: (pt, w, h) => windshield(pt, w, h, p, body),
    },
  };
  return buildModel([lower, cabin]);
}

/**
 * Descapotable de Miami: sin techo, se ven los asientos desde arriba. En la cara de
 * arriba la fila 0 de la imagen es la cola (-z) y la última, la trompa.
 */
export function createConvertibleModel(p: Palette, body: string): VehicleModel {
  const lower = carLower(p, body, (pt, w, h) => {
    pt.rect(0, 0, w, h, body);
    pt.rect(0, 0, w, 1, p.cream);
    // Habitáculo abierto entre el baúl y el capó.
    pt.rect(4, 24, w - 8, 46, p.line);
    pt.rect(6, 28, w - 12, 12, p.peach);
    pt.rect(6, 50, 18, 12, p.peach);
    pt.rect(w - 24, 50, 18, 12, p.peach);
    pt.rect(9, 65, 10, 2, p.night);
    pt.rect(0, 22, w, 2, p.cream);
  });
  const glass: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.cream);
    pt.rect(2, 1, w - 4, h - 1, p.panel);
    for (let i = 0; i < 4; i++) pt.px(5 + i, h - 2 - Math.floor(i / 2), p.sky);
  };
  const windshieldBox: BoxSpec = {
    w: 2.875,
    h: 0.5,
    l: 0.125,
    y: 1.625,
    z: 0.95,
    faces: { px: plain(p.cream), nx: plain(p.cream), py: plain(p.cream), ny: plain(p.night), pz: glass, nz: glass },
  };
  const headrest = (x: number): BoxSpec => ({
    w: 0.625,
    h: 0.375,
    l: 0.25,
    x,
    y: 1.625,
    z: -0.3,
    faces: { px: plain(p.peach), nx: plain(p.peach), py: plain(p.peach), ny: plain(p.night), pz: plain(p.peach), nz: plain(p.orange) },
  });
  return buildModel([lower, windshieldBox, headrest(-0.7), headrest(0.7)]);
}

/** Torso, cabeza y mochila cuadrada roja (sin marca) de un repartidor; `under` es la altura del asiento. */
function deliveryRider(p: Palette, under: number, head: string, back: number): BoxSpec[] {
  const jacket: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.pink);
    pt.rect(0, h - 2, w, 2, p.line);
  };
  const bag: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.pink);
    pt.rect(0, 0, w, 2, p.coral);
    pt.rect(1, 3, w - 2, 1, p.coral);
  };
  return [
    {
      w: 0.75,
      h: 0.875,
      l: 0.5,
      y: under,
      z: back + 0.5,
      faces: { px: jacket, nx: jacket, py: plain(p.pink), ny: plain(p.line), pz: jacket, nz: jacket },
    },
    {
      w: 0.5,
      h: 0.5,
      l: 0.5,
      y: under + 0.875,
      z: back + 0.625,
      faces: {
        px: plain(head),
        nx: plain(head),
        py: plain(head),
        ny: plain(p.line),
        pz: (pt, w, h) => {
          pt.rect(0, 0, w, h, head);
          pt.rect(1, 2, w - 2, 3, p.night);
        },
        nz: plain(head),
      },
    },
    { w: 0.875, h: 0.875, l: 0.625, y: under + 0.125, z: back, faces: { px: bag, nx: bag, py: plain(p.coral), ny: plain(p.line), pz: bag, nz: bag } },
  ];
}

/** Repartidor en moto: moto negra con carenado coral y faro, y el repartidor con casco. */
export function createDeliveryMotoModel(p: Palette, helmet: string): VehicleModel {
  const side: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.line);
    pt.rect(8, 1, w - 16, 6, p.coral);
    wheel(pt, 7, h, 5, p);
    wheel(pt, w - 7, h, 5, p);
  };
  return buildModel([
    {
      w: 0.5,
      h: 0.875,
      l: 2.25,
      y: 0,
      z: 0,
      faces: {
        px: side,
        nx: side,
        py: (pt, w, h) => {
          pt.rect(0, 0, w, h, p.night);
          pt.rect(1, 10, w - 2, 12, p.line);
        },
        ny: plain(p.night),
        pz: (pt, w, h, glow) => {
          pt.rect(0, 0, w, h, p.night);
          pt.rect(2, 2, 4, 3, p.cream);
          glow.rect(2, 2, 4, 3, p.cream);
        },
        nz: (pt, w, h, glow) => {
          pt.rect(0, 0, w, h, p.night);
          pt.rect(2, 3, 4, 2, p.coral);
          glow.rect(2, 3, 4, 2, p.pink);
        },
      },
    },
    ...deliveryRider(p, 0.875, helmet, -0.875),
  ]);
}

/** Repartidor en bici: cuadro teal con ruedas finas y el repartidor con gorra. */
export function createDeliveryBikeModel(p: Palette): VehicleModel {
  const side: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.line);
    for (const cx of [6, w - 6]) {
      for (let a = 0; a < 16; a++) {
        const angle = (a / 16) * Math.PI * 2;
        pt.px(cx + Math.round(Math.cos(angle) * 5), h - 6 + Math.round(Math.sin(angle) * 5), p.night);
      }
    }
    pt.rect(6, 5, w - 12, 1, p.teal);
    pt.rect(w / 2 - 1, 3, 1, 6, p.teal);
  };
  return buildModel([
    { w: 0.25, h: 0.875, l: 1.875, y: 0, z: 0, faces: { px: side, nx: side, py: plain(p.teal), ny: plain(p.line), pz: plain(p.line), nz: plain(p.line) } },
    ...deliveryRider(p, 0.75, p.cream, -0.625),
  ]);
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

/** Voluta de fileteado porteño de 9×7 px; `mirror` la da vuelta para alternar. */
const CURL = ['..####...', '.#....#..', '#..##..#.', '#.#..#.#.', '#..#..#..', '.#....#.#', '..####..#'];

function curl(pt: Painter, x: number, y: number, color: string, accent: string, mirror: boolean) {
  CURL.forEach((row, gy) => {
    for (let gx = 0; gx < row.length; gx++) {
      if (row[gx] !== '#') continue;
      pt.px(mirror ? x + row.length - 1 - gx : x + gx, y + gy, gy === 3 && gx === 3 ? accent : color);
    }
  });
}

/**
 * Colectivo porteño en colores Miami, con franjas art decó. Con `fileteado`, el clásico
 * colectivo negro con volutas y filetes de colores.
 */
export function createBusModel(p: Palette, body: string, stripe: string, { fileteado = false } = {}): VehicleModel {
  // Se maneja por la derecha: las puertas van solo del lado derecho (-x con la trompa hacia +z), el del cordón.
  const side = (pt: Painter, w: number, h: number, glow: Painter, frontLeft: boolean, doors: boolean) => {
    pt.rect(0, 0, w, h, body);
    pt.rect(0, 0, w, 6, p.cream);
    // Banda de ventanillas, con luz adentro de noche
    pt.rect(0, 14, w, 30, p.cream);
    for (let x = 8; x < w - 8; x += 28) {
      pt.rect(x, 16, 24, 26, p.panel);
      for (let i = 0; i < 8; i++) pt.px(x + 3 + i, 38 - i, p.sky);
      glow.rect(x, 16, 24, 26, p.amber);
    }
    // Franjas art decó
    pt.rect(0, 52, w, 4, stripe);
    pt.rect(0, 58, w, 2, p.cream);
    pt.rect(0, 62, w, 2, stripe);
    if (fileteado) {
      pt.rect(0, 45, w, 1, p.teal);
      for (let x = 6, i = 0; x < w - 12; x += 22, i++) {
        curl(pt, x, 66, i % 2 === 0 ? p.amber : p.cream, p.pink, i % 2 === 1);
      }
      pt.rect(0, 75, w, 1, p.teal);
    }
    // Puertas: la de adelante y la del medio
    if (doors) {
      const doorA = frontLeft ? 14 : w - 34;
      const doorB = Math.round(w / 2) - 10;
      for (const x of [doorA, doorB]) {
        pt.rect(x, 16, 20, h - 26, p.panel);
        pt.rect(x + 9, 16, 2, h - 26, p.line);
      }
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
      px: (pt, w, h, glow) => side(pt, w, h, glow, true, false),
      nx: (pt, w, h, glow) => side(pt, w, h, glow, false, true),
      py: (pt, w, h) => {
        pt.rect(0, 0, w, h, p.cream);
        pt.rect(16, 60, w - 32, 60, p.sand);
        pt.rect(0, 0, 2, h, body);
        pt.rect(w - 2, 0, 2, h, body);
      },
      ny: plain(p.night),
      pz: (pt, w, h, glow) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(2, 2, w - 4, 10, p.night);
        drawText(pt, '9 JULIO', 11, 4, p.amber);
        drawText(glow, '9 JULIO', 11, 4, p.amber);
        pt.rect(3, 14, w - 6, 36, p.panel);
        for (let i = 0; i < 12; i++) pt.px(6 + i, 46 - i, p.sky);
        pt.rect(0, 52, w, 4, stripe);
        if (fileteado) {
          pt.rect(2, 12, w - 4, 1, p.amber);
          curl(pt, 16, 57, p.cream, p.pink, false);
          curl(pt, w - 25, 57, p.cream, p.pink, true);
        }
        pt.rect(4, 62, 10, 6, p.cream);
        pt.rect(w - 14, 62, 10, 6, p.cream);
        glow.rect(4, 62, 10, 6, p.cream);
        glow.rect(w - 14, 62, 10, 6, p.cream);
        pt.rect(0, h - 10, w, 10, p.line);
      },
      nz: (pt, w, h, glow) => {
        pt.rect(0, 0, w, h, body);
        pt.rect(6, 14, w - 12, 24, p.panel);
        pt.rect(0, 52, w, 4, stripe);
        if (fileteado) curl(pt, Math.round(w / 2) - 4, 40, p.amber, p.pink, false);
        pt.rect(4, 62, 10, 6, p.coral);
        pt.rect(w - 14, 62, 10, 6, p.coral);
        glow.rect(4, 62, 10, 6, p.pink);
        glow.rect(w - 14, 62, 10, 6, p.pink);
        pt.rect(0, h - 10, w, 10, p.line);
      },
    },
  };
  return buildModel([bus]);
}
