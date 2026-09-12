/*
 * Gente esperando el colectivo en cada refugio. Cuando uno para, suben de a uno; con
 * la parada libre van llegando otros de a poco. Lógica pura, testeada en
 * bus-stops.test.ts.
 */

export const STOP_CAPACITY = 3;
const BOARD_EVERY = 0.7;
const ARRIVE_EVERY = 11;

export class BusStopQueues {
  readonly waiting: number[];
  /** Cuánta gente anda a esta hora: con poca, llegan más espaciados y la cola es más corta. */
  density = 1;
  private readonly boardTimers: number[];
  private readonly arriveTimers: number[];

  constructor(stops: number, initial = 2) {
    this.waiting = Array.from({ length: stops }, (_, i) => Math.min(STOP_CAPACITY, initial + (i % 2)));
    this.boardTimers = Array.from({ length: stops }, () => 0);
    // Desfasados: no llega gente a todas las paradas en el mismo momento.
    this.arriveTimers = Array.from({ length: stops }, (_, i) => (i * 3.7) % ARRIVE_EVERY);
  }

  update(deltaSeconds: number, boarding: readonly boolean[]) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    for (let i = 0; i < this.waiting.length; i++) {
      const count = this.waiting[i] ?? 0;
      if (boarding[i]) {
        const timer = (this.boardTimers[i] ?? 0) + dt;
        this.boardTimers[i] = timer >= BOARD_EVERY ? 0 : timer;
        if (timer >= BOARD_EVERY) this.waiting[i] = Math.max(0, count - 1);
        this.arriveTimers[i] = 0;
      } else {
        this.boardTimers[i] = 0;
        const every = ARRIVE_EVERY / Math.max(0.25, this.density);
        const capacity = Math.max(1, Math.round(STOP_CAPACITY * this.density));
        const timer = (this.arriveTimers[i] ?? 0) + dt;
        this.arriveTimers[i] = timer >= every ? 0 : timer;
        if (timer >= every && count < capacity) this.waiting[i] = count + 1;
      }
    }
  }
}
