import { describe, expect, it } from 'vitest';
import { ambienceAt } from './ambience';
import { CITY_SPAWN } from './layout';

describe('ambiente por zonas', () => {
  it('en la avenida manda el tránsito y en la playa las olas', () => {
    const avenue = ambienceAt(60, 120, 0, 0);
    const beach = ambienceAt(30, 10, 0, 0);
    expect(avenue.trafico).toBe(1);
    expect(avenue.olas).toBe(0);
    expect(beach.olas).toBeGreaterThan(0.8);
    expect(beach.trafico).toBeLessThan(avenue.trafico);
  });

  it('lejos de la avenida el tránsito se apaga de a poco', () => {
    const near = ambienceAt(100, 150, 0, 0).trafico;
    const far = ambienceAt(135, 150, 0, 0).trafico;
    expect(near).toBeGreaterThan(far);
    expect(ambienceAt(-30, 150, 0, 0).trafico).toBe(0);
  });

  it('los grillos cantan de noche y se callan con lluvia', () => {
    expect(ambienceAt(CITY_SPAWN.x, CITY_SPAWN.z, 0, 0).grillos).toBe(0);
    expect(ambienceAt(CITY_SPAWN.x, CITY_SPAWN.z, 1, 0).grillos).toBe(1);
    expect(ambienceAt(CITY_SPAWN.x, CITY_SPAWN.z, 1, 1).grillos).toBe(0);
  });
});
