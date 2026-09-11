import { describe, expect, it } from 'vitest';
import { Pedestrians } from './pedestrians';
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
});
