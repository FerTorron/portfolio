import type { Rect } from '../collision';
import { AVENUE, PEDESTRIAN_ROUTES, TRAFFIC, avenueToWorldX, seeded, type PedestrianRoute } from './layout';
import { ellipseLoop, emptySample, rectLoop, type LoopPath, type PathSample } from './paths';
import { pedestriansMayCross, secondsToAvenueGreen } from './signals';
import { DEAD_SECONDS, DOWN_SECONDS, SCARED_SECONDS, SCARED_SPEED } from './punch';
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
/** Cuánto lo hace retroceder la piña. */
const KNOCKBACK = 0.8;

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
  /** Está en la calle a esta hora; si no, ni se ve ni ocupa lugar. */
  active: boolean;
  /** Camina mientras `rank < density`: con menos gente, los de rank alto se van primero. */
  readonly rank: number;
  /** Segundos que le quedan sentado en el piso después de una piña. */
  down: number;
  /** Segundos que le quedan corriendo asustado, ya levantado. */
  scared: number;
  /** Lo bajaron en el modo Martín: cuando termina `down` desaparece en una nube de humo. */
  dying: boolean;
  readonly sample: PathSample;
  readonly rect: MutableRect;
}

/** Los peatones aparecen o se van (según la hora) solo a esta distancia del jugador. */
const TOGGLE_DISTANCE = 45;
/** Reparte el orden en que se van dentro de cada recorrido. */
const GOLDEN = 0.6180339887;
const HIDDEN = -1e6;

/** Sobre una calzada de la avenida: ahí nadie aparece ni se va (quedaría parado en la calle). */
const inRoad = (x: number) =>
  [AVENUE.westRoad, AVENUE.eastRoad].some(([from, to]) => x > from - PEDESTRIAN_HALF - 0.5 && x < to + PEDESTRIAN_HALF + 0.5);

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
  /** Fracción de gente en la calle (según la hora). */
  density = 1;
  /** Dónde está el jugador: lejos de acá la gente aparece y se va. */
  focusX = Infinity;
  focusZ = Infinity;
  private readonly routes: { loop: LoopPath; people: Pedestrian[]; gates: CrossingGate[] }[];
  private readonly probe = emptySample();
  private poofs: { x: number; z: number }[] = [];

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
          active: true,
          rank: (i * GOLDEN) % 1,
          down: 0,
          scared: 0,
          dying: false,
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
      this.updatePresence(people, loop);
      for (let i = 0; i < people.length; i++) {
        const person = people[i];
        if (!person?.active) continue;
        // Después de una piña: queda sentado (y ocupa su lugar, así los de atrás esperan).
        if (person.down > 0) {
          person.down = Math.max(0, person.down - dt);
          person.speed = 0;
          person.moving = false;
          person.walked = 0;
          // Del modo Martín: se va en una nube de humo y vuelve gente nueva lejos del jugador.
          if (person.down === 0 && person.dying) {
            this.poofs.push({ x: person.sample.x, z: person.sample.z });
            person.dying = false;
            person.scared = 0;
            this.retire(person);
          }
          continue;
        }
        if (person.scared > 0) person.scared = Math.max(0, person.scared - dt);
        // El de adelante se busca por distancia: con gente que aparece y se va, el orden del arreglo no alcanza.
        const leader = this.leaderOf(person, people, loop.length);

        let room = Infinity;
        if (leader) room = mod(leader.distance - person.distance, loop.length) - PERSONAL_SPACE;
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

        const target = room > 0.3 ? person.maxSpeed * (person.scared > 0 ? SCARED_SPEED : 1) : 0;
        person.speed = target < person.speed ? target : Math.min(target, person.speed + ACCEL * dt);
        const advance = Math.min(person.speed * dt, Math.max(0, room));
        person.moving = advance > 1e-4;
        person.walked = person.moving ? person.walked + advance : 0;
        person.distance = mod(person.distance + advance, loop.length);
        place(person, loop);
      }
    }
  }

  /** Fuera de la calle: ni se ve ni ocupa lugar. */
  private retire(person: Pedestrian) {
    person.active = false;
    person.speed = 0;
    person.moving = false;
    person.walked = 0;
    person.rect.minX = HIDDEN;
    person.rect.maxX = HIDDEN;
    person.rect.minZ = HIDDEN;
    person.rect.maxZ = HIDDEN;
  }

  /**
   * Le pegaron desde (fromX, fromZ): retrocede un poco sobre su recorrido, lejos de quien le
   * pegó y sin meterse en el lugar de otro, se sienta en el piso un rato y después sale corriendo.
   */
  knock(person: Pedestrian, fromX = person.sample.x, fromZ = person.sample.z) {
    return this.hit(person, fromX, fromZ, DOWN_SECONDS, false);
  }

  /** Modo Martín: cae, queda un momento en el piso y desaparece en una nube de humo. */
  kill(person: Pedestrian, fromX = person.sample.x, fromZ = person.sample.z) {
    return this.hit(person, fromX, fromZ, DEAD_SECONDS, true);
  }

  /** Los que están cerca de un tiro salen corriendo. */
  scare(x: number, z: number, radius: number) {
    for (const person of this.people) {
      if (!person.active || person.down > 0) continue;
      if (Math.hypot(person.sample.x - x, person.sample.z - z) <= radius) person.scared = SCARED_SECONDS;
    }
  }

  /** Nubes de humo de los que desaparecieron desde la última consulta. */
  consumePoofs() {
    const poofs = this.poofs;
    this.poofs = [];
    return poofs;
  }

  private hit(person: Pedestrian, fromX: number, fromZ: number, seconds: number, dying: boolean) {
    if (!person.active || person.down > 0) return false;
    const route = this.routes[person.route];
    if (route) {
      const { loop, people } = route;
      const away = (person.sample.x - fromX) * person.sample.dirX + (person.sample.z - fromZ) * person.sample.dirZ >= 0 ? 1 : -1;
      let room = KNOCKBACK;
      for (const other of people) {
        if (other === person || !other.active) continue;
        const gap = away > 0 ? mod(other.distance - person.distance, loop.length) : mod(person.distance - other.distance, loop.length);
        room = Math.min(room, gap - PERSONAL_SPACE);
      }
      if (room > 0) {
        person.distance = mod(person.distance + away * room, loop.length);
        place(person, loop);
      }
    }
    person.down = seconds;
    person.dying = dying;
    person.scared = dying ? 0 : SCARED_SECONDS;
    person.speed = 0;
    person.moving = false;
    person.walked = 0;
    return true;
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

  /**
   * Se va quien sobra según `density` y vuelve quien falta, siempre lejos del jugador y
   * nunca sobre la calzada. Vuelve solo con lugar adelante y atrás.
   */
  private updatePresence(people: readonly Pedestrian[], loop: LoopPath) {
    for (const person of people) {
      const wanted = person.rank < this.density;
      if (wanted === person.active || inRoad(person.sample.x)) continue;
      if (Math.hypot(person.sample.x - this.focusX, person.sample.z - this.focusZ) < TOGGLE_DISTANCE) continue;
      if (!wanted) {
        this.retire(person);
        continue;
      }
      const roomy = people.every(
        (other) =>
          other === person ||
          !other.active ||
          Math.abs(mod(other.distance - person.distance + loop.length / 2, loop.length) - loop.length / 2) >= PERSONAL_SPACE * 2,
      );
      if (!roomy) continue;
      person.active = true;
      place(person, loop);
    }
  }

  /** La persona en la calle más cercana adelante sobre el recorrido, o null si va sola. */
  private leaderOf(person: Pedestrian, people: readonly Pedestrian[], length: number) {
    let leader: Pedestrian | null = null;
    let nearest = Infinity;
    for (const other of people) {
      if (other === person || !other.active) continue;
      const ahead = mod(other.distance - person.distance, length);
      if (ahead < nearest) {
        nearest = ahead;
        leader = other;
      }
    }
    return leader;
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
