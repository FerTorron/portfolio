import * as THREE from 'three';

/**
 * Regla 1 (coherencia del píxel): toda textura del juego pasa por acá.
 * Nearest en ambos filtros, sin mipmaps y en sRGB.
 */
export function asPixelTexture<T extends THREE.Texture>(
  texture: T,
  repeat: readonly [number, number] = [1, 1],
): T {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat[0] !== 1 || repeat[1] !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  texture.needsUpdate = true;
  return texture;
}

export function canvasTexture(canvas: HTMLCanvasElement, repeat?: readonly [number, number]) {
  return asPixelTexture(new THREE.CanvasTexture(canvas), repeat);
}

export function isPixelTexture(texture: THREE.Texture): boolean {
  return (
    texture.magFilter === THREE.NearestFilter &&
    texture.minFilter === THREE.NearestFilter &&
    !texture.generateMipmaps
  );
}

export interface Painter {
  ctx: CanvasRenderingContext2D;
  px(x: number, y: number, color: string): void;
  rect(x: number, y: number, w: number, h: number, color: string): void;
}

/** Canvas de w×h píxeles exactos, pintado solo con coordenadas enteras (sin antialias). */
export function paintCanvas(width: number, height: number, draw: (painter: Painter) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // En memoria (no en GPU): casi todos estos canvas pasan por outlineCanvas, que lee los
  // píxeles; leer desde la GPU canvas por canvas era lo que más demoraba la carga.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  draw({ ctx, rect, px: (x, y, color) => rect(x, y, 1, 1, color) });
  return canvas;
}

const rgbaCache = new Map<string, readonly [number, number, number, number]>();

/** Un color CSS como RGBA 0–255, resuelto una vez por el canvas del navegador. */
function rgbaOf(color: string) {
  const cached = rgbaCache.get(color);
  if (cached) return cached;
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!ctx) return [0, 0, 0, 255] as const;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 255] = ctx.getImageData(0, 0, 1, 1).data;
  const rgba = [r, g, b, a] as const;
  rgbaCache.set(color, rgba);
  return rgba;
}

/**
 * Contorno de 1 px alrededor de todo lo opaco (vecindad de 4). Trabaja sobre el buffer y
 * escribe una sola vez: con un fillRect por píxel tardaba ~0,8 s en armar la ciudad.
 * Pintar un color opaco sobre un píxel transparente da ese mismo color, así que escribirlo
 * directo en el buffer es equivalente.
 */
export function outlineCanvas(canvas: HTMLCanvasElement, color: string) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  if (!ctx || width === 0 || height === 0) return;
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const opaque = new Uint8Array(width * height);
  for (let i = 0; i < opaque.length; i++) opaque[i] = (data[i * 4 + 3] ?? 0) > 0 ? 1 : 0;
  const [r, g, b, a] = rgbaOf(color);
  let changed = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (opaque[i]) continue;
      if ((x > 0 && opaque[i - 1]) || (x < width - 1 && opaque[i + 1]) || (y > 0 && opaque[i - width]) || (y < height - 1 && opaque[i + width])) {
        const o = i * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = a;
        changed = true;
      }
    }
  }
  if (changed) ctx.putImageData(image, 0, 0);
}

/** Todas las texturas usadas por materiales bajo `root`, con el nombre del objeto dueño. */
export function collectTextures(root: THREE.Object3D): [string, THREE.Texture][] {
  const found: [string, THREE.Texture][] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) found.push([object.name || object.type, value]);
      }
    }
  });
  return found;
}
