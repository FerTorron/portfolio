import { describe, expect, it } from 'vitest';
import { hexToRgb, minimapToWorld, renderMinimap, worldToMinimap, type MinimapData, type MinimapStyle, type Rgb } from './minimap';

const STYLE: MinimapStyle = {
  rim: [1, 1, 1],
  outside: [2, 2, 2],
  player: [3, 3, 3],
  playerAlt: [4, 4, 4],
  outline: [5, 5, 5],
  pin: [6, 6, 6],
  pinVisited: [7, 7, 7],
  destination: [8, 8, 8],
};

function flatMap(width: number, depth: number, rgb: Rgb, pins: MinimapData['pins'] = []): MinimapData {
  const colors = new Uint8Array(width * depth * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set(rgb, i);
  return { width, depth, originX: 0, originZ: 0, colors, pins, buildings: [] };
}

const pixelAt = (pixels: Uint8ClampedArray, size: number, x: number, y: number) => {
  const i = (y * size + x) * 4;
  return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
};

describe('minimapa', () => {
  it('arriba en el minimapa es arriba en la pantalla', () => {
    // Con la cámara a 45°, caminar hacia -x/-z sube en pantalla y (+1, -1) va a la derecha.
    const up = worldToMinimap(-1, -1);
    expect(up.u).toBeCloseTo(0);
    expect(up.v).toBeLessThan(0);
    const right = worldToMinimap(1, -1);
    expect(right.u).toBeGreaterThan(0);
    expect(right.v).toBeCloseTo(0);
  });

  it('gira con la cámara', () => {
    // Con la cámara del otro lado (225°), caminar hacia +x/+z es subir en pantalla.
    const up = worldToMinimap(1, 1, 225);
    expect(up.u).toBeCloseTo(0);
    expect(up.v).toBeLessThan(0);

    const size = 48;
    const data = flatMap(64, 64, [10, 20, 30]);
    for (let z = 43; z <= 45; z++) for (let x = 43; x <= 45; x++) data.colors.set([200, 0, 0], (z * 64 + x) * 3);
    const pixels = new Uint8Array(size * size * 4);
    const clamped = new Uint8ClampedArray(pixels.buffer);
    renderMinimap(clamped, size, data, 32.5, 32.5, STYLE, new Set(), false, { yawDeg: 225 });
    const target = worldToMinimap(44.5 - 32.5, 44.5 - 32.5, 225);
    expect(target.v).toBeLessThan(0);
    expect(pixelAt(clamped, size, Math.floor(size / 2 + target.u), Math.floor(size / 2 + target.v))).toEqual([200, 0, 0, 255]);
  });

  it('las dos transformaciones son inversas', () => {
    const { u, v } = worldToMinimap(3.5, -7.25);
    const back = minimapToWorld(u, v);
    expect(back.dx).toBeCloseTo(3.5);
    expect(back.dz).toBeCloseTo(-7.25);
  });

  it('pinta cada tile donde corresponde y deja transparente fuera del círculo', () => {
    const size = 48;
    const data = flatMap(64, 64, [10, 20, 30]);
    // Un bloque rojo de 3×3 tiles alrededor de (35, 20).
    for (let z = 19; z <= 21; z++) for (let x = 34; x <= 36; x++) data.colors.set([200, 0, 0], (z * 64 + x) * 3);
    const pixels = new Uint8ClampedArray(size * size * 4);
    renderMinimap(pixels, size, data, 32.5, 32.5, STYLE, new Set(), false);

    const { u, v } = worldToMinimap(35.5 - 32.5, 20.5 - 32.5);
    expect(pixelAt(pixels, size, Math.floor(size / 2 + u), Math.floor(size / 2 + v))).toEqual([200, 0, 0, 255]);
    expect(pixelAt(pixels, size, 0, 0)[3]).toBe(0);
    expect(pixelAt(pixels, size, size / 2, 1)).toEqual([1, 1, 1, 255]);
  });

  it('un lugar lejano queda pegado al borde, adentro del círculo', () => {
    const size = 48;
    const data = flatMap(64, 64, [10, 20, 30], [{ id: 'lejos', x: 500, z: 500 }]);
    const pixels = new Uint8ClampedArray(size * size * 4);
    renderMinimap(pixels, size, data, 32, 32, STYLE, new Set(), false);
    const pinPixels: [number, number][] = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) if (pixelAt(pixels, size, x, y)[0] === STYLE.pin[0]) pinPixels.push([x, y]);
    }
    expect(pinPixels.length).toBeGreaterThan(0);
    for (const [x, y] of pinPixels) expect(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2)).toBeLessThanOrEqual(size / 2 - 2);
    // (+1, +1) está abajo en pantalla: el pin queda en la mitad de abajo.
    expect(Math.min(...pinPixels.map(([, y]) => y))).toBeGreaterThan(size / 2);
  });

  it('marca distinto los lugares visitados', () => {
    const size = 48;
    const data = flatMap(64, 64, [10, 20, 30], [{ id: 'visto', x: 40, z: 32 }]);
    const pixels = new Uint8ClampedArray(size * size * 4);
    renderMinimap(pixels, size, data, 32, 32, STYLE, new Set(['visto']), false);
    const { u, v } = worldToMinimap(8, 0);
    expect(pixelAt(pixels, size, Math.floor(size / 2 + u), Math.floor(size / 2 + v)).slice(0, 3)).toEqual([...STYLE.pinVisited]);
  });

  it('marca el destino, aunque esté lejos', () => {
    const size = 48;
    const data = flatMap(64, 64, [10, 20, 30]);
    const pixels = new Uint8ClampedArray(size * size * 4);
    renderMinimap(pixels, size, data, 32, 32, STYLE, new Set(), false, { destination: { x: -400, z: -400 } });
    let found = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (pixelAt(pixels, size, x, y)[0] !== STYLE.destination[0]) continue;
        found++;
        // (-1, -1) está arriba en pantalla: el destino queda pegado al borde de arriba.
        expect(y).toBeLessThan(size / 2);
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it('lee colores hex', () => {
    expect(hexToRgb('#ff2e88')).toEqual([255, 46, 136]);
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
  });
});
