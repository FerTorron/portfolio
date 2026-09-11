/*
 * Reloj del juego: arranca en la hora local de quien entra y se puede mover, adelantar
 * o acelerar. Guarda un ancla (hora real, minuto del juego) y calcula a partir de ella:
 * no depende de los frames. Lógica pura con el reloj inyectable para los tests.
 */

export const MINUTES_PER_DAY = 24 * 60;

const wrap = (minutes: number) => ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

export function localMinutes(ms: number) {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60000;
}

export class DayClock {
  private anchorReal: number;
  private anchorMinutes: number;
  private currentSpeed = 1;

  constructor(private readonly now: () => number = () => Date.now()) {
    this.anchorReal = now();
    this.anchorMinutes = localMinutes(this.anchorReal);
  }

  /** Minutos del juego por minuto real: 1 es la hora real. */
  get speed() {
    return this.currentSpeed;
  }

  minutes() {
    return wrap(this.anchorMinutes + ((this.now() - this.anchorReal) / 60000) * this.currentSpeed);
  }

  hours() {
    return this.minutes() / 60;
  }

  setMinutes(minutes: number) {
    this.anchorReal = this.now();
    this.anchorMinutes = wrap(minutes);
  }

  shift(deltaMinutes: number) {
    this.setMinutes(this.minutes() + deltaMinutes);
  }

  setSpeed(speed: number) {
    this.setMinutes(this.minutes());
    this.currentSpeed = speed;
  }

  syncToNow() {
    this.currentSpeed = 1;
    this.anchorReal = this.now();
    this.anchorMinutes = localMinutes(this.anchorReal);
  }

  /** Va a la par de la hora real: ni movido ni acelerado. */
  isLive() {
    const delta = Math.abs(this.minutes() - localMinutes(this.now()));
    return this.currentSpeed === 1 && Math.min(delta, MINUTES_PER_DAY - delta) < 0.5;
  }
}
