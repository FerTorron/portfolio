import { describe, expect, it } from 'vitest';
import type { Rect } from '../collision';
import { PEDESTRIAN_ROUTES } from './layout';
import { PERSONAL_SPACE, Pedestrians, routeLoop } from './pedestrians';

const DT = 1 / 30;
const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const lengths = PEDESTRIAN_ROUTES.map((route) => routeLoop(route).length);

function run(crowd: Pedestrians, seconds: number, blockers: Rect[] = [], each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    crowd.update(DT, blockers);
    each?.();
  }
}

describe('peatones', () => {
  it('mantienen distancia con el de adelante', () => {
    const crowd = new Pedestrians();
    let minGap = Infinity;
    run(crowd, 120, [], () => {
      PEDESTRIAN_ROUTES.forEach((_, route) => {
        const people = crowd.people.filter((p) => p.route === route);
        const length = lengths[route] ?? 1;
        people.forEach((p, i) => {
          const leader = people[(i + 1) % people.length];
          if (!leader || leader === p) return;
          minGap = Math.min(minGap, (((leader.distance - p.distance) % length) + length) % length);
        });
      });
    });
    expect(minGap).toBeGreaterThanOrEqual(PERSONAL_SPACE - 1e-6);
  });

  it('se frenan ante el jugador sin atravesarlo', () => {
    const crowd = new Pedestrians();
    // Vereda oeste: por x = 46 caminan hacia -z.
    let blocker: Rect | null = null;
    for (let z = 100; z < 200 && !blocker; z += 2) {
      const candidate = { minX: 45.6, maxX: 46.4, minZ: z, maxZ: z + 0.8 };
      const expanded = { minX: 44, maxX: 50, minZ: z - 3, maxZ: z + 3.8 };
      if (!crowd.people.some((p) => overlap(p.rect, expanded))) blocker = candidate;
    }
    expect(blocker).not.toBeNull();
    if (!blocker) return;
    const b = blocker;
    let touches = 0;
    run(crowd, 400, [b], () => {
      for (const p of crowd.people) if (overlap(p.rect, b)) touches++;
    });
    expect(touches).toBe(0);
    const waiting = crowd.people.filter((p) => p.route === 0 && !p.moving && Math.abs(p.sample.x - 46) < 0.01 && p.sample.z > b.maxZ);
    expect(waiting.length).toBeGreaterThan(0);
  });

  it('sin obstáculos todos caminan', () => {
    const crowd = new Pedestrians();
    const walked = crowd.people.map(() => 0);
    let last = crowd.people.map((p) => p.distance);
    run(crowd, 120, [], () => {
      crowd.people.forEach((p, i) => {
        const length = lengths[p.route] ?? 1;
        walked[i] = (walked[i] ?? 0) + ((((p.distance - (last[i] ?? 0)) % length) + length) % length);
      });
      last = crowd.people.map((p) => p.distance);
    });
    expect(Math.min(...walked)).toBeGreaterThan(120);
  });
});
