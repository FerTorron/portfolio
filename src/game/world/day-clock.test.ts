import { describe, expect, it } from 'vitest';
import { DayClock, localMinutes } from './day-clock';

function fakeTime(start = Date.UTC(2026, 8, 11, 12, 0, 0)) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe('reloj del juego', () => {
  it('arranca en la hora local y avanza con el tiempo real', () => {
    const time = fakeTime();
    const clock = new DayClock(time.now);
    expect(clock.minutes()).toBeCloseTo(localMinutes(time.now()));
    expect(clock.isLive()).toBe(true);
    time.advance(10 * 60000);
    expect(clock.minutes()).toBeCloseTo(localMinutes(time.now()));
  });

  it('se puede mover y da la vuelta a la medianoche', () => {
    const time = fakeTime();
    const clock = new DayClock(time.now);
    clock.setMinutes(23 * 60 + 30);
    clock.shift(60);
    expect(clock.minutes()).toBeCloseTo(30);
    expect(clock.isLive()).toBe(false);
    clock.shift(-120);
    expect(clock.hours()).toBeCloseTo(22.5);
  });

  it('acelerado avanza más rápido sin saltar al cambiar de velocidad', () => {
    const time = fakeTime();
    const clock = new DayClock(time.now);
    clock.setMinutes(600);
    time.advance(60000);
    clock.setSpeed(60);
    expect(clock.minutes()).toBeCloseTo(601);
    time.advance(1000);
    expect(clock.minutes()).toBeCloseTo(602);
  });

  it('vuelve a la hora real', () => {
    const time = fakeTime();
    const clock = new DayClock(time.now);
    clock.setSpeed(720);
    clock.setMinutes(100);
    time.advance(5000);
    clock.syncToNow();
    expect(clock.speed).toBe(1);
    expect(clock.isLive()).toBe(true);
  });
});
