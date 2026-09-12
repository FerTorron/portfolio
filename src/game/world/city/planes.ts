import { seeded } from './layout';

/*
 * Aviones que pasan alto sobre Vice Aires, rumbo a Aeroparque (hacia el noreste): cada
 * tanto sale uno lejos, cruza cerca del jugador (así se ve, con su sombra en el piso) y se
 * va. Lógica pura, testeada en planes.test.ts.
 */

export const PLANE = {
  altitude: 34,
  speed: 22,
  /** Distancia desde el jugador a la que aparece y a la que se va. */
  span: 80,
  /** Segundos entre un avión y el siguiente. */
  every: [45, 85],
  firstIn: 20,
} as const;

const DIR = (() => {
  const x = 0.8;
  const z = -0.6;
  const length = Math.hypot(x, z);
  return { x: x / length, z: z / length };
})();

export class Planes {
  readonly state = { active: false, x: 0, z: 0, dirX: DIR.x, dirZ: DIR.z, travelled: 0 };
  private wait: number = PLANE.firstIn;
  private readonly random: () => number;

  constructor(seed = 31) {
    this.random = seeded(seed);
  }

  /** Devuelve true en el frame en que sale un avión nuevo (para su sonido). */
  update(deltaSeconds: number, playerX: number, playerZ: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.25);
    const s = this.state;
    if (s.active) {
      const step = PLANE.speed * dt;
      s.x += s.dirX * step;
      s.z += s.dirZ * step;
      s.travelled += step;
      if (s.travelled >= PLANE.span * 2) {
        s.active = false;
        this.wait = PLANE.every[0] + this.random() * (PLANE.every[1] - PLANE.every[0]);
      }
      return false;
    }
    this.wait -= dt;
    if (this.wait > 0) return false;
    // Corrido un poco al costado del jugador: pasa cerca pero no siempre por encima.
    const side = (this.random() - 0.5) * 16;
    s.x = playerX - s.dirX * PLANE.span - s.dirZ * side;
    s.z = playerZ - s.dirZ * PLANE.span + s.dirX * side;
    s.travelled = 0;
    s.active = true;
    return true;
  }
}
