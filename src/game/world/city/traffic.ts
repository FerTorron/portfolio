import type { Rect } from '../collision';
import { TRAFFIC, avenueToWorldX, seeded, type TrafficLane, type VehicleKind } from './layout';
import { avenueLoop, emptySample, type LoopPath, type PathSample } from './paths';
import { vehicleLight, type LightState } from './signals';

/*
 * Tránsito de la 9 de Julio. Cada carril es un circuito cerrado: baja por la mano
 * oeste, pega la vuelta fuera del mapa, sube por la mano este y gira frente a la
 * costanera. Sin adelantamientos: cada vehículo sigue al de adelante, respeta los
 * semáforos y frena ante el jugador. Lógica pura, testeada en traffic.test.ts.
 */

export const VEHICLE_DIMENSIONS: Record<VehicleKind, { length: number; width: number }> = {
  auto: { length: 7, width: 3.25 },
  colectivo: { length: 15, width: 4 },
};

/** Variantes de color por tipo; traffic-view arma un modelo por cada una. */
export const VARIANTS: Record<VehicleKind, number> = { auto: 5, colectivo: 2 };

const ACCEL = 3.5;
/** Frenado cómodo con el que se calcula la velocidad permitida. */
const BRAKE = 7;
const EMERGENCY_BRAKE = 30;
const MIN_GAP = 2.5;
const STOP_MARGIN = 0.4;
const LOOKAHEAD = 18;
const PROBE_STEP = 0.5;
/** Aire adelante de cada punto sondeado: mayor que PROBE_STEP para no dejar huecos. */
const FRONT_CLEARANCE = 0.8;
/** Aire a los costados: poco, así alguien parado en el cordón no frena el carril. */
const SIDE_CLEARANCE = 0.3;
/** Segundos frenado por el jugador antes de tocar bocina. */
const HONK_AFTER = 0.9;

export type LightFn = (timeSeconds: number, light: number) => LightState;

const cycleLights: LightFn = (time, light) => vehicleLight(time, TRAFFIC.lights[light]?.offset ?? 0);

interface MutableRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Vehicle {
  readonly lane: number;
  readonly kind: VehicleKind;
  readonly variant: number;
  readonly length: number;
  readonly width: number;
  readonly maxSpeed: number;
  /** Distancia del centro sobre el circuito del carril. */
  distance: number;
  speed: number;
  /** Tiempo detenido por un obstáculo en el carril y si ya tocó bocina en esta frenada. */
  blockedFor: number;
  honked: boolean;
  readonly sample: PathSample;
  /** Caja alineada a los ejes que ocupa; es obstáculo para el jugador. */
  readonly rect: MutableRect;
}

export interface StopLine {
  distance: number;
  light: number;
}

const mod = (value: number, length: number) => ((value % length) + length) % length;
/** Distancia con signo sobre un circuito, entre -length/2 y length/2. */
export const wrapSigned = (value: number, length: number) => mod(value + length / 2, length) - length / 2;

/** Los carriles rodean la plaza del Obelisco: se abren con la misma curva que el piso. */
export function laneLoop(lane: TrafficLane) {
  return avenueLoop(lane.westX, lane.eastX, TRAFFIC.zStart, TRAFFIC.zEnd, avenueToWorldX);
}

/** Primera distancia del circuito en la que se cruza `z` avanzando en el sentido pedido. */
function distanceCrossing(loop: LoopPath, z: number, towardsPositiveZ: boolean) {
  const previous = loop.sample(0, emptySample());
  const current = emptySample();
  for (let d = 0.25; d <= loop.length; d += 0.25) {
    loop.sample(d, current);
    const crossed = towardsPositiveZ ? previous.z < z && current.z >= z : previous.z > z && current.z <= z;
    if (crossed && Math.abs(current.dirZ) > 0.5 && Math.sign(current.dirZ) === (towardsPositiveZ ? 1 : -1)) return d;
    previous.x = current.x;
    previous.z = current.z;
  }
  throw new Error(`El circuito nunca cruza z = ${z}`);
}

/**
 * Dónde tiene que quedar la trompa en cada semáforo, como distancia sobre el circuito.
 * Se busca sobre el recorrido real: frente a la plaza las rectas se curvan y miden más.
 */
export function stopLines(_lane: TrafficLane, loop: LoopPath): StopLine[] {
  return TRAFFIC.lights.flatMap((light, index) => [
    { distance: mod(distanceCrossing(loop, light.stopNorthbound, true), loop.length), light: index },
    { distance: mod(distanceCrossing(loop, light.stopSouthbound, false), loop.length), light: index },
  ]);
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

export class Traffic {
  readonly vehicles: Vehicle[] = [];
  readonly rects: Rect[] = [];
  /** Bocinazos acumulados; quien los reproduce los resta. */
  honks = 0;
  private readonly lanes: { loop: LoopPath; stops: StopLine[]; vehicles: Vehicle[] }[];
  private readonly probe = emptySample();

  constructor(
    lanes: readonly TrafficLane[] = TRAFFIC.lanes,
    private readonly lights: LightFn = cycleLights,
    seed = 5,
  ) {
    const random = seeded(seed);
    this.lanes = lanes.map((lane, laneIndex) => {
      const loop = laneLoop(lane);
      const { length, width } = VEHICLE_DIMENSIONS[lane.kind];
      const spacing = loop.length / lane.count;
      const vehicles: Vehicle[] = [];
      for (let i = 0; i < lane.count; i++) {
        // El corrimiento nunca supera el hueco libre: el orden y la distancia mínima se mantienen.
        const jitter = random() * Math.max(0, spacing - length - MIN_GAP) * 0.6;
        const vehicle: Vehicle = {
          lane: laneIndex,
          kind: lane.kind,
          variant: Math.floor(random() * VARIANTS[lane.kind]),
          length,
          width,
          maxSpeed: lane.speed * (0.85 + random() * 0.25),
          distance: i * spacing + jitter,
          speed: 0,
          blockedFor: 0,
          honked: false,
          sample: emptySample(),
          rect: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
        };
        place(vehicle, loop);
        vehicles.push(vehicle);
        this.vehicles.push(vehicle);
        this.rects.push(vehicle.rect);
      }
      return { loop, stops: stopLines(lane, loop), vehicles };
    });
  }

  update(deltaSeconds: number, timeSeconds: number, blockers: readonly Rect[] = []) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    if (dt === 0) return;
    for (const { loop, stops, vehicles } of this.lanes) {
      for (let i = 0; i < vehicles.length; i++) {
        const vehicle = vehicles[i];
        const leader = vehicles[(i + 1) % vehicles.length];
        if (!vehicle || !leader) continue;

        // soft: hasta dónde conviene llegar frenando cómodo. hard: lo que no se puede pasar.
        let soft = Infinity;
        let hard = Infinity;
        if (leader !== vehicle) {
          const gap = mod(leader.distance - vehicle.distance, loop.length) - (leader.length + vehicle.length) / 2;
          soft = gap - MIN_GAP;
          hard = gap - 0.25;
        }

        const nose = vehicle.distance + vehicle.length / 2;
        for (const stop of stops) {
          const toLine = wrapSigned(stop.distance - nose, loop.length);
          if (toLine < 0 || toLine > LOOKAHEAD * 3) continue;
          const state = this.lights(timeSeconds, stop.light);
          if (state === 'verde') continue;
          // En amarillo solo frena quien llega cómodo; en rojo, quien todavía puede.
          const deceleration = state === 'amarillo' ? BRAKE : EMERGENCY_BRAKE;
          if (toLine < (vehicle.speed * vehicle.speed) / (2 * deceleration)) continue;
          soft = Math.min(soft, toLine - STOP_MARGIN);
          hard = Math.min(hard, toLine);
        }

        const hit = this.blockerAhead(vehicle, nose, loop, blockers);
        if (hit !== null) {
          soft = Math.min(soft, hit - PROBE_STEP);
          hard = Math.min(hard, hit);
          if (vehicle.speed < 0.05) vehicle.blockedFor += dt;
          if (vehicle.blockedFor > HONK_AFTER && !vehicle.honked) {
            vehicle.honked = true;
            this.honks++;
          }
        } else {
          vehicle.blockedFor = 0;
          vehicle.honked = false;
        }

        const target = Math.min(vehicle.maxSpeed, Math.sqrt(2 * BRAKE * Math.max(0, soft)));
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
   * Recorre el carril desde la trompa y devuelve cuánto puede avanzar antes de que un
   * obstáculo entre en su franja, o null si no hay nada adelante. Cada punto sondeado
   * mira el punto más cercano del obstáculo, separado en avance y costado.
   */
  private blockerAhead(vehicle: Vehicle, nose: number, loop: LoopPath, blockers: readonly Rect[]): number | null {
    const halfWidth = vehicle.width / 2 + SIDE_CLEARANCE;
    const range = vehicle.length / 2 + LOOKAHEAD + FRONT_CLEARANCE + halfWidth;
    const { x, z } = vehicle.sample;
    let nearest = Infinity;
    for (const b of blockers) {
      if (b.minX > x + range || b.maxX < x - range || b.minZ > z + range || b.maxZ < z - range) continue;
      for (let s = 0; s <= LOOKAHEAD && s < nearest; s += PROBE_STEP) {
        const p = loop.sample(nose + s, this.probe);
        const dx = Math.min(Math.max(p.x, b.minX), b.maxX) - p.x;
        const dz = Math.min(Math.max(p.z, b.minZ), b.maxZ) - p.z;
        const along = dx * p.dirX + dz * p.dirZ;
        const across = dx * p.dirZ - dz * p.dirX;
        if (Math.abs(along) < FRONT_CLEARANCE && Math.abs(across) < halfWidth) {
          nearest = s;
          break;
        }
      }
    }
    return nearest === Infinity ? null : nearest;
  }
}
