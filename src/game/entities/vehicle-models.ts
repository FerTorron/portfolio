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
  // alphaTest: lo que una cara no pinta queda hueco (ruedas redondas, cuadro de la bici).
  const material = new THREE.MeshLambertMaterial({
    map: canvasTexture(canvas),
    emissiveMap: canvasTexture(glowCanvas),
    emissive: new THREE.Color(1, 1, 1),
    emissiveIntensity: 0,
    alphaTest: 0.5,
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
  // El que maneja, del lado izquierdo (+x con la trompa hacia +z): camisa celeste y anteojos de sol.
  const driverX = 0.7;
  const shirt = p.sky;
  const driver: BoxSpec[] = [
    { w: 0.75, h: 0.625, l: 0.5, x: driverX, y: 1.375, z: 0.1, faces: { px: plain(shirt), nx: plain(shirt), py: plain(shirt), ny: plain(p.line), pz: plain(shirt), nz: plain(shirt) } },
    {
      w: 0.5,
      h: 0.5,
      l: 0.5,
      x: driverX,
      y: 2,
      z: 0.1,
      faces: {
        px: headSide(p, p.peach, p.night),
        nx: headSide(p, p.peach, p.night),
        py: plain(p.night),
        ny: plain(p.line),
        pz: (pt, w, h) => {
          pt.rect(0, 0, w, h, p.peach);
          pt.rect(0, 0, w, 2, p.night);
          pt.rect(1, 3, w - 2, 2, p.night);
          pt.px(2, 3, p.sky);
        },
        nz: plain(p.night),
      },
    },
    // Brazos hacia el volante.
    { w: 0.625, h: 0.1875, l: 0.5, x: driverX, y: 1.6875, z: 0.5, faces: { px: plain(shirt), nx: plain(shirt), py: armsTop(shirt, p.peach), ny: plain(p.line), pz: plain(p.peach), nz: plain(shirt) } },
    { w: 0.5, h: 0.125, l: 0.125, x: driverX, y: 1.8125, z: 0.75, faces: { px: plain(p.night), nx: plain(p.night), py: plain(p.night), ny: plain(p.night), pz: plain(p.night), nz: plain(p.night) } },
  ];
  return buildModel([lower, windshieldBox, headrest(-0.7), headrest(0.7), ...driver]);
}

/** Cabeza de costado: pelo arriba y atrás, piel en la cara. */
const headSide =
  (p: Palette, skin: string, hair: string): FacePainter =>
  (pt, w, h) => {
    pt.rect(0, 0, w, h, skin);
    pt.rect(0, 0, w, 3, hair);
    pt.px(Math.floor(w / 2), 4, p.night);
  };

/** Brazos vistos desde arriba: dos tiras con las manos al final (la última fila es la trompa). */
const armsTop =
  (sleeve: string, skin: string): FacePainter =>
  (pt, w, h) => {
    const arm = Math.max(2, Math.floor((w - 2) / 2));
    for (const x of [0, w - arm]) {
      pt.rect(x, 0, arm, h, sleeve);
      pt.rect(x, h - 2, arm, 2, skin);
    }
  };

/** Rueda de costado sobre fondo transparente: goma, llanta y buje, o rayos si es de bici. */
const wheelSide =
  (p: Palette, spokes: boolean): FacePainter =>
  (pt, w, h) => {
    const r = Math.min(w, h) / 2;
    const tire = spokes ? 1.5 : 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
        if (d > r) continue;
        if (d > r - tire) pt.px(x, y, p.night);
        else if (!spokes) pt.px(x, y, d < r * 0.4 ? p.cream : p.line);
        else if (d < 1.2 || x === Math.floor(w / 2) || y === Math.floor(h / 2)) pt.px(x, y, p.cream);
      }
    }
  };

/** Caja con todas las caras de un color. */
const solid = (color: string, bottom = color) => ({ px: plain(color), nx: plain(color), py: plain(color), ny: plain(bottom), pz: plain(color), nz: plain(color) });

/** Campera de repartidor con una franja reflectiva. */
const jacketFace =
  (p: Palette, jacket: string): FacePainter =>
  (pt, w, h) => {
    pt.rect(0, 0, w, h, jacket);
    pt.rect(0, Math.floor(h * 0.55), w, 1, p.amber);
  };

/** Mochila cuadrada roja (sin marca) de un repartidor. */
function deliveryBag(p: Palette, w: number, h: number, l: number, y: number, z: number): BoxSpec {
  const side: FacePainter = (pt, fw, fh) => {
    pt.rect(0, 0, fw, fh, p.pink);
    pt.rect(0, 0, fw, 2, p.coral);
    pt.rect(1, Math.floor(fh / 2), fw - 2, 1, p.coral);
  };
  const lid: FacePainter = (pt, fw, fh) => {
    pt.rect(0, 0, fw, fh, p.coral);
    pt.rect(2, 2, fw - 4, fh - 4, p.pink);
  };
  return { w, h, l, y, z, faces: { px: side, nx: side, py: lid, ny: plain(p.line), pz: side, nz: side } };
}

/**
 * Repartidor en moto: dos ruedas redondas, cuerpo coral con tanque, carenado con faro y
 * manubrio, y el repartidor sentado con las manos en el manubrio, casco con visera y la
 * mochila atrás. La trompa mira a +z.
 */
export function createDeliveryMotoModel(p: Palette, helmet: string): VehicleModel {
  const wheelBox = (z: number): BoxSpec => ({
    w: 0.25,
    h: 0.75,
    l: 0.75,
    y: 0,
    z,
    faces: { px: wheelSide(p, false), nx: wheelSide(p, false), py: plain(p.night), ny: plain(p.night), pz: plain(p.night), nz: plain(p.night) },
  });
  const bodySide: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.coral);
    pt.rect(0, 0, w, 1, p.line);
    pt.rect(Math.floor(w / 2) - 4, h - 4, 8, 4, p.night);
  };
  // Campera violeta: la oscura se perdía contra el asfalto.
  const jacket = jacketFace(p, p.violet);
  return buildModel([
    wheelBox(0.75),
    wheelBox(-0.75),
    {
      w: 0.375,
      h: 0.5,
      l: 1.375,
      y: 0.375,
      z: 0,
      faces: {
        px: bodySide,
        nx: bodySide,
        // Arriba: asiento atrás (primeras filas) y tanque adelante.
        py: (pt, w, h) => {
          pt.rect(0, 0, w, h, p.coral);
          pt.rect(0, 0, w, Math.floor(h / 2), p.line);
        },
        ny: plain(p.night),
        pz: plain(p.coral),
        nz: (pt, w, h, glow) => {
          pt.rect(0, 0, w, h, p.coral);
          pt.rect(1, 2, w - 2, 2, p.pink);
          glow.rect(1, 2, w - 2, 2, p.pink);
        },
      },
    },
    {
      w: 0.5,
      h: 0.5,
      l: 0.25,
      y: 0.625,
      z: 0.875,
      faces: {
        px: plain(p.coral),
        nx: plain(p.coral),
        py: plain(p.coral),
        ny: plain(p.night),
        pz: (pt, w, h, glow) => {
          pt.rect(0, 0, w, h, p.night);
          pt.rect(2, 2, 4, 3, p.cream);
          glow.rect(2, 2, 4, 3, p.cream);
        },
        nz: plain(p.night),
      },
    },
    { w: 0.875, h: 0.125, l: 0.125, y: 1.125, z: 0.75, faces: solid(p.line) },
    // Piernas sentadas, torso, brazos al manubrio y cabeza con casco.
    { w: 0.625, h: 0.375, l: 0.875, y: 0.75, z: -0.125, faces: solid(p.night) },
    { w: 0.625, h: 0.75, l: 0.5, y: 1, z: -0.25, faces: { px: jacket, nx: jacket, py: plain(p.violet), ny: plain(p.line), pz: jacket, nz: jacket } },
    { w: 0.75, h: 0.25, l: 0.625, y: 1.375, z: 0.375, faces: { px: plain(p.violet), nx: plain(p.violet), py: armsTop(p.violet, p.night), ny: plain(p.line), pz: plain(p.night), nz: plain(p.violet) } },
    {
      w: 0.5,
      h: 0.5,
      l: 0.5,
      y: 1.75,
      z: -0.2,
      faces: {
        px: plain(helmet),
        nx: plain(helmet),
        py: (pt, w, h) => {
          pt.rect(0, 0, w, h, helmet);
          pt.rect(Math.floor(w / 2) - 1, 0, 2, h, p.coral);
        },
        ny: plain(p.line),
        pz: (pt, w, h) => {
          pt.rect(0, 0, w, h, helmet);
          pt.rect(1, 2, w - 2, 4, p.night);
          pt.px(2, 3, p.sky);
        },
        nz: plain(helmet),
      },
    },
    deliveryBag(p, 0.75, 0.75, 0.625, 1.125, -0.8),
  ]);
}

/**
 * Repartidor en bici: ruedas finas con rayos (se ve a través), cuadro turquesa, manubrio,
 * y el repartidor pedaleando con gorra y la mochila atrás.
 */
export function createDeliveryBikeModel(p: Palette): VehicleModel {
  const wheelBox = (z: number): BoxSpec => ({
    w: 0.125,
    h: 0.875,
    l: 0.875,
    y: 0,
    z,
    faces: { px: wheelSide(p, true), nx: wheelSide(p, true), py: plain(p.night), ny: plain(p.night), pz: plain(p.night), nz: plain(p.night) },
  });
  // Cuadro: caño de arriba y caño diagonal, lo demás hueco.
  const frame: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, 1, p.teal);
    for (let x = 0; x < w; x++) pt.px(x, Math.min(h - 1, Math.floor((x / (w - 1)) * (h - 1))), p.teal);
  };
  const jacket = jacketFace(p, p.teal);
  const cap: FacePainter = (pt, w, h) => {
    pt.rect(0, 0, w, h, p.sand);
    pt.rect(0, 0, w, 3, p.cream);
    pt.rect(0, 3, w, 1, p.night);
  };
  return buildModel([
    wheelBox(0.5),
    wheelBox(-0.5),
    { w: 0.125, h: 0.375, l: 0.875, y: 0.375, z: 0, faces: { px: frame, nx: frame, py: plain(p.teal), ny: plain(p.teal), pz: plain(p.teal), nz: plain(p.teal) } },
    { w: 0.625, h: 0.125, l: 0.125, y: 0.875, z: 0.5, faces: solid(p.line) },
    { w: 0.5, h: 0.5, l: 0.375, y: 0.375, z: -0.05, faces: solid(p.night) },
    { w: 0.625, h: 0.75, l: 0.5, y: 0.875, z: -0.2, faces: { px: jacket, nx: jacket, py: plain(p.teal), ny: plain(p.line), pz: jacket, nz: jacket } },
    { w: 0.625, h: 0.25, l: 0.5, y: 1.25, z: 0.2, faces: { px: plain(p.teal), nx: plain(p.teal), py: armsTop(p.teal, p.sand), ny: plain(p.line), pz: plain(p.sand), nz: plain(p.teal) } },
    {
      w: 0.5,
      h: 0.5,
      l: 0.5,
      y: 1.625,
      z: -0.15,
      faces: {
        px: cap,
        nx: cap,
        py: plain(p.cream),
        ny: plain(p.line),
        pz: (pt, w, h) => {
          cap(pt, w, h, pt);
          pt.px(2, 5, p.night);
          pt.px(w - 3, 5, p.night);
        },
        nz: (pt, w, h) => {
          pt.rect(0, 0, w, h, p.night);
          pt.rect(0, 0, w, 3, p.cream);
        },
      },
    },
    deliveryBag(p, 0.75, 0.75, 0.5, 1, -0.68),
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
