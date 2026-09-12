/*
 * Secretos de la ciudad: el flamenco que sale a dar una vuelta al Obelisco si el
 * jugador se queda quieto, el gato del techo y la pareja que baila tango a las 3 de la
 * mañana. Lógica pura, testeada en secrets.test.ts.
 */

/** Segundos quieto hasta que el flamenco se anima a volar. */
export const IDLE_TO_FLY = 15;
/** Solo vuela si el jugador anda cerca: si no, nadie lo vería. */
const WATCH_DISTANCE = 45;
const TAKEOFF = 2.5;
const LANDING = 2.5;
const FLIGHT_SPEED = 7;

export interface FlightCircle {
  cx: number;
  cz: number;
  radius: number;
  height: number;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export class FlamingoFlight {
  flying = false;
  x: number;
  y: number;
  z: number;
  dirX = -1;
  dirZ = 0;
  private idle = 0;
  private elapsed = 0;
  private readonly startAngle: number;
  private readonly lap: number;

  constructor(
    readonly homeX: number,
    readonly homeY: number,
    readonly homeZ: number,
    private readonly circle: FlightCircle,
  ) {
    this.x = homeX;
    this.y = homeY;
    this.z = homeZ;
    this.startAngle = Math.atan2(homeZ - circle.cz, homeX - circle.cx);
    this.lap = (2 * Math.PI * circle.radius) / FLIGHT_SPEED;
  }

  get duration() {
    return TAKEOFF + this.lap + LANDING;
  }

  update(deltaSeconds: number, playerMoving: boolean, playerX: number, playerZ: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    if (!this.flying) {
      const near = Math.hypot(playerX - this.homeX, playerZ - this.homeZ) < WATCH_DISTANCE;
      this.idle = playerMoving || !near ? 0 : this.idle + dt;
      if (this.idle >= IDLE_TO_FLY) {
        this.flying = true;
        this.elapsed = 0;
        this.idle = 0;
      }
      return;
    }
    this.elapsed += dt;
    const px = this.x;
    const pz = this.z;
    const { cx, cz, radius, height } = this.circle;
    const sx = cx + Math.cos(this.startAngle) * radius;
    const sz = cz + Math.sin(this.startAngle) * radius;
    if (this.elapsed < TAKEOFF) {
      const t = ease(this.elapsed / TAKEOFF);
      this.x = this.homeX + (sx - this.homeX) * t;
      this.z = this.homeZ + (sz - this.homeZ) * t;
      this.y = this.homeY + (height - this.homeY) * t;
    } else if (this.elapsed < TAKEOFF + this.lap) {
      const angle = this.startAngle + (2 * Math.PI * (this.elapsed - TAKEOFF)) / this.lap;
      this.x = cx + Math.cos(angle) * radius;
      this.z = cz + Math.sin(angle) * radius;
      this.y = height;
    } else if (this.elapsed < this.duration) {
      const t = ease((this.elapsed - TAKEOFF - this.lap) / LANDING);
      this.x = sx + (this.homeX - sx) * t;
      this.z = sz + (this.homeZ - sz) * t;
      this.y = height + (this.homeY - height) * t;
    } else {
      this.flying = false;
      this.x = this.homeX;
      this.y = this.homeY;
      this.z = this.homeZ;
      return;
    }
    const dx = this.x - px;
    const dz = this.z - pz;
    const length = Math.hypot(dx, dz);
    if (length > 1e-4) {
      this.dirX = dx / length;
      this.dirZ = dz / length;
    }
  }
}

/** La pareja de tango sale a bailar entre las 3 y las 4 de la mañana. */
export const tangoTime = (hours: number) => hours >= 3 && hours < 4;

/** Frame del gato: de noche duerme; con el jugador cerca maúlla de a ratos; si no, mueve la cola. */
export function catFrame(timeSeconds: number, night: boolean, playerNear: boolean) {
  if (night) return 3;
  if (playerNear && Math.floor(timeSeconds / 1.5) % 3 === 0) return 2;
  return Math.floor(timeSeconds / 1.2) % 2;
}
