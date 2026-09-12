import { describe, expect, it } from 'vitest';
import type { StreetSound } from '../scene';
import { ambienceAt } from './ambience';
import { StreetSounds, type SoundVehicle } from './street-sound';

const DT = 1 / 30;
const RIGHT = { x: 1, z: 0 };
/** Un vehículo que va hacia +z. */
const vehicle = (x: number, z: number, speed = 8, kind: SoundVehicle['kind'] = 'auto') => ({ kind, speed, active: true, sample: { x, z, dirX: 0, dirZ: 1 } });

describe('sonidos de la calle', () => {
  it('el murmullo de la plaza se oye cerca del Obelisco y baja con poca gente', () => {
    expect(ambienceAt(70, 155, 0, 0).plaza).toBeGreaterThan(0.7);
    expect(ambienceAt(70, 155, 0, 0, 1, 0.2).plaza).toBeLessThan(0.2);
    expect(ambienceAt(47, 250, 0, 0).plaza).toBe(0);
  });

  it('el rumor del tránsito baja con poco tránsito pero no se apaga', () => {
    const full = ambienceAt(60, 120, 0, 0, 1).trafico;
    const night = ambienceAt(60, 120, 0, 0, 0.25).trafico;
    expect(night).toBeLessThan(full * 0.6);
    expect(night).toBeGreaterThan(0);
  });

  it('un auto que pasa cerca suena una vez, del lado por el que pasa', () => {
    const sounds = new StreetSounds();
    const car = vehicle(4, -30);
    const heard: StreetSound[] = [];
    for (let t = 0; t < 8; t += DT) {
      car.sample.z += car.speed * DT;
      sounds.update(DT, [car], [], 0, 0, 0, RIGHT);
      heard.push(...sounds.consume().filter((s) => s.kind === 'auto'));
    }
    expect(heard).toHaveLength(1);
    expect(heard[0]?.pan).toBeGreaterThan(0);
    expect(heard[0]?.volume).toBeGreaterThan(0.1);
  });

  it('uno lejos o parado no suena', () => {
    const sounds = new StreetSounds();
    const far = vehicle(30, -30);
    const parked = vehicle(3, 0, 0);
    let heard = 0;
    for (let t = 0; t < 8; t += DT) {
      far.sample.z += far.speed * DT;
      sounds.update(DT, [far, parked], [], 0, 0, 0, RIGHT);
      heard += sounds.consume().filter((s) => s.kind === 'auto').length;
    }
    expect(heard).toBe(0);
  });

  it('la bocina de quien espera se oye según la distancia', () => {
    const near = new StreetSounds();
    near.update(DT, [], [vehicle(5, 0, 0)], 1, 0, 0, RIGHT);
    expect(near.consume()[0]?.volume).toBeGreaterThan(0.8);
    const far = new StreetSounds();
    far.update(DT, [], [vehicle(60, 0, 0)], 1, 0, 0, RIGHT);
    expect(far.consume()).toHaveLength(0);
  });

  it('la bici toca el timbre al pasar y los sonidos sueltos se oyen según la distancia', () => {
    const sounds = new StreetSounds();
    const bici = vehicle(3, -20, 5.5, 'bici');
    const heard: StreetSound[] = [];
    for (let t = 0; t < 8; t += DT) {
      bici.sample.z += bici.speed * DT;
      sounds.update(DT, [bici], [], 0, 0, 0, RIGHT);
      heard.push(...sounds.consume());
    }
    expect(heard.map((s) => s.kind)).toEqual(['timbreBici']);
    sounds.emitNear('ladrido', 5, 0, 0, 0, RIGHT, 20);
    sounds.emitNear('ladrido', 40, 0, 0, 0, RIGHT, 20);
    const barks = sounds.consume();
    expect(barks).toHaveLength(1);
    expect(barks[0]?.pan).toBeGreaterThan(0);
  });

  it('con poco tránsito los bocinazos sueltos se espacian', () => {
    const honks = (density: number) => {
      const sounds = new StreetSounds();
      const around = [vehicle(5, 5, 0), vehicle(-6, 3, 0, 'colectivo'), vehicle(2, -8, 0)];
      let count = 0;
      for (let t = 0; t < 1200; t += 0.1) {
        sounds.update(0.1, around, [], density, 0, 0, RIGHT);
        count += sounds.consume().filter((s) => s.kind.startsWith('bocina')).length;
      }
      return count;
    };
    const day = honks(1);
    expect(day).toBeGreaterThan(20);
    expect(day).toBeGreaterThan(honks(0.25) * 2);
  });
});
