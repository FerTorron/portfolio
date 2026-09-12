import type { Rect } from '../collision';
import { AVENUE, PEDESTRIAN_ROUTES, TRAFFIC, avenueToWorldX, seeded, type PedestrianRoute } from './layout';
import { ellipseLoop, emptySample, rectLoop, type LoopPath, type PathSample } from './paths';
import { pedestriansMayCross, secondsToAvenueGreen } from './signals';
import { distanceCrossing } from './traffic';

/*
 * Peatones dando vueltas por veredas, cantero, plaza y costanera. Todos giran en el
 * mismo sentido, así cada lado de la vuelta es una mano: nunca se cruzan de frente.
 * Se frenan detrás de otro peatón y ante el jugador. Los que cruzan la avenida
 * esperan en cada cordón hasta que el semáforo les da paso; si cambia con ellos en la
 * calle, terminan de cruzar esa mano. Lógica pura.
 */

export const PEDESTRIAN_HALF = 0.3;
export const PERSONAL_SPACE = 1.4;
const ACCEL = 5;
const LOOK = 1.5;
const PROBE_STEP = 0.25;
/** Aire extra con el que se detecta al jugador adelante. */
const COURTESY = 0.25;
/** A cuánto del cordón queda el frente de quien espera. */
const GATE_MARGIN = 0.4;

/** Si se puede bajar a la calzada, sabiendo cuántos segundos hacen falta para cruzarla. */
export type WalkFn = (timeSeconds: number, intersection: number, needSeconds: number) => boolean;
const cycleWalk: WalkFn = (time, intersection, need) => {
  const offset = TRAFFIC.lights[intersection]?.offset ?? 0;
  return pedestriansMayCross(time, offset) && secondsToAvenueGreen(time, offset) >= need;
};
/** Ancho de una calzada de la avenida, más un poco de aire. */
const ROAD_CROSS = AVENUE.westRoad[1] - AVENUE.westRoad[0] + 1;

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
  /** Perros que pasea (siguen su recorrido un poco atrás). */
  readonly dogs: number;
  readonly skater: boolean;
  distance: number;
  speed: number;
  /** Distancia caminada, para la animación. */
  walked: number;
  moving: boolean;
  readonly sample: PathSample;
  readonly rect: MutableRect;
}

export interface CrossingGate {
  distance: number;
  intersection: number;
}

const mod = (value: number, length: number) => ((value % length) + length) % length;

/** Las vueltas por las veredas se abren con la plaza del Obelisco, igual que el piso. */
export function routeLoop(route: PedestrianRoute): LoopPath {
  if (route.kind === 'ellipse') return ellipseLoop(route.cx, route.cz, route.rx, route.rz);
  if (route.kind === 'crossing') return rectLoop(route.x0, route.zNorth, route.x1, route.zSouth);
  return rectLoop(route.x0, route.z0, route.x1, route.z1, avenueToWorldX);
}

/** Cordones de las dos manos de la avenida, en el sentido en que se los pisa. */
export function crossingGates(route: PedestrianRoute, loop: LoopPath): CrossingGate[] {
  if (route.kind !== 'crossing') return [];
  const [westRoad0, westRoad1] = AVENUE.westRoad;
  const [eastRoad0, eastRoad1] = AVENUE.eastRoad;
  return [
    // Ida por la senda norte (hacia +x) y vuelta por la sur (hacia -x).
    { distance: distanceCrossing(loop, 'x', westRoad0, true), intersection: route.intersection },
    { distance: distanceCrossing(loop, 'x', eastRoad0, true), intersection: route.intersection },
    { distance: distanceCrossing(loop, 'x', eastRoad1, false), intersection: route.intersection },
    { distance: distanceCrossing(loop, 'x', westRoad1, false), intersection: route.intersection },
  ];
}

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
  private readonly routes: { loop: LoopPath; people: Pedestrian[]; gates: CrossingGate[] }[];
  private readonly probe = emptySample();

  constructor(
    routes: readonly PedestrianRoute[] = PEDESTRIAN_ROUTES,
    seed = 9,
    private readonly walk: WalkFn = cycleWalk,
  ) {
    const random = seeded(seed);
    this.routes = routes.map((route, routeIndex) => {
      const loop = routeLoop(route);
      const spacing = loop.length / route.count;
      const people: Pedestrian[] = [];
      for (let i = 0; i < route.count; i++) {
        const walking = 1.3 + random() * 0.8;
        const person: Pedestrian = {
          route: routeIndex,
          maxSpeed: route.kind === 'rect' && route.speed !== undefined ? route.speed : walking,
          skater: route.kind === 'rect' && route.skater === true,
          look: Math.floor(random() * 4096),
          dogs: i === 0 && route.kind !== 'crossing' ? (route.dogs ?? 0) : 0,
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
      return { loop, people, gates: crossingGates(route, loop) };
    });
  }

  update(deltaSeconds: number, timeSeconds: number, blockers: readonly Rect[] = []) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    if (dt === 0) return;
    for (const { loop, people, gates } of this.routes) {
      for (let i = 0; i < people.length; i++) {
        const person = people[i];
        const leader = people[(i + 1) % people.length];
        if (!person || !leader) continue;

        let room = Infinity;
        if (leader !== person) room = mod(leader.distance - person.distance, loop.length) - PERSONAL_SPACE;
        const hit = this.blockerAhead(person, loop, blockers);
        if (hit !== null) room = Math.min(room, hit);

        for (const gate of gates) {
          if (this.walk(timeSeconds, gate.intersection, ROAD_CROSS / person.maxSpeed)) continue;
          const front = person.distance + PEDESTRIAN_HALF;
          const toGate = mod(gate.distance - front + loop.length / 2, loop.length) - loop.length / 2;
          // Con el frente ya sobre la calle, termina de cruzar esa mano.
          if (toGate < 0 || toGate > 3) continue;
          room = Math.min(room, toGate - GATE_MARGIN);
        }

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

  /**
   * Un punto `back` unidades detrás de la persona sobre su recorrido, corrido `side`
   * hacia la derecha de la marcha: donde va cada perro.
   */
  trail(person: Pedestrian, back: number, side: number, out: PathSample) {
    const route = this.routes[person.route];
    if (!route) return out;
    route.loop.sample(person.distance - back, out);
    out.x -= out.dirZ * side;
    out.z += out.dirX * side;
    return out;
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
