import { describe, expect, it } from 'vitest';
import { LIGHT_PERIOD, crossLight, pedestriansMayCross, vehicleLight } from './signals';

describe('semáforos', () => {
  it('la avenida y la transversal nunca tienen paso a la vez', () => {
    for (let t = 0; t < LIGHT_PERIOD * 2; t += 0.05) {
      if (crossLight(t, 3) !== 'rojo') expect(vehicleLight(t, 3), `t = ${t.toFixed(2)}`).toBe('rojo');
    }
  });

  it('entre una fase y otra hay rojo para todos', () => {
    let allRed = 0;
    for (let t = 0; t < LIGHT_PERIOD; t += 0.05) if (vehicleLight(t, 0) === 'rojo' && crossLight(t, 0) === 'rojo') allRed++;
    expect(allRed * 0.05).toBeGreaterThanOrEqual(1.9);
  });

  it('los peatones cruzan la avenida solo con la avenida en rojo', () => {
    for (let t = 0; t < LIGHT_PERIOD * 2; t += 0.05) {
      if (pedestriansMayCross(t, 7)) expect(vehicleLight(t, 7), `t = ${t.toFixed(2)}`).toBe('rojo');
    }
  });

  it('cada fase tiene su verde', () => {
    const states = new Set<string>();
    for (let t = 0; t < LIGHT_PERIOD; t += 0.1) states.add(`${vehicleLight(t, 0)}/${crossLight(t, 0)}`);
    expect(states.has('verde/rojo')).toBe(true);
    expect(states.has('rojo/verde')).toBe(true);
  });
});
