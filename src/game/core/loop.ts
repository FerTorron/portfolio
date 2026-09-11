export type TickFn = (deltaSeconds: number, timeSeconds: number) => void;

/** Loop de requestAnimationFrame con delta acotado (una pestaña en segundo plano no produce saltos). */
export class Loop {
  private rafId = 0;
  private last = 0;
  private running = false;

  constructor(private readonly tick: TickFn) {}

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.rafId = requestAnimationFrame(this.step);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly step = (now: number) => {
    if (!this.running) return;
    const delta = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.tick(delta, now / 1000);
    this.rafId = requestAnimationFrame(this.step);
  };
}
