import { describe, expect, it } from 'vitest';
import type { Rect } from '../collision';
import { TRAFFIC } from './layout';
import { Traffic, laneLoop, stopLines, wrapSigned, type Vehicle } from './traffic';

const DT = 1 / 30;
const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const loops = TRAFFIC.lanes.map((lane) => {
  const loop = laneLoop(lane);
  return { loop, stops: stopLines(lane, loop) };
});

function run(traffic: Traffic, seconds: number, blockers: Rect[] = [], each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    traffic.update(DT, t, blockers);
    each?.();
  }
}

const lengthOf = (v: Vehicle) => loops[v.lane]?.loop.length ?? 1;

describe('tránsito', () => {
  it('los vehículos de un carril nunca se pisan', () => {
    const traffic = new Traffic();
    let minGap = Infinity;
    run(traffic, 180, [], () => {
      for (let lane = 0; lane < TRAFFIC.lanes.length; lane++) {
        const inLane = traffic.vehicles.filter((v) => v.lane === lane);
        inLane.forEach((v, i) => {
          const leader = inLane[(i + 1) % inLane.length];
          if (!leader || leader === v) return;
          const length = lengthOf(v);
          const gap = (((leader.distance - v.distance) % length) + length) % length - (leader.length + v.length) / 2;
          minGap = Math.min(minGap, gap);
        });
      }
    });
    expect(minGap).toBeGreaterThan(0);
  });

  it('con el semáforo en rojo nadie cruza la línea y todos terminan detenidos', () => {
    const traffic = new Traffic(TRAFFIC.lanes, () => 'rojo');
    const toLines = (v: Vehicle) => {
      const lane = loops[v.lane];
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
    for (let z = 90; z < 120 && !blocker; z += 1) {
      const candidate = { minX: 52.1, maxX: 52.9, minZ: z, maxZ: z + 0.8 };
      const expanded = { minX: candidate.minX - 3, maxX: candidate.maxX + 3, minZ: candidate.minZ - 6, maxZ: candidate.maxZ + 6 };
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
        const length = lengthOf(v);
        travelled[i] = (travelled[i] ?? 0) + ((((v.distance - (last[i] ?? 0)) % length) + length) % length);
      });
      last = traffic.vehicles.map((v) => v.distance);
    });
    expect(Math.min(...travelled)).toBeGreaterThan(400);
  });

  it('la caja de cada vehículo en recta mide lo que el modelo', () => {
    const traffic = new Traffic();
    for (const v of traffic.vehicles) {
      if (Math.abs(v.sample.dirZ) !== 1) continue;
      expect(v.rect.maxX - v.rect.minX).toBeCloseTo(v.width);
      expect(v.rect.maxZ - v.rect.minZ).toBeCloseTo(v.length);
    }
  });
});
