import type { Rect } from '../collision';
import { PEDESTRIAN_ROUTES, avenueToWorldX, seeded, type PedestrianRoute } from './layout';
import { ellipseLoop, emptySample, rectLoop, type LoopPath, type PathSample } from './paths';

/*
 * Peatones dando vueltas por veredas, cantero y costanera. Todos giran en el mismo
 * sentido, así cada lado de la vuelta es una mano: nunca se cruzan de frente. Se
 * frenan detrás de otro peatón y ante el jugador. Lógica pura.
 */

export const PEDESTRIAN_HALF = 0.3;
export const PERSONAL_SPACE = 1.4;
const ACCEL = 5;
const LOOK = 1.5;
const PROBE_STEP = 0.25;
/** Aire extra con el que se detecta al jugador adelante. */
const COURTESY = 0.25;

interface MutableRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Pedestrian {
  readonly route: number;
  readonly maxSpeed: number;
  /** Semilla de su aspecto (colores). */
  readonly look: number;
  distance: number;
  speed: number;
  /** Distancia caminada, para la animación. */
  walked: number;
  moving: boolean;
  readonly sample: PathSample;
  readonly rect: MutableRect;
}

const mod = (value: number, length: number) => ((value % length) + length) % length;

/** Las vueltas por las veredas se abren con la plaza del Obelisco, igual que el piso. */
export const routeLoop = (route: PedestrianRoute) =>
  route.kind === 'ellipse'
    ? ellipseLoop(route.cx, route.cz, route.rx, route.rz)
    : rectLoop(route.x0, route.z0, route.x1, route.z1, avenueToWorldX);

function place(person: Pedestrian, loop: LoopPath) {
  const s = loop.sample(person.distance, person.sample);
  person.rect.minX = s.x - PEDESTRIAN_HALF;
  person.rect.maxX = s.x + PEDESTRIAN_HALF;
  person.rect.minZ = s.z - PEDESTRIAN_HALF;
  person.rect.maxZ = s.z + PEDESTRIAN_HALF;
}

export class Pedestrians {
  readonly people: Pedestrian[] = [];
  readonly rects: Rect[] = [];
  private readonly routes: { loop: LoopPath; people: Pedestrian[] }[];
  private readonly probe = emptySample();

  constructor(routes: readonly PedestrianRoute[] = PEDESTRIAN_ROUTES, seed = 9) {
    const random = seeded(seed);
    this.routes = routes.map((route, routeIndex) => {
      const loop = routeLoop(route);
      const spacing = loop.length / route.count;
      const people: Pedestrian[] = [];
      for (let i = 0; i < route.count; i++) {
        const person: Pedestrian = {
          route: routeIndex,
          maxSpeed: 1.3 + random() * 0.8,
          look: Math.floor(random() * 4096),
          distance: i * spacing + random() * Math.max(0, spacing - PERSONAL_SPACE * 2) * 0.5,
          speed: 0,
          walked: 0,
          moving: false,
          sample: emptySample(),
          rect: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
        };
        place(person, loop);
        people.push(person);
        this.people.push(person);
        this.rects.push(person.rect);
      }
      return { loop, people };
    });
  }

  update(deltaSeconds: number, blockers: readonly Rect[] = []) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    if (dt === 0) return;
    for (const { loop, people } of this.routes) {
      for (let i = 0; i < people.length; i++) {
        const person = people[i];
        const leader = people[(i + 1) % people.length];
        if (!person || !leader) continue;

        let room = Infinity;
        if (leader !== person) room = mod(leader.distance - person.distance, loop.length) - PERSONAL_SPACE;
        const hit = this.blockerAhead(person, loop, blockers);
        if (hit !== null) room = Math.min(room, hit);

        const target = room > 0.3 ? person.maxSpeed : 0;
        person.speed = target < person.speed ? target : Math.min(target, person.speed + ACCEL * dt);
        const advance = Math.min(person.speed * dt, Math.max(0, room));
        person.moving = advance > 1e-4;
        person.walked = person.moving ? person.walked + advance : 0;
        person.distance = mod(person.distance + advance, loop.length);
        place(person, loop);
      }
    }
  }

  /** Cuánto puede avanzar antes de tocar un obstáculo (con un poco de aire), o null. */
  private blockerAhead(person: Pedestrian, loop: LoopPath, blockers: readonly Rect[]): number | null {
    const reach = PEDESTRIAN_HALF + COURTESY;
    const { x, z } = person.sample;
    let nearest = Infinity;
    for (const b of blockers) {
      if (b.minX > x + LOOK + reach || b.maxX < x - LOOK - reach || b.minZ > z + LOOK + reach || b.maxZ < z - LOOK - reach) continue;
      for (let s = PROBE_STEP; s <= LOOK && s < nearest; s += PROBE_STEP) {
        const p = loop.sample(person.distance + s, this.probe);
        if (p.x > b.minX - reach && p.x < b.maxX + reach && p.z > b.minZ - reach && p.z < b.maxZ + reach) {
          nearest = s - PROBE_STEP;
          break;
        }
      }
    }
    return nearest === Infinity ? null : nearest;
  }
}
