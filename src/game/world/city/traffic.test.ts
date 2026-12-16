import { describe, expect, it } from 'vitest';
import type { Rect } from '../collision';
import { BUS_STOPS, TRAFFIC } from './layout';
import { Traffic, laneLoop, stopLines, wrapSigned, type Vehicle } from './traffic';

const DT = 1 / 30;
const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const mod = (value: number, length: number) => ((value % length) + length) % length;
const avenueLoops = TRAFFIC.lanes.map((lane) => {
  const loop = laneLoop(lane);
  return { loop, stops: stopLines(lane, loop) };
});

function run(traffic: Traffic, seconds: number, blockers: Rect[] = [], each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    traffic.update(DT, t, blockers);
    each?.();
  }
}

describe('tránsito', () => {
  it('los vehículos de un circuito nunca se pisan', () => {
    const traffic = new Traffic();
    const byLane = new Map<number, Vehicle[]>();
    for (const v of traffic.vehicles) byLane.set(v.lane, [...(byLane.get(v.lane) ?? []), v]);
    let minGap = Infinity;
    run(traffic, 180, [], () => {
      for (const [lane, list] of byLane) {
        const length = traffic.loopLengths[lane] ?? 1;
        const active = list.filter((v) => v.active).sort((a, b) => a.distance - b.distance);
        active.forEach((v, i) => {
          const leader = active[(i + 1) % active.length];
          if (!leader || leader === v) return;
          minGap = Math.min(minGap, mod(leader.distance - v.distance, length) - (leader.length + v.length) / 2);
        });
      }
    });
    expect(minGap).toBeGreaterThan(0);
  });

  it('con el semáforo en rojo nadie cruza la línea y todos terminan detenidos', () => {
    const traffic = new Traffic(TRAFFIC.lanes, () => 'rojo');
    const toLines = (v: Vehicle) => {
      const lane = avenueLoops[v.lane];
      if (!lane) return [];
      return lane.stops.map((s) => wrapSigned(s.distance - (v.distance + v.length / 2), lane.loop.length));
    };
    let previous = traffic.vehicles.map(toLines);
    let crossings = 0;
    run(traffic, 150, [], () => {
      const current = traffic.vehicles.map(toLines);
      current.forEach((lines, i) => {
        lines.forEach((now, k) => {
          const before = previous[i]?.[k] ?? 0;
          if (before >= 0 && before < 5 && now < 0) crossings++;
        });
      });
      previous = current;
    });
    expect(crossings).toBe(0);
    expect(Math.max(...traffic.vehicles.map((v) => v.speed))).toBeLessThan(0.01);
  });

  it('frena ante el jugador parado en el carril sin tocarlo', () => {
    const traffic = new Traffic();
    // Un lugar libre del carril 0 (sube por x = 52,5) entre dos cruces.
    let blocker: Rect | null = null;
    for (let z = 70; z < 85 && !blocker; z += 1) {
      const candidate = { minX: 52.1, maxX: 52.9, minZ: z, maxZ: z + 0.8 };
      const expanded = { minX: candidate.minX - 3, maxX: candidate.maxX + 3, minZ: candidate.minZ - 9, maxZ: candidate.maxZ + 9 };
      if (!traffic.vehicles.some((v) => overlap(v.rect, expanded))) blocker = candidate;
    }
    expect(blocker).not.toBeNull();
    if (!blocker) return;
    const b = blocker;
    let touches = 0;
    run(traffic, 120, [b], () => {
      for (const v of traffic.vehicles) if (overlap(v.rect, b)) touches++;
    });
    expect(touches).toBe(0);
    const waiting = traffic.vehicles.filter(
      (v) => v.lane === 0 && v.speed < 0.01 && Math.abs(v.sample.x - 52.5) < 0.01 && v.sample.z < b.minZ && v.sample.z > b.minZ - 12,
    );
    expect(waiting.length).toBe(1);
  });

  it('sin obstáculos el tránsito circula', () => {
    const traffic = new Traffic();
    const travelled = traffic.vehicles.map(() => 0);
    let last = traffic.vehicles.map((v) => v.distance);
    run(traffic, 240, [], () => {
      traffic.vehicles.forEach((v, i) => {
        const length = traffic.loopLengths[v.lane] ?? 1;
        travelled[i] = (travelled[i] ?? 0) + mod(v.distance - (last[i] ?? 0), length);
      });
      last = traffic.vehicles.map((v) => v.distance);
    });
    expect(Math.min(...travelled)).toBeGreaterThan(300);
  });

  it('la avenida y la transversal no se chocan en los cruces', () => {
    const traffic = new Traffic();
    let crashes = 0;
    run(traffic, 240, [], () => {
      for (const a of traffic.vehicles) {
        if (a.group !== 'transversal') continue;
        for (const b of traffic.vehicles) if (b.group === 'avenida' && overlap(a.rect, b.rect)) crashes++;
      }
    });
    expect(crashes).toBe(0);
  });

  it('los colectivos paran en todas las paradas', () => {
    const traffic = new Traffic();
    const boarded = BUS_STOPS.map(() => false);
    run(traffic, 300, [], () => {
      traffic.stopBoarding.forEach((boarding, i) => {
        if (boarding) boarded[i] = true;
      });
    });
    expect(boarded).toEqual(BUS_STOPS.map(() => true));
  });

  it('con poco tránsito circulan menos, entran y salen lejos del jugador y no se pisan', () => {
    const traffic = new Traffic();
    const focus = { x: 70, z: 150 };
    traffic.focusX = focus.x;
    traffic.focusZ = focus.z;
    traffic.density = 0.3;
    const wasActive = traffic.vehicles.map((v) => v.active);
    const byLane = new Map<number, Vehicle[]>();
    for (const v of traffic.vehicles) byLane.set(v.lane, [...(byLane.get(v.lane) ?? []), v]);
    let toggledInSight = 0;
    let minGap = Infinity;
    run(traffic, 240, [], () => {
      traffic.vehicles.forEach((v, i) => {
        if (v.active !== wasActive[i] && Math.hypot(v.sample.x - focus.x, v.sample.z - focus.z) < 40) toggledInSight++;
        wasActive[i] = v.active;
      });
      for (const [lane, list] of byLane) {
        const length = traffic.loopLengths[lane] ?? 1;
        const active = list.filter((v) => v.active).sort((a, b) => a.distance - b.distance);
        if (active.length < 2) continue;
        active.forEach((v, i) => {
          const next = active[(i + 1) % active.length];
          if (next) minGap = Math.min(minGap, mod(next.distance - v.distance, length) - (next.length + v.length) / 2);
        });
      }
    });
    expect(traffic.vehicles.filter((v) => v.active).length).toBeLessThan(traffic.vehicles.length * 0.5);
    expect(traffic.vehicles.filter((v) => !v.active).every((v) => v.rect.minX < -1000)).toBe(true);
    expect(toggledInSight).toBe(0);
    expect(minGap).toBeGreaterThan(0);

    traffic.density = 1;
    run(traffic, 400);
    expect(traffic.vehicles.every((v) => v.active)).toBe(true);
  });

  it('la caja de cada vehículo en recta mide lo que el modelo', () => {
    const traffic = new Traffic();
    for (const v of traffic.vehicles) {
      if (!v.active || Math.abs(v.sample.dirZ) !== 1) continue;
      expect(v.rect.maxX - v.rect.minX).toBeCloseTo(v.width);
      expect(v.rect.maxZ - v.rect.minZ).toBeCloseTo(v.length);
    }
  });
});

describe('modo Martín', () => {
  it('un auto que vuela con la bazuca vuelve a entrar lejos del jugador', () => {
    const traffic = new Traffic();
    run(traffic, 2);
    const car = traffic.vehicles.find((v) => v.active && v.kind === 'auto');
    if (!car) throw new Error('sin auto');
    const { x, z } = car.sample;
    traffic.focusX = x;
    traffic.focusZ = z;
    expect(traffic.destroy(car)).toBe(true);
    expect(traffic.destroy(car)).toBe(false);
    expect(car.rect.minX).toBeLessThan(-1e5);
    run(traffic, 1);
    expect(car.active).toBe(true);
    expect(Math.hypot(car.sample.x - x, car.sample.z - z)).toBeGreaterThan(40);
  });
});
