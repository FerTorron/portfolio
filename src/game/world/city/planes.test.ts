import { describe, expect, it } from 'vitest';
import { PLANE, Planes } from './planes';

const DT = 1 / 30;

describe('aviones', () => {
  it('sale uno a los segundos, pasa cerca del jugador y se va', () => {
    const planes = new Planes();
    const player = { x: 70, z: 150 };
    let started = 0;
    let startedAt = -1;
    let closest = Infinity;
    let endedAt = -1;
    for (let t = 0; t < PLANE.firstIn + 20; t += DT) {
      if (planes.update(DT, player.x, player.z)) {
        started++;
        startedAt = t;
      }
      const s = planes.state;
      if (s.active) closest = Math.min(closest, Math.hypot(s.x - player.x, s.z - player.z));
      if (startedAt >= 0 && !s.active && endedAt < 0) endedAt = t;
    }
    expect(started).toBe(1);
    expect(startedAt).toBeGreaterThanOrEqual(PLANE.firstIn - DT);
    expect(closest).toBeLessThan(10);
    expect(endedAt - startedAt).toBeCloseTo((PLANE.span * 2) / PLANE.speed, 0);
  });

  it('entre un avión y el siguiente pasa al menos el mínimo', () => {
    const planes = new Planes();
    const starts: number[] = [];
    for (let t = 0; t < 600; t += DT) if (planes.update(DT, 0, 0)) starts.push(t);
    expect(starts.length).toBeGreaterThan(4);
    for (let i = 1; i < starts.length; i++) {
      expect((starts[i] ?? 0) - (starts[i - 1] ?? 0)).toBeGreaterThanOrEqual((PLANE.span * 2) / PLANE.speed + PLANE.every[0] - 0.1);
    }
  });
});
