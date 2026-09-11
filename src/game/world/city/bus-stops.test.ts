import { describe, expect, it } from 'vitest';
import { BusStopQueues, STOP_CAPACITY } from './bus-stops';

const DT = 1 / 30;

function run(queues: BusStopQueues, seconds: number, boarding: boolean[]) {
  for (let t = 0; t < seconds; t += DT) queues.update(DT, boarding);
}

describe('paradas de colectivo', () => {
  it('con el colectivo parado la gente sube de a uno', () => {
    const queues = new BusStopQueues(2);
    const before = queues.waiting[0] ?? 0;
    run(queues, 0.75, [true, false]);
    expect(queues.waiting[0]).toBe(before - 1);
    run(queues, 5, [true, false]);
    expect(queues.waiting[0]).toBe(0);
  });

  it('con la parada libre llega gente hasta llenarse', () => {
    const queues = new BusStopQueues(3, 0);
    run(queues, 60, [false, false, false]);
    expect(queues.waiting).toEqual([STOP_CAPACITY, STOP_CAPACITY, STOP_CAPACITY]);
  });
});
