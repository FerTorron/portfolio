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
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = false;

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  draw({ ctx, rect, px: (x, y, color) => rect(x, y, 1, 1, color) });
  return canvas;
}

/** Contorno de 1 px alrededor de todo lo opaco (vecindad de 4). */
export function outlineCanvas(canvas: HTMLCanvasElement, color: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  const alpha = ctx.getImageData(0, 0, width, height).data;
  const opaque = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && (alpha[(y * width + x) * 4 + 3] ?? 0) > 0;

  ctx.fillStyle = color;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (opaque(x, y)) continue;
      if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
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
