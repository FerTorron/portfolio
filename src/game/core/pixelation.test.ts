import { describe, expect, it } from 'vitest';
import { GRID_MARGIN, computePixelGrid, measureBlockUniformity } from './pixelation';

describe('computePixelGrid', () => {
  it('en 1080p da 480×270 visibles con escala 4', () => {
    const g = computePixelGrid(1920, 1080, 270);
    expect(g.scale).toBe(4);
    expect([g.visibleWidth, g.visibleHeight]).toEqual([480, 270]);
    expect([g.internalWidth, g.internalHeight]).toEqual([480 + 2 * GRID_MARGIN, 270 + 2 * GRID_MARGIN]);
  });

  it.each([
    [1280, 720],
    [1366, 768],
    [1000, 700],
    [2560, 1440],
    [375, 812],
  ])('en %i×%i las dimensiones son pares, cubren la pantalla y el buffer es múltiplo exacto', (w, h) => {
    const g = computePixelGrid(w, h, 270);
    expect(g.visibleWidth % 2).toBe(0);
    expect(g.visibleHeight % 2).toBe(0);
    expect(g.visibleWidth * g.scale).toBeGreaterThanOrEqual(w);
    expect(g.visibleHeight * g.scale).toBeGreaterThanOrEqual(h);
    expect(g.bufferWidth).toBe(g.internalWidth * g.scale);
    expect(g.bufferHeight).toBe(g.internalHeight * g.scale);
  });

  it('en un celular vertical la escala sale del ancho', () => {
    // 390×844 a DPR 2: con la altura daría escala 5 y apenas 156 px de ancho.
    const g = computePixelGrid(780, 1688, 360);
    expect(g.scale).toBe(2);
    expect(g.visibleWidth).toBe(390);
  });
});

describe('measureBlockUniformity', () => {
  it('detecta un bloque con un píxel distinto', () => {
    const grid = computePixelGrid(8, 4, 2); // escala 2
    const pixels = new Uint8Array(grid.bufferWidth * grid.bufferHeight * 4).fill(255);
    expect(measureBlockUniformity(pixels, grid).ratio).toBe(1);
    pixels[0] = 0;
    const result = measureBlockUniformity(pixels, grid);
    expect(result.blocks - result.uniformBlocks).toBe(1);
  });
});
