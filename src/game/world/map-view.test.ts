import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, clampView, drawScale, fitView, focusOn, mapOrigin, mapToWorld, minZoom, panBy, worldToMap, zoomAt } from './map-view';

const BOUNDS = { originX: -40, originZ: -40, width: 180, depth: 290 };
const SIZE = { width: 1600, height: 1000 };

describe('vista del mapa', () => {
  it('ver todo muestra el mapa entero y centrado', () => {
    const view = fitView(BOUNDS, SIZE);
    const topLeft = worldToMap(BOUNDS.originX, BOUNDS.originZ, view, BOUNDS, SIZE);
    const bottomRight = worldToMap(BOUNDS.originX + BOUNDS.width, BOUNDS.originZ + BOUNDS.depth, view, BOUNDS, SIZE);
    expect(topLeft.x).toBeGreaterThanOrEqual(0);
    expect(topLeft.y).toBeGreaterThanOrEqual(0);
    expect(bottomRight.x).toBeLessThanOrEqual(SIZE.width);
    expect(bottomRight.y).toBeLessThanOrEqual(SIZE.height);
    expect(Math.abs(topLeft.x + bottomRight.x - SIZE.width)).toBeLessThanOrEqual(1);
  });

  it('dibuja con escala y origen enteros', () => {
    const view = { cx: 12.37, cz: 80.91, zoom: 7.4 };
    const o = mapOrigin(view, BOUNDS, SIZE);
    expect(Number.isInteger(o.scale)).toBe(true);
    expect(Number.isInteger(o.x)).toBe(true);
    expect(Number.isInteger(o.y)).toBe(true);
  });

  it('el zoom deja quieto el punto bajo el cursor', () => {
    const view = focusOn(70, 150, 6, BOUNDS, SIZE);
    const before = mapToWorld(1000, 300, view, BOUNDS, SIZE);
    const zoomed = zoomAt(view, 2, 1000, 300, BOUNDS, SIZE);
    const after = worldToMap(before.x, before.z, zoomed, BOUNDS, SIZE);
    expect(drawScale(zoomed, BOUNDS, SIZE)).toBe(12);
    expect(Math.abs(after.x - 1000)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y - 300)).toBeLessThanOrEqual(1);
  });

  it('no se aleja más de ver todo ni se acerca más del máximo', () => {
    const view = focusOn(70, 150, 6, BOUNDS, SIZE);
    expect(zoomAt(view, 0.001, 800, 500, BOUNDS, SIZE).zoom).toBe(minZoom(BOUNDS, SIZE));
    expect(zoomAt(view, 1000, 800, 500, BOUNDS, SIZE).zoom).toBe(MAX_ZOOM);
  });

  it('arrastrar no deja mostrar afuera del mapa', () => {
    const view = panBy(focusOn(70, 150, 10, BOUNDS, SIZE), 1e6, 1e6, BOUNDS, SIZE);
    const topLeft = worldToMap(BOUNDS.originX, BOUNDS.originZ, view, BOUNDS, SIZE);
    expect(topLeft.x).toBeLessThanOrEqual(1);
    expect(topLeft.y).toBeLessThanOrEqual(1);
    const clamped = clampView({ cx: 9999, cz: -9999, zoom: 10 }, BOUNDS, SIZE);
    const bottomRight = worldToMap(BOUNDS.originX + BOUNDS.width, BOUNDS.originZ, clamped, BOUNDS, SIZE);
    expect(bottomRight.x).toBeGreaterThanOrEqual(SIZE.width - 1);
  });

  it('las conversiones son inversas', () => {
    const view = focusOn(40, 100, 9, BOUNDS, SIZE);
    const p = worldToMap(55.5, 120.25, view, BOUNDS, SIZE);
    const back = mapToWorld(p.x, p.y, view, BOUNDS, SIZE);
    expect(back.x).toBeCloseTo(55.5);
    expect(back.z).toBeCloseTo(120.25);
  });
});
