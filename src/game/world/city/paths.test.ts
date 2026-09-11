import { describe, expect, it } from 'vitest';
import { avenueLoop, emptySample, rectLoop, type LoopPath } from './paths';

function assertContinuous(path: LoopPath, step = 0.25) {
  const a = emptySample();
  const b = emptySample();
  let maxJump = 0;
  let maxTurn = 0;
  for (let d = 0; d < path.length; d += step) {
    path.sample(d, a);
    path.sample(d + step, b);
    maxJump = Math.max(maxJump, Math.hypot(b.x - a.x, b.z - a.z));
    maxTurn = Math.max(maxTurn, Math.acos(Math.min(1, a.dirX * b.dirX + a.dirZ * b.dirZ)));
  }
  return { maxJump, maxTurn };
}

describe('avenueLoop', () => {
  const loop = avenueLoop(52.5, 87.5, 44, 244);

  it('mide dos rectas más dos semicírculos', () => {
    expect(loop.length).toBeCloseTo(2 * 200 + 2 * Math.PI * 17.5, 6);
  });

  it('empieza subiendo por el carril oeste hacia +z', () => {
    const s = loop.sample(10, emptySample());
    expect(s.x).toBeCloseTo(52.5);
    expect(s.z).toBeCloseTo(54);
    expect(s.dirZ).toBeCloseTo(1);
  });

  it('el giro de abajo pasa por el vértice y baja por el carril este', () => {
    const apex = loop.sample(200 + (Math.PI * 17.5) / 2, emptySample());
    expect(apex.x).toBeCloseTo(70);
    expect(apex.z).toBeCloseTo(244 + 17.5);
    const back = loop.sample(200 + Math.PI * 17.5 + 5, emptySample());
    expect(back.x).toBeCloseTo(87.5);
    expect(back.dirZ).toBeCloseTo(-1);
  });

  it('es continuo: sin saltos ni giros bruscos', () => {
    const { maxJump, maxTurn } = assertContinuous(loop);
    expect(maxJump).toBeLessThanOrEqual(0.25 + 1e-6);
    expect(maxTurn).toBeLessThan(0.1);
  });

  it('da vueltas: la distancia total vuelve al inicio', () => {
    const a = loop.sample(3, emptySample());
    const b = loop.sample(3 + loop.length, emptySample());
    expect(b.x).toBeCloseTo(a.x);
    expect(b.z).toBeCloseTo(a.z);
  });
});

describe('recorridos deformados', () => {
  const bulge = (x: number, z: number) => (z > 100 && z < 140 ? x - 6 * 0.5 * (1 + Math.cos((Math.PI * (z - 120)) / 20)) : x);

  it('la avenida sigue la curva sin saltos y vuelve a su carril', () => {
    const loop = avenueLoop(52.5, 87.5, 44, 244, bulge);
    const { maxJump, maxTurn } = assertContinuous(loop);
    expect(maxJump).toBeLessThanOrEqual(0.25 + 1e-6);
    expect(maxTurn).toBeLessThan(0.12);
    expect(loop.sample(120 - 44, emptySample()).x).toBeCloseTo(46.5, 1);
    expect(loop.sample(10, emptySample()).x).toBeCloseTo(52.5);
    expect(loop.length).toBeGreaterThan(2 * 200 + 2 * Math.PI * 17.5);
  });

  it('una vuelta rectangular también', () => {
    const loop = rectLoop(46, 20, 48, 200, bulge);
    expect(assertContinuous(loop).maxJump).toBeLessThanOrEqual(0.25 + 1e-6);
  });
});

describe('rectLoop', () => {
  it('recorre el perímetro sin saltos', () => {
    const loop = rectLoop(0, 0, 2, 10);
    expect(loop.length).toBeCloseTo(24);
    expect(assertContinuous(loop).maxJump).toBeLessThanOrEqual(0.25 + 1e-6);
  });
});
