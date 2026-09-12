import { describe, expect, it } from 'vitest';
import { FlamingoFlight, IDLE_TO_FLY, catFrame, tangoTime } from './secrets';

const DT = 1 / 30;
const circle = { cx: 0, cz: 0, radius: 18, height: 16 };

describe('secretos', () => {
  it('el flamenco vuela si el jugador se queda quieto cerca, y no si se mueve', () => {
    const moving = new FlamingoFlight(-20, 8.7, -30, circle);
    for (let t = 0; t < IDLE_TO_FLY * 2; t += DT) moving.update(DT, true, -18, -28);
    expect(moving.flying).toBe(false);

    const far = new FlamingoFlight(-20, 8.7, -30, circle);
    for (let t = 0; t < IDLE_TO_FLY * 2; t += DT) far.update(DT, false, 80, 80);
    expect(far.flying).toBe(false);

    const still = new FlamingoFlight(-20, 8.7, -30, circle);
    for (let t = 0; t < IDLE_TO_FLY + 0.1; t += DT) still.update(DT, false, -18, -28);
    expect(still.flying).toBe(true);
  });

  it('da una vuelta alrededor del centro y vuelve a su lugar', () => {
    const flight = new FlamingoFlight(-20, 8.7, -30, circle);
    for (let t = 0; t < IDLE_TO_FLY + 0.1; t += DT) flight.update(DT, false, -18, -28);
    let maxAngleCovered = 0;
    let lastAngle = Math.atan2(flight.z, flight.x);
    const steps = Math.ceil(flight.duration / DT) + 30;
    for (let i = 0; i < steps && flight.flying; i++) {
      flight.update(DT, false, -18, -28);
      if (flight.flying && flight.y === circle.height) {
        expect(Math.hypot(flight.x, flight.z)).toBeCloseTo(circle.radius, 3);
        const angle = Math.atan2(flight.z, flight.x);
        let delta = angle - lastAngle;
        if (delta < -Math.PI) delta += Math.PI * 2;
        if (delta > Math.PI) delta -= Math.PI * 2;
        maxAngleCovered += delta;
        lastAngle = angle;
      } else {
        lastAngle = Math.atan2(flight.z, flight.x);
      }
    }
    expect(flight.flying).toBe(false);
    expect([flight.x, flight.y, flight.z]).toEqual([-20, 8.7, -30]);
    expect(maxAngleCovered).toBeGreaterThan(Math.PI * 1.8);
  });

  it('el tango es a las 3 de la mañana y el gato duerme de noche', () => {
    expect(tangoTime(3.2)).toBe(true);
    expect(tangoTime(2.99)).toBe(false);
    expect(tangoTime(15.5)).toBe(false);
    expect(catFrame(10, true, true)).toBe(3);
    expect(catFrame(0, false, true)).toBe(2);
    expect([0, 1]).toContain(catFrame(5, false, false));
  });
});
