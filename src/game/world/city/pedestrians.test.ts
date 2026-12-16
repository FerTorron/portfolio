import { describe, expect, it } from 'vitest';
import type { Rect } from '../collision';
import { AVENUE, PEDESTRIAN_ROUTES } from './layout';
import { PERSONAL_SPACE, Pedestrians, routeLoop } from './pedestrians';
import { DOWN_SECONDS } from './punch';

const DT = 1 / 30;
const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const lengths = PEDESTRIAN_ROUTES.map((route) => routeLoop(route).length);

function run(crowd: Pedestrians, seconds: number, blockers: Rect[] = [], each?: (t: number) => void) {
  for (let t = 0; t < seconds; t += DT) {
    crowd.update(DT, t, blockers);
    each?.(t);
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

  it('sin paso esperan en el cordón y no quedan en la calzada', () => {
    const crossings = PEDESTRIAN_ROUTES.flatMap((route, i) => (route.kind === 'crossing' ? [i] : []));
    expect(crossings.length).toBeGreaterThan(0);
    const inRoad = (x: number) => (x > AVENUE.westRoad[0] && x < AVENUE.westRoad[1]) || (x > AVENUE.eastRoad[0] && x < AVENUE.eastRoad[1]);
    const crowd = new Pedestrians(PEDESTRIAN_ROUTES, 9, () => false);
    let entered = 0;
    let wasInRoad = crowd.people.map((p) => inRoad(p.sample.x));
    run(crowd, 90, [], () => {
      crowd.people.forEach((p, i) => {
        const now = inRoad(p.sample.x) && crossings.includes(p.route);
        if (now && !wasInRoad[i]) entered++;
        wasInRoad[i] = inRoad(p.sample.x);
      });
    });
    expect(entered).toBe(0);
    const waiting = crowd.people.filter((p) => crossings.includes(p.route));
    for (const p of waiting) {
      expect(inRoad(p.sample.x), `peatón en (${p.sample.x.toFixed(1)}, ${p.sample.z})`).toBe(false);
      expect(p.moving).toBe(false);
    }
  });

  it('con paso cruzan la avenida', () => {
    const crowd = new Pedestrians(PEDESTRIAN_ROUTES, 9, () => true);
    const crossed = new Set<number>();
    run(crowd, 60, [], () => {
      crowd.people.forEach((p, i) => {
        if (PEDESTRIAN_ROUTES[p.route]?.kind === 'crossing' && p.sample.x > AVENUE.median[0] && p.sample.x < AVENUE.median[1]) crossed.add(i);
      });
    });
    expect(crossed.size).toBe(crowd.people.filter((p) => PEDESTRIAN_ROUTES[p.route]?.kind === 'crossing').length);
  });

  it('al que le pegan queda sentado, los de atrás esperan y después sale corriendo', () => {
    const crowd = new Pedestrians();
    run(crowd, 5);
    const route = PEDESTRIAN_ROUTES.findIndex((r) => r.kind === 'rect');
    const victim = crowd.people.find((p) => p.route === route && p.active);
    if (!victim) throw new Error('sin peatón');
    const length = lengths[route] ?? 1;
    const before = victim.distance;
    // Le pegan desde atrás: retrocede hacia adelante en su recorrido, sin pisar a nadie.
    expect(crowd.knock(victim, victim.sample.x - victim.sample.dirX, victim.sample.z - victim.sample.dirZ)).toBe(true);
    expect(crowd.knock(victim)).toBe(false);
    const at = victim.distance;
    expect((((at - before) % length) + length) % length).toBeLessThanOrEqual(0.8 + 1e-6);
    let minGap = Infinity;
    run(crowd, DOWN_SECONDS - 0.1, [], () => {
      const others = crowd.people.filter((p) => p.route === route && p !== victim && p.active);
      for (const other of others) minGap = Math.min(minGap, (((at - other.distance) % length) + length) % length);
    });
    expect(victim.distance).toBe(at);
    expect(minGap).toBeGreaterThanOrEqual(PERSONAL_SPACE - 1e-6);
    run(crowd, 2);
    expect(victim.down).toBe(0);
    expect(victim.speed).toBeGreaterThan(victim.maxSpeed);
  });

  it('en el modo Martín el que cae desaparece en humo y vuelve gente lejos; los de cerca corren', () => {
    const crowd = new Pedestrians();
    run(crowd, 3);
    const [victim, ...rest] = crowd.people.filter((p) => p.active);
    if (!victim) throw new Error('sin peatón');
    crowd.focusX = victim.sample.x;
    crowd.focusZ = victim.sample.z;
    const near = rest.filter((p) => Math.hypot(p.sample.x - victim.sample.x, p.sample.z - victim.sample.z) < 10);
    expect(crowd.kill(victim)).toBe(true);
    crowd.scare(victim.sample.x, victim.sample.z, 10);
    for (const p of near) expect(p.scared).toBeGreaterThan(0);
    run(crowd, 1.5);
    expect(victim.active).toBe(false);
    expect(crowd.consumePoofs()).toHaveLength(1);
    expect(crowd.consumePoofs()).toHaveLength(0);
    // Lejos del jugador vuelve a la calle.
    crowd.focusX = 1e5;
    crowd.focusZ = 1e5;
    run(crowd, 1);
    expect(victim.active).toBe(true);
  });

  it('sin obstáculos todos caminan', () => {
    const crowd = new Pedestrians();
    const walked = crowd.people.map(() => 0);
    let last = crowd.people.map((p) => p.distance);
    // Tres minutos: los que cruzan la avenida pasan buena parte esperando el semáforo.
    run(crowd, 180, [], () => {
      crowd.people.forEach((p, i) => {
        const length = lengths[p.route] ?? 1;
        walked[i] = (walked[i] ?? 0) + ((((p.distance - (last[i] ?? 0)) % length) + length) % length);
      });
      last = crowd.people.map((p) => p.distance);
    });
    expect(Math.min(...walked)).toBeGreaterThan(120);
  });
});
