import { describe, expect, it } from 'vitest';
import { AVENUE, CROSS_STREETS, PEDESTRIAN_ROUTES, TRAFFIC } from './layout';
import { Pedestrians } from './pedestrians';
import { LIGHT_PERIOD, signalCycleTime, vehicleLight } from './signals';
import { Traffic } from './traffic';

const DT = 1 / 30;

describe('la calle completa', () => {
  it('con autos, colectivos y peatones esperándose entre sí nadie queda trabado', () => {
    const traffic = new Traffic();
    const crowd = new Pedestrians();
    const trafficBlockers = [...crowd.rects];
    const crowdBlockers = [...traffic.rects];
    const stoppedVehicles = traffic.vehicles.map(() => 0);
    const stoppedPeople = crowd.people.map(() => 0);
    let worstVehicle = 0;
    let worstPerson = 0;
    for (let t = 0; t < 600; t += DT) {
      traffic.update(DT, t, trafficBlockers);
      crowd.update(DT, t, crowdBlockers);
      traffic.vehicles.forEach((v, i) => {
        stoppedVehicles[i] = v.speed < 0.05 ? (stoppedVehicles[i] ?? 0) + DT : 0;
        worstVehicle = Math.max(worstVehicle, stoppedVehicles[i] ?? 0);
      });
      crowd.people.forEach((p, i) => {
        stoppedPeople[i] = p.moving ? 0 : (stoppedPeople[i] ?? 0) + DT;
        worstPerson = Math.max(worstPerson, stoppedPeople[i] ?? 0);
      });
    }
    expect(worstVehicle).toBeLessThan(90);
    expect(worstPerson).toBeLessThan(60);
  }, 60000);

  it.each([
    ['seco', 1],
    ['con lluvia', 0.65],
  ])('con verde en la avenida no quedan autos de la transversal ni peatones en las calzadas (%s)', (_, speedFactor) => {
    const traffic = new Traffic();
    traffic.speedFactor = speedFactor;
    const crowd = new Pedestrians();
    const trafficBlockers = [...crowd.rects];
    const crowdBlockers = [...traffic.rects];
    const inRoads = (minX: number, maxX: number) =>
      (maxX > AVENUE.westRoad[0] && minX < AVENUE.westRoad[1]) || (maxX > AVENUE.eastRoad[0] && minX < AVENUE.eastRoad[1]);
    const crossings = PEDESTRIAN_ROUTES.flatMap((route, i) => (route.kind === 'crossing' ? [{ route: i, intersection: route.intersection }] : []));
    const violations: string[] = [];
    for (let t = 0; t < 400; t += DT) {
      traffic.update(DT, t, trafficBlockers);
      crowd.update(DT, t, crowdBlockers);
      CROSS_STREETS.forEach(([zs, ze], intersection) => {
        const offset = TRAFFIC.lights[intersection]?.offset ?? 0;
        // Un segundo de gracia al empezar el verde, y un ciclo entero para que se acomode
        // quien arrancó parado sobre la calzada.
        if (t < LIGHT_PERIOD || vehicleLight(t, offset) !== 'verde' || signalCycleTime(t, offset) < 1) return;
        for (const v of traffic.vehicles) {
          if (v.group === 'transversal' && v.rect.maxZ > zs && v.rect.minZ < ze && inRoads(v.rect.minX, v.rect.maxX)) violations.push(`auto t=${t.toFixed(1)}`);
        }
        for (const { route } of crossings.filter((c) => c.intersection === intersection)) {
          for (const p of crowd.people) if (p.route === route && inRoads(p.rect.minX, p.rect.maxX)) violations.push(`peatón t=${t.toFixed(1)}`);
        }
      });
    }
    expect({ total: violations.length, primeros: violations.slice(0, 2), ultimos: violations.slice(-2) }).toEqual({ total: 0, primeros: [], ultimos: [] });
  }, 60000);
});
