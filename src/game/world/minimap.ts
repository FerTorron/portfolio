import { CAMERA_YAW } from '@/game/core/camera';

/*
 * Minimapa circular: el mapa de tiles a un píxel por unidad, girado como la cámara
 * (arriba en el minimapa es arriba en la pantalla). Se pinta píxel por píxel sobre un
 * ImageData: muestreo nearest exacto, sin el serrucho de rotar una imagen ya hecha.
 * Lógica pura, testeada en minimap.test.ts.
 */

export type Rgb = readonly [number, number, number];

export interface MinimapData {
  width: number;
  depth: number;
  originX: number;
  originZ: number;
  /** RGB por tile; fila = z, columna = x. */
  colors: Uint8Array;
  pins: readonly { id: string; x: number; z: number }[];
}

export interface MinimapStyle {
  rim: Rgb;
  outside: Rgb;
  player: Rgb;
  playerAlt: Rgb;
  outline: Rgb;
  pin: Rgb;
  pinVisited: Rgb;
}

const YAW = (CAMERA_YAW * Math.PI) / 180;
/** Derecha y abajo de la pantalla, proyectadas sobre el piso. */
const RIGHT = { x: Math.cos(YAW), z: -Math.sin(YAW) };
const DOWN = { x: Math.sin(YAW), z: Math.cos(YAW) };
const RIM = 2;

const PIN = ['.ooo.', 'o###o', 'o###o', 'o###o', '.ooo.'];
const PLAYER = ['..o..', '.o#o.', 'o###o', '.o#o.', '..o..'];

export function hexToRgb(hex: string): Rgb {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3 ? [...clean].map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  if (full.length !== 6 || Number.isNaN(value)) throw new Error(`Color inválido: ${hex}`);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export const worldToMinimap = (dx: number, dz: number) => ({
  u: dx * RIGHT.x + dz * RIGHT.z,
  v: dx * DOWN.x + dz * DOWN.z,
});

export const minimapToWorld = (u: number, v: number) => ({
  dx: u * RIGHT.x + v * DOWN.x,
  dz: u * RIGHT.z + v * DOWN.z,
});

function put(pixels: Uint8ClampedArray, i: number, rgb: Rgb) {
  pixels[i] = rgb[0];
  pixels[i + 1] = rgb[1];
  pixels[i + 2] = rgb[2];
  pixels[i + 3] = 255;
}

function stamp(pixels: Uint8ClampedArray, size: number, inner: number, cx: number, cy: number, mask: readonly string[], fill: Rgb, outline: Rgb) {
  const half = Math.floor(mask.length / 2);
  const center = size / 2;
  mask.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const px = cx + x - half;
      const py = cy + y - half;
      if (px < 0 || py < 0 || px >= size || py >= size) continue;
      if (Math.hypot(px + 0.5 - center, py + 0.5 - center) > inner) continue;
      put(pixels, (py * size + px) * 4, ch === '#' ? fill : outline);
    }
  });
}

/** Pinta el minimapa centrado en el foco. `alt` alterna el color del jugador (parpadeo). */
export function renderMinimap(
  pixels: Uint8ClampedArray,
  size: number,
  data: MinimapData,
  focusX: number,
  focusZ: number,
  style: MinimapStyle,
  visited: ReadonlySet<string>,
  alt: boolean,
) {
  const center = size / 2;
  const inner = center - RIM;
  for (let v = 0; v < size; v++) {
    for (let u = 0; u < size; u++) {
      const i = (v * size + u) * 4;
      const du = u + 0.5 - center;
      const dv = v + 0.5 - center;
      const distance = Math.hypot(du, dv);
      if (distance > center) {
        pixels[i + 3] = 0;
        continue;
      }
      if (distance > inner) {
        put(pixels, i, style.rim);
        continue;
      }
      const { dx, dz } = minimapToWorld(du, dv);
      const col = Math.floor(focusX + dx) - data.originX;
      const row = Math.floor(focusZ + dz) - data.originZ;
      if (col < 0 || row < 0 || col >= data.width || row >= data.depth) {
        put(pixels, i, style.outside);
        continue;
      }
      const k = (row * data.width + col) * 3;
      put(pixels, i, [data.colors[k] ?? 0, data.colors[k + 1] ?? 0, data.colors[k + 2] ?? 0]);
    }
  }

  // Los lugares fuera de alcance quedan pegados al borde, señalando hacia dónde están.
  const limit = inner - 3;
  for (const pin of data.pins) {
    let { u, v } = worldToMinimap(pin.x - focusX, pin.z - focusZ);
    const distance = Math.hypot(u, v);
    if (distance > limit) {
      u *= limit / distance;
      v *= limit / distance;
    }
    stamp(pixels, size, inner, Math.floor(center + u), Math.floor(center + v), PIN, visited.has(pin.id) ? style.pinVisited : style.pin, style.outline);
  }
  stamp(pixels, size, inner, Math.floor(center), Math.floor(center), PLAYER, alt ? style.playerAlt : style.player, style.outline);
}
