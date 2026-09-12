import { seeded } from './layout';

/*
 * Bandadas de palomas. Picotean en su lugar; si el jugador se acerca, la bandada entera
 * sale volando lejos de él, desaparece y vuelve a bajar a su lugar cuando se fue.
 * Lógica pura, testeada en pigeons.test.ts.
 */

export interface PigeonFlock {
  x: number;
  z: number;
  radius: number;
  count: number;
}

export type PigeonState = 'suelo' | 'huyendo' | 'lejos' | 'volviendo';

export interface Pigeon {
  readonly flock: number;
  readonly homeX: number;
  readonly homeZ: number;
  x: number;
  y: number;
  z: number;
  /** Hacia dónde mira o vuela. */
  dirX: number;
  dirZ: number;
  state: PigeonState;
  timer: number;
  /** Desfase del picoteo y del ángulo de huida. */
  readonly jitter: number;
}

const SCARE_DISTANCE = 3.5;
const CALM_DISTANCE = 10;
const FLY_SPEED = 7;
const CLIMB = 4;
const FLY_TIME = 2.2;
const RETURN_SPEED = 5;
const MAX_HEIGHT = 8;
const AWAY = FLY_SPEED * FLY_TIME;

export class Pigeons {
  readonly birds: Pigeon[] = [];
  /** Por bandada, recalculados en cada frame sin crear arrays nuevos. */
  private readonly scared: boolean[];
  private readonly calm: boolean[];

  constructor(
    private readonly flocks: readonly PigeonFlock[],
    seed = 13,
  ) {
    this.scared = flocks.map(() => false);
    this.calm = flocks.map(() => false);
    const random = seeded(seed);
    flocks.forEach((flock, index) => {
      for (let i = 0; i < flock.count; i++) {
        const angle = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * flock.radius;
        const x = flock.x + Math.cos(angle) * r;
        const z = flock.z + Math.sin(angle) * r;
        const jitter = random();
        this.birds.push({ flock: index, homeX: x, homeZ: z, x, y: 0, z, dirX: jitter < 0.5 ? -1 : 1, dirZ: 0, state: 'suelo', timer: jitter * 3, jitter });
      }
    });
  }

  update(deltaSeconds: number, playerX: number, playerZ: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    const { scared, calm } = this;
    this.flocks.forEach((f, i) => {
      const distance = Math.hypot(playerX - f.x, playerZ - f.z);
      scared[i] = distance < SCARE_DISTANCE + f.radius;
      calm[i] = distance > CALM_DISTANCE + f.radius;
    });
    for (const bird of this.birds) {
      bird.timer += dt;
      if ((bird.state === 'suelo' || bird.state === 'volviendo') && scared[bird.flock]) {
        // Lejos del jugador, cada una con un poco de ángulo propio.
        const angle = Math.atan2(bird.z - playerZ, bird.x - playerX) + (bird.jitter - 0.5) * 0.9;
        bird.dirX = Math.cos(angle);
        bird.dirZ = Math.sin(angle);
        bird.state = 'huyendo';
        bird.timer = 0;
      }
      if (bird.state === 'huyendo') {
        bird.x += bird.dirX * FLY_SPEED * dt;
        bird.z += bird.dirZ * FLY_SPEED * dt;
        bird.y = Math.min(MAX_HEIGHT, bird.y + CLIMB * dt);
        if (bird.timer >= FLY_TIME) bird.state = 'lejos';
      } else if (bird.state === 'lejos') {
        if (calm[bird.flock] && bird.timer >= FLY_TIME + 1 + bird.jitter * 2) {
          bird.state = 'volviendo';
          bird.x = bird.homeX + bird.dirX * AWAY;
          bird.z = bird.homeZ + bird.dirZ * AWAY;
          bird.y = MAX_HEIGHT;
          bird.dirX = -bird.dirX;
          bird.dirZ = -bird.dirZ;
        }
      } else if (bird.state === 'volviendo') {
        const dx = bird.homeX - bird.x;
        const dz = bird.homeZ - bird.z;
        const distance = Math.hypot(dx, dz);
        const step = RETURN_SPEED * dt;
        if (distance <= step) {
          bird.x = bird.homeX;
          bird.z = bird.homeZ;
          bird.y = 0;
          bird.state = 'suelo';
          bird.dirX = bird.jitter < 0.5 ? -1 : 1;
          bird.dirZ = 0;
        } else {
          bird.x += (dx / distance) * step;
          bird.z += (dz / distance) * step;
          bird.y = MAX_HEIGHT * Math.min(1, (distance - step) / AWAY);
        }
      }
    }
  }
}

export const isFlying = (bird: Pigeon) => bird.state === 'huyendo' || bird.state === 'volviendo';
export const isVisible = (bird: Pigeon) => bird.state !== 'lejos';
