import { describe, expect, it } from 'vitest';
import { BusStopQueues, STOP_CAPACITY } from './bus-stops';
import { Pedestrians } from './pedestrians';
import { crowdDensity, trafficDensity } from './street-rhythm';

const DT = 1 / 30;

describe('la calle según la hora', () => {
  it('de madrugada hay menos tránsito que en la hora pico y la curva no salta a medianoche', () => {
    expect(trafficDensity(3)).toBeLessThan(0.4);
    expect(trafficDensity(9)).toBe(1);
    expect(trafficDensity(18)).toBe(1);
    expect(trafficDensity(23.999)).toBeCloseTo(trafficDensity(0), 2);
    expect(trafficDensity(-1)).toBeCloseTo(trafficDensity(23), 5);
  });

  it('de noche camina mucha menos gente que de tarde', () => {
    expect(crowdDensity(3)).toBeLessThan(0.2);
    expect(crowdDensity(15)).toBe(1);
    expect(crowdDensity(3)).toBeLessThan(trafficDensity(3));
    expect(crowdDensity(23.999)).toBeCloseTo(crowdDensity(0), 2);
  });

  it('con poca gente los peatones de más se van, y vuelven todos cuando hay mucha', () => {
    const crowd = new Pedestrians();
    crowd.density = 0.15;
    for (let t = 0; t < 600; t += DT) crowd.update(DT, t, []);
    const active = crowd.people.filter((p) => p.active);
    expect(active.length).toBeLessThan(crowd.people.length * 0.5);
    expect(crowd.people.filter((p) => !p.active).every((p) => p.rect.minX < -1000)).toBe(true);

    crowd.density = 1;
    for (let t = 600; t < 1500; t += DT) crowd.update(DT, t, []);
    expect(crowd.people.every((p) => p.active)).toBe(true);
  });

  it('de noche la cola del colectivo es corta y de día se llena', () => {
    const queues = new BusStopQueues(2, 0);
    const noBus = [false, false];
    queues.density = 0.15;
    for (let t = 0; t < 300; t += 0.1) queues.update(0.1, noBus);
    expect(Math.max(...queues.waiting)).toBe(1);
    queues.density = 1;
    for (let t = 0; t < 120; t += 0.1) queues.update(0.1, noBus);
    expect(queues.waiting.every((w) => w === STOP_CAPACITY)).toBe(true);
  });

  it('nadie aparece ni desaparece cerca del jugador', () => {
    const crowd = new Pedestrians();
    const focus = { x: 70, z: 150 };
    crowd.focusX = focus.x;
    crowd.focusZ = focus.z;
    crowd.density = 0.15;
    const was = crowd.people.map((p) => p.active);
    let inSight = 0;
    for (let t = 0; t < 600; t += DT) {
      crowd.update(DT, t, []);
      crowd.people.forEach((p, i) => {
        if (p.active !== was[i] && Math.hypot(p.sample.x - focus.x, p.sample.z - focus.z) < 40) inSight++;
        was[i] = p.active;
      });
    }
    expect(inSight).toBe(0);
  });
});
