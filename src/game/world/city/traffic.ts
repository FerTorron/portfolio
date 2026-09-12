import type { Rect } from '../collision';
import { AVENUE, BUS_STOPS, TRAFFIC, avenueToWorldX, seeded, type TrafficLane, type VehicleKind } from './layout';
import { LoopPath, avenueLoop, emptySample, type PathSample } from './paths';
import { secondsToAvenueGreen, signalState, type LightState, type SignalPhase } from './signals';

/*
 * Tránsito de Vice Aires. Cada carril de la 9 de Julio es un circuito cerrado: baja
 * por la mano oeste, pega la vuelta fuera del mapa, sube por la mano este y gira
 * frente a la costanera. Aparte hay un circuito de mano única por dos transversales
 * y las calles laterales. Sin adelantamientos: cada vehículo sigue al de adelante,
 * respeta los semáforos, espera a los peatones y al jugador, y los colectivos paran
 * en sus paradas. Lógica pura, testeada en traffic.test.ts.
 */

export const VEHICLE_DIMENSIONS: Record<VehicleKind, { length: number; width: number }> = {
  auto: { length: 7, width: 3.25 },
  colectivo: { length: 15, width: 4 },
};

/** Variantes por tipo; traffic-view arma un modelo por cada una (descapotable y fileteado incluidos). */
export const VARIANTS: Record<VehicleKind, number> = { auto: 6, colectivo: 3 };

const ACCEL = 3.5;
/** Frenado cómodo con el que se calcula la velocidad permitida. */
const BRAKE = 7;
const EMERGENCY_BRAKE = 30;
const MIN_GAP = 2.5;
const STOP_MARGIN = 0.4;
const LOOKAHEAD = 18;
const PROBE_STEP = 0.5;
const PROBE_COUNT = Math.floor(LOOKAHEAD / PROBE_STEP) + 1;
/** Aire adelante de cada punto sondeado: mayor que PROBE_STEP para no dejar huecos. */
const FRONT_CLEARANCE = 0.8;
/** Aire a los costados: poco, así alguien parado en el cordón no frena el carril. */
const SIDE_CLEARANCE = 0.3;
/** Segundos frenado por alguien antes de tocar bocina. */
const HONK_AFTER = 0.9;
/** Segundos que un colectivo queda en la parada y desde cuándo la gente sube. */
const BUS_DWELL = 4;
const BOARDING_AFTER = 1.5;
/** Los vehículos entran o salen de circulación (según la hora) solo a esta distancia del jugador: nunca a la vista. */
const TOGGLE_DISTANCE = 48;
/** Aire libre adelante y atrás que necesita un vehículo para volver a circular. */
const REENTRY_GAP = 10;
/** Reparte el orden de salida dentro de cada circuito: con poco tránsito quedan espaciados. */
const GOLDEN = 0.6180339887;
const HIDDEN = -1e6;

export type TrafficGroup = 'avenida' | 'transversal';
export type LightFn = (timeSeconds: number, light: number, phase: SignalPhase) => LightState;

const cycleLights: LightFn = (time, light, phase) => signalState(phase, time, TRAFFIC.lights[light]?.offset ?? 0);

/** Segundos que le quedan a la transversal antes de que la avenida tenga verde. */
export type ClearanceFn = (timeSeconds: number, light: number) => number;
const cycleClearance: ClearanceFn = (time, light) => secondsToAvenueGreen(time, TRAFFIC.lights[light]?.offset ?? 0);

/** De la línea de espera hasta que la cola del auto sale de la última calzada de la avenida. */
const CROSS_CLEAR = AVENUE.eastRoad[1] + 0.3 + VEHICLE_DIMENSIONS.auto.length - (AVENUE.westSidewalk[0] - 1);
/** Lo que tarda en acelerar desde parado y en ir detrás de otro auto, con aire. */
const CROSS_START = 4;

interface MutableRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Vehicle {
  /** Índice del circuito. */
  readonly lane: number;
  readonly group: TrafficGroup;
  readonly kind: VehicleKind;
  readonly variant: number;
  readonly length: number;
  readonly width: number;
  readonly maxSpeed: number;
  /** Distancia del centro sobre el circuito. */
  distance: number;
  speed: number;
  /** Tiempo detenido por alguien adelante y si ya tocó bocina en esta frenada. */
  blockedFor: number;
  honked: boolean;
  /** Última parada atendida (-1 ninguna) y tiempo en la parada actual. */
  servedStop: number;
  dwell: number;
  /** Circula a esta hora; si no, ni se ve ni ocupa lugar. */
  active: boolean;
  /** Circula mientras `rank < density`: con menos tránsito, los de rank alto salen primero. */
  readonly rank: number;
  readonly sample: PathSample;
  /** Caja alineada a los ejes que ocupa; es obstáculo para el jugador. */
  readonly rect: MutableRect;
}

export interface StopLine {
  distance: number;
  light: number;
  phase: SignalPhase;
}

export interface BusStopMark {
  distance: number;
  stop: number;
}

interface Circuit {
  loop: LoopPath;
  stops: StopLine[];
  busStops: BusStopMark[];
  vehicles: Vehicle[];
  group: TrafficGroup;
}

const mod = (value: number, length: number) => ((value % length) + length) % length;
/** Distancia con signo sobre un circuito, entre -length/2 y length/2. */
export const wrapSigned = (value: number, length: number) => mod(value + length / 2, length) - length / 2;

/** Los carriles rodean la plaza del Obelisco: se abren con la misma curva que el piso. */
export function laneLoop(lane: TrafficLane) {
  return avenueLoop(lane.westX, lane.eastX, TRAFFIC.zStart, TRAFFIC.zEnd, avenueToWorldX);
}

/** Circuito de mano única: transversal A hacia +x, lateral este, transversal C hacia -x y lateral oeste. */
export function crossLoop() {
  const { northZ, southZ, westX, eastX } = TRAFFIC.cross.path;
  const r = 3;
  return new LoopPath([
    { kind: 'line', x0: westX + r, z0: northZ, x1: eastX - r, z1: northZ },
    { kind: 'arc', cx: eastX - r, cz: northZ + r, r, a0: -Math.PI / 2, a1: 0 },
    { kind: 'line', x0: eastX, z0: northZ + r, x1: eastX, z1: southZ - r },
    { kind: 'arc', cx: eastX - r, cz: southZ - r, r, a0: 0, a1: Math.PI / 2 },
    { kind: 'line', x0: eastX - r, z0: southZ, x1: westX + r, z1: southZ },
    { kind: 'arc', cx: westX + r, cz: southZ - r, r, a0: Math.PI / 2, a1: Math.PI },
    { kind: 'line', x0: westX, z0: southZ - r, x1: westX, z1: northZ + r },
    { kind: 'arc', cx: westX + r, cz: northZ + r, r, a0: Math.PI, a1: (3 * Math.PI) / 2 },
  ]);
}

/** Primera distancia del circuito en la que se cruza un valor de x o z avanzando en el sentido pedido. */
export function distanceCrossing(loop: LoopPath, axis: 'x' | 'z', value: number, positive: boolean) {
  const previous = loop.sample(0, emptySample());
  const current = emptySample();
  for (let d = 0.25; d <= loop.length; d += 0.25) {
    loop.sample(d, current);
    const before = axis === 'x' ? previous.x : previous.z;
    const now = axis === 'x' ? current.x : current.z;
    const dir = axis === 'x' ? current.dirX : current.dirZ;
    const crossed = positive ? before < value && now >= value : before > value && now <= value;
    if (crossed && Math.abs(dir) > 0.5 && Math.sign(dir) === (positive ? 1 : -1)) return d;
    previous.x = current.x;
    previous.z = current.z;
  }
  throw new Error(`El circuito nunca cruza ${axis} = ${value}`);
}

/**
 * Dónde tiene que quedar la trompa en cada semáforo de la avenida, como distancia
 * sobre el circuito. Se busca sobre el recorrido real: frente a la plaza las rectas
 * se curvan y miden más.
 */
export function stopLines(_lane: TrafficLane, loop: LoopPath): StopLine[] {
  return TRAFFIC.lights.flatMap((light, index) => [
    { distance: distanceCrossing(loop, 'z', light.stopNorthbound, true), light: index, phase: 'avenida' as const },
    { distance: distanceCrossing(loop, 'z', light.stopSouthbound, false), light: index, phase: 'avenida' as const },
  ]);
}

export function crossStopLines(loop: LoopPath): StopLine[] {
  return TRAFFIC.cross.stops.map((stop) => ({
    distance: distanceCrossing(loop, 'x', stop.x, stop.towardsPositiveX),
    light: stop.intersection,
    phase: 'transversal' as const,
  }));
}

/** Dónde queda la trompa de un colectivo con el refugio a la altura de su centro. */
export function busStopMarks(loop: LoopPath): BusStopMark[] {
  const half = VEHICLE_DIMENSIONS.colectivo.length / 2;
  return BUS_STOPS.map((stop, index) => ({
    distance: stop.side === 'west' ? distanceCrossing(loop, 'z', stop.z + half, true) : distanceCrossing(loop, 'z', stop.z - half, false),
    stop: index,
  }));
}

function place(vehicle: Vehicle, loop: LoopPath) {
  const s = loop.sample(vehicle.distance, vehicle.sample);
  const halfLength = vehicle.length / 2;
  const halfWidth = vehicle.width / 2;
  const extentX = Math.abs(s.dirX) * halfLength + Math.abs(s.dirZ) * halfWidth;
  const extentZ = Math.abs(s.dirZ) * halfLength + Math.abs(s.dirX) * halfWidth;
  vehicle.rect.minX = s.x - extentX;
  vehicle.rect.maxX = s.x + extentX;
  vehicle.rect.minZ = s.z - extentZ;
  vehicle.rect.maxZ = s.z + extentZ;
}

/** Fuera de circulación la caja se va lejos: no frena a nadie ni la ve el jugador. */
function hide(rect: MutableRect) {
  rect.minX = HIDDEN;
  rect.maxX = HIDDEN;
  rect.minZ = HIDDEN;
  rect.maxZ = HIDDEN;
}

export class Traffic {
  readonly vehicles: Vehicle[] = [];
  readonly rects: Rect[] = [];
  /** Largo de cada circuito, por índice (el `lane` de cada vehículo). */
  readonly loopLengths: number[] = [];
  /** Por parada: hay un colectivo detenido hace rato y la gente está subiendo. */
  readonly stopBoarding: boolean[] = BUS_STOPS.map(() => false);
  /** Vehículos que tocaron bocina desde la última consulta; quien los reproduce vacía la lista. */
  readonly honkers: Vehicle[] = [];
  /** Multiplica la velocidad máxima: con lluvia se anda más despacio. */
  speedFactor = 1;
  /** Fracción de vehículos que circulan (según la hora). */
  density = 1;
  /** Dónde está el jugador: lejos de acá los vehículos entran y salen de circulación. */
  focusX = Infinity;
  focusZ = Infinity;
  private readonly circuits: Circuit[] = [];
  private readonly groupRects: Record<TrafficGroup, Rect[]> = { avenida: [], transversal: [] };
  private readonly probe = emptySample();
  private readonly probes = new Float64Array(PROBE_COUNT * 4);
  private probesReady = false;

  constructor(
    lanes: readonly TrafficLane[] = TRAFFIC.lanes,
    private readonly lights: LightFn = cycleLights,
    seed = 5,
    crossCount: number = TRAFFIC.cross.count,
    private readonly clearance: ClearanceFn = cycleClearance,
  ) {
    const random = seeded(seed);
    for (const lane of lanes) {
      const loop = laneLoop(lane);
      const busStops = lane.kind === 'colectivo' ? busStopMarks(loop) : [];
      this.addCircuit('avenida', loop, stopLines(lane, loop), busStops, lane.kind, lane.count, lane.speed, random);
    }
    if (crossCount > 0) {
      const loop = crossLoop();
      this.addCircuit('transversal', loop, crossStopLines(loop), [], 'auto', crossCount, TRAFFIC.cross.speed, random);
    }
  }

  private addCircuit(
    group: TrafficGroup,
    loop: LoopPath,
    stops: StopLine[],
    busStops: BusStopMark[],
    kind: VehicleKind,
    count: number,
    speed: number,
    random: () => number,
  ) {
    const lane = this.circuits.length;
    const { length, width } = VEHICLE_DIMENSIONS[kind];
    const spacing = loop.length / count;
    const vehicles: Vehicle[] = [];
    for (let i = 0; i < count; i++) {
      // El corrimiento nunca supera el hueco libre: el orden y la distancia mínima se mantienen.
      const jitter = random() * Math.max(0, spacing - length - MIN_GAP) * 0.6;
      const vehicle: Vehicle = {
        lane,
        group,
        kind,
        variant: Math.floor(random() * VARIANTS[kind]),
        length,
        width,
        maxSpeed: speed * (0.85 + random() * 0.25),
        distance: i * spacing + jitter,
        speed: 0,
        blockedFor: 0,
        honked: false,
        servedStop: -1,
        dwell: 0,
        active: true,
        rank: (i * GOLDEN) % 1,
        sample: emptySample(),
        rect: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
      };
      place(vehicle, loop);
      vehicles.push(vehicle);
      this.vehicles.push(vehicle);
      this.rects.push(vehicle.rect);
      this.groupRects[group].push(vehicle.rect);
    }
    this.circuits.push({ loop, stops, busStops, vehicles, group });
    this.loopLengths.push(loop.length);
  }

  /** `blockers`: el jugador y los peatones. Entre avenida y transversal se esperan solos. */
  update(deltaSeconds: number, timeSeconds: number, blockers: readonly Rect[] = []) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    if (dt === 0) return;
    this.stopBoarding.fill(false);
    for (const { loop, stops, busStops, vehicles, group } of this.circuits) {
      const rivals = this.groupRects[group === 'avenida' ? 'transversal' : 'avenida'];
      this.updateCirculation(vehicles, loop, rivals);
      for (let i = 0; i < vehicles.length; i++) {
        const vehicle = vehicles[i];
        if (!vehicle?.active) continue;
        // El de adelante se busca por distancia: con vehículos que entran y salen, el orden del arreglo no alcanza.
        const leader = this.leaderOf(vehicle, vehicles, loop.length);

        // soft: hasta dónde conviene llegar frenando cómodo. hard: lo que no se puede pasar.
        let soft = Infinity;
        let hard = Infinity;
        if (leader) {
          const gap = mod(leader.distance - vehicle.distance, loop.length) - (leader.length + vehicle.length) / 2;
          soft = gap - MIN_GAP;
          hard = gap - 0.25;
        }

        const nose = vehicle.distance + vehicle.length / 2;
        for (const stop of stops) {
          const toLine = wrapSigned(stop.distance - nose, loop.length);
          if (toLine < 0 || toLine > LOOKAHEAD * 3) continue;
          let state = this.lights(timeSeconds, stop.light, stop.phase);
          // La transversal solo arranca a cruzar si llega a salir de la avenida antes de su verde.
          if (
            stop.phase === 'transversal' &&
            state !== 'rojo' &&
            this.clearance(timeSeconds, stop.light) < CROSS_CLEAR / (vehicle.maxSpeed * this.speedFactor) + CROSS_START
          ) {
            state = 'rojo';
          }
          if (state === 'verde') continue;
          // En amarillo solo frena quien llega cómodo; en rojo, quien todavía puede.
          const deceleration = state === 'amarillo' ? BRAKE : EMERGENCY_BRAKE;
          if (toLine < (vehicle.speed * vehicle.speed) / (2 * deceleration)) continue;
          soft = Math.min(soft, toLine - STOP_MARGIN);
          hard = Math.min(hard, toLine);
        }

        for (const mark of busStops) {
          if (vehicle.servedStop === mark.stop) continue;
          const toStop = wrapSigned(mark.distance - nose, loop.length);
          if (toStop < -0.5 || toStop > LOOKAHEAD * 3) continue;
          if (toStop <= 0.3) {
            // Llegó (o se pasó apenas): queda clavado hasta cumplir la espera.
            soft = Math.min(soft, 0);
            hard = Math.min(hard, Math.max(0, toStop));
            if (vehicle.speed < 0.1) {
              vehicle.dwell += dt;
              if (vehicle.dwell > BOARDING_AFTER) this.stopBoarding[mark.stop] = true;
              if (vehicle.dwell >= BUS_DWELL) {
                vehicle.servedStop = mark.stop;
                vehicle.dwell = 0;
              }
            }
          } else {
            soft = Math.min(soft, toStop);
            hard = Math.min(hard, toStop);
          }
        }

        this.probesReady = false;
        const hit = this.blockerAhead(vehicle, nose, loop, blockers);
        const rival = this.blockerAhead(vehicle, nose, loop, rivals);
        // Bocina solo si lo frena alguien que se le cruza, no si igual espera el semáforo o al de adelante.
        const blockedByPerson = hit !== null && hit < hard && hit <= (rival ?? Infinity);
        const nearest = Math.min(hit ?? Infinity, rival ?? Infinity);
        if (nearest !== Infinity) {
          soft = Math.min(soft, nearest - PROBE_STEP);
          hard = Math.min(hard, nearest);
        }
        if (blockedByPerson) {
          if (vehicle.speed < 0.05) vehicle.blockedFor += dt;
          if (vehicle.blockedFor > HONK_AFTER && !vehicle.honked) {
            vehicle.honked = true;
            this.honkers.push(vehicle);
          }
        } else {
          vehicle.blockedFor = 0;
          vehicle.honked = false;
        }

        const target = Math.min(vehicle.maxSpeed * this.speedFactor, Math.sqrt(2 * BRAKE * Math.max(0, soft)));
        vehicle.speed =
          target < vehicle.speed
            ? Math.max(target, vehicle.speed - EMERGENCY_BRAKE * dt)
            : Math.min(target, vehicle.speed + ACCEL * dt);
        const advance = Math.min(vehicle.speed * dt, Math.max(0, hard));
        vehicle.speed = advance / dt;
        vehicle.distance = mod(vehicle.distance + advance, loop.length);
        place(vehicle, loop);
      }
    }
  }

  /**
   * Saca de circulación a quien sobra según `density` y devuelve a quien falta, siempre
   * lejos del jugador. Vuelve solo si hay aire adelante y atrás y no pisa a nadie del otro grupo.
   */
  private updateCirculation(vehicles: readonly Vehicle[], loop: LoopPath, rivals: readonly Rect[]) {
    for (const vehicle of vehicles) {
      const wanted = vehicle.rank < this.density;
      if (wanted === vehicle.active) continue;
      if (Math.hypot(vehicle.sample.x - this.focusX, vehicle.sample.z - this.focusZ) < TOGGLE_DISTANCE) continue;
      if (!wanted) {
        vehicle.active = false;
        vehicle.speed = 0;
        vehicle.blockedFor = 0;
        vehicle.dwell = 0;
        hide(vehicle.rect);
        continue;
      }
      const roomy = vehicles.every(
        (other) =>
          other === vehicle ||
          !other.active ||
          Math.abs(wrapSigned(other.distance - vehicle.distance, loop.length)) - (other.length + vehicle.length) / 2 >= REENTRY_GAP,
      );
      if (!roomy) continue;
      place(vehicle, loop);
      const r = vehicle.rect;
      if (rivals.some((b) => b.minX < r.maxX && b.maxX > r.minX && b.minZ < r.maxZ && b.maxZ > r.minZ)) {
        hide(vehicle.rect);
        continue;
      }
      vehicle.active = true;
    }
  }

  /** El vehículo en circulación más cercano adelante sobre el circuito, o null si va solo. */
  private leaderOf(vehicle: Vehicle, vehicles: readonly Vehicle[], length: number) {
    let leader: Vehicle | null = null;
    let nearest = Infinity;
    for (const other of vehicles) {
      if (other === vehicle || !other.active) continue;
      const ahead = mod(other.distance - vehicle.distance, length);
      if (ahead < nearest) {
        nearest = ahead;
        leader = other;
      }
    }
    return leader;
  }

  /**
   * Recorre el carril desde la trompa y devuelve cuánto puede avanzar antes de que un
   * obstáculo entre en su franja, o null si no hay nada adelante. Cada punto sondeado
   * mira el punto más cercano del obstáculo, separado en avance y costado.
   */
  private blockerAhead(vehicle: Vehicle, nose: number, loop: LoopPath, blockers: readonly Rect[]): number | null {
    const halfWidth = vehicle.width / 2 + SIDE_CLEARANCE;
    const range = vehicle.length / 2 + LOOKAHEAD + FRONT_CLEARANCE + halfWidth;
    const { x, z } = vehicle.sample;
    let nearest = Infinity;
    const probes = this.probes;
    for (const b of blockers) {
      if (b.minX > x + range || b.maxX < x - range || b.minZ > z + range || b.maxZ < z - range) continue;
      // Los puntos del carril se calculan una vez por vehículo y se reusan con cada obstáculo.
      if (!this.probesReady) {
        for (let i = 0; i < PROBE_COUNT; i++) {
          const p = loop.sample(nose + i * PROBE_STEP, this.probe);
          probes[i * 4] = p.x;
          probes[i * 4 + 1] = p.z;
          probes[i * 4 + 2] = p.dirX;
          probes[i * 4 + 3] = p.dirZ;
        }
        this.probesReady = true;
      }
      for (let i = 0; i < PROBE_COUNT && i * PROBE_STEP < nearest; i++) {
        const px = probes[i * 4] ?? 0;
        const pz = probes[i * 4 + 1] ?? 0;
        const dirX = probes[i * 4 + 2] ?? 0;
        const dirZ = probes[i * 4 + 3] ?? 0;
        const dx = Math.min(Math.max(px, b.minX), b.maxX) - px;
        const dz = Math.min(Math.max(pz, b.minZ), b.maxZ) - pz;
        const along = dx * dirX + dz * dirZ;
        const across = dx * dirZ - dz * dirX;
        if (Math.abs(along) < FRONT_CLEARANCE && Math.abs(across) < halfWidth) {
          nearest = i * PROBE_STEP;
          break;
        }
      }
    }
    return nearest === Infinity ? null : nearest;
  }
}
