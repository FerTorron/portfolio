import { describe, expect, it } from 'vitest';
import { BEAM, LAMP_RADIUS, LIGHT_STEPS, beamLevel, lampLevel, lightStep, nearestIndices } from './street-lights';

describe('luz de faroles y faros', () => {
  it('un farol ilumina fuerte debajo y se apaga en su radio, en escalones', () => {
    expect(lightStep(lampLevel(10, 10, 10, 10))).toBe(1);
    expect(lightStep(lampLevel(10, 10, 10 + LAMP_RADIUS / 2, 10))).toBeCloseTo(2 / LIGHT_STEPS);
    expect(lampLevel(10, 10, 10 + LAMP_RADIUS, 10)).toBeCloseTo(0);
    expect(lightStep(lampLevel(10, 10, 10, 10 + LAMP_RADIUS * 0.9))).toBe(0);
    // Solo hay LIGHT_STEPS + 1 valores posibles.
    const steps = new Set(Array.from({ length: 50 }, (_, i) => lightStep(i / 49)));
    expect(steps.size).toBe(LIGHT_STEPS + 1);
  });

  it('un faro ilumina adelante de la trompa, no atrás ni a los costados', () => {
    const auto = { x: 0, z: 0, dirX: 0, dirZ: 1 };
    expect(lightStep(beamLevel(auto, 0, 0.5))).toBe(1);
    expect(beamLevel(auto, 0, 4)).toBeGreaterThan(0);
    expect(beamLevel(auto, 0, -0.5)).toBe(0);
    expect(beamLevel(auto, 0, BEAM.length + 0.1)).toBe(0);
    expect(beamLevel(auto, BEAM.nearHalf + 0.2, 0.2)).toBe(0);
    // Girado: un colectivo que va hacia +x ilumina hacia +x.
    const colectivo = { x: 5, z: 5, dirX: 1, dirZ: 0 };
    expect(beamLevel(colectivo, 7, 5)).toBeGreaterThan(0);
    expect(beamLevel(colectivo, 5, 7)).toBe(0);
  });

  it('elige los más cercanos, en orden, sin pasarse de la distancia', () => {
    const xs = [0, 10, 3, 50, 1];
    const zs = [0, 0, 0, 0, 0];
    expect(nearestIndices(xs, zs, 0, 0, 3)).toEqual([0, 4, 2]);
    expect(nearestIndices(xs, zs, 9, 0, 2)).toEqual([1, 2]);
    expect(nearestIndices(xs, zs, 0, 0, 10, 5)).toEqual([0, 4, 2]);
    expect(nearestIndices([], [], 0, 0, 4)).toEqual([]);
  });
});
