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
  /** Contornos para el mapa grande. */
  buildings: readonly { x0: number; z0: number; x1: number; z1: number; landmark: boolean }[];
}

export interface MinimapStyle {
  rim: Rgb;
  outside: Rgb;
  player: Rgb;
  playerAlt: Rgb;
  outline: Rgb;
  pin: Rgb;
  pinVisited: Rgb;
  destination: Rgb;
}

export interface MinimapOptions {
  yawDeg?: number;
  /** Destino marcado en el mapa grande. */
  destination?: { x: number; z: number } | null;
}

/** Derecha y abajo de la pantalla, proyectadas sobre el piso, para un giro de cámara. */
function screenAxes(yawDeg: number) {
  const yaw = (yawDeg * Math.PI) / 180;
  return { rx: Math.cos(yaw), rz: -Math.sin(yaw), dx: Math.sin(yaw), dz: Math.cos(yaw) };
}
const RIM = 2;

const PIN = ['.ooo.', 'o###o', 'o###o', 'o###o', '.ooo.'];
const PLAYER = ['..o..', '.o#o.', 'o###o', '.o#o.', '..o..'];
const DESTINATION = ['...o...', '..o#o..', '.o###o.', 'o#####o', '.o###o.', '..o#o..', '...o...'];

export function hexToRgb(hex: string): Rgb {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3 ? [...clean].map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  if (full.length !== 6 || Number.isNaN(value)) throw new Error(`Color inválido: ${hex}`);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function worldToMinimap(dx: number, dz: number, yawDeg = CAMERA_YAW) {
  const a = screenAxes(yawDeg);
  return { u: dx * a.rx + dz * a.rz, v: dx * a.dx + dz * a.dz };
}

export function minimapToWorld(u: number, v: number, yawDeg = CAMERA_YAW) {
  const a = screenAxes(yawDeg);
  return { dx: u * a.rx + v * a.dx, dz: u * a.rz + v * a.dz };
}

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
  { yawDeg = CAMERA_YAW, destination = null }: MinimapOptions = {},
) {
  const center = size / 2;
  const inner = center - RIM;
  const axes = screenAxes(yawDeg);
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
      const col = Math.floor(focusX + du * axes.rx + dv * axes.dx) - data.originX;
      const row = Math.floor(focusZ + du * axes.rz + dv * axes.dz) - data.originZ;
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
    let { u, v } = worldToMinimap(pin.x - focusX, pin.z - focusZ, yawDeg);
    const distance = Math.hypot(u, v);
    if (distance > limit) {
      u *= limit / distance;
      v *= limit / distance;
    }
    stamp(pixels, size, inner, Math.floor(center + u), Math.floor(center + v), PIN, visited.has(pin.id) ? style.pinVisited : style.pin, style.outline);
  }
  if (destination) {
    let { u, v } = worldToMinimap(destination.x - focusX, destination.z - focusZ, yawDeg);
    const distance = Math.hypot(u, v);
    const destinationLimit = inner - 4;
    if (distance > destinationLimit) {
      u *= destinationLimit / distance;
      v *= destinationLimit / distance;
    }
    stamp(pixels, size, inner, Math.floor(center + u), Math.floor(center + v), DESTINATION, style.destination, style.outline);
  }
  stamp(pixels, size, inner, Math.floor(center), Math.floor(center), PLAYER, alt ? style.playerAlt : style.player, style.outline);
}
