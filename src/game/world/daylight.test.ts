import { describe, expect, it } from 'vitest';
import type { Palette } from '@/game/core/palette';
import { daylightAt, periodAt, skyGradient } from './daylight';

const PALETTE: Palette = {
  cream: '#fff3e0',
  sand: '#ffe4c4',
  peach: '#ffc9a3',
  sky: '#7fd3e8',
  night: '#1a0f2e',
  panel: '#2a1a45',
  line: '#3a2758',
  pink: '#ff2e88',
  coral: '#ff6b8a',
  orange: '#ff8a3d',
  amber: '#ffc24b',
  teal: '#16c2c2',
  violet: '#7b3fe4',
};

const angleDelta = (a: number, b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);

describe('luz según la hora', () => {
  it('a las 18 reproduce el look ajustado de la ciudad', () => {
    const day = daylightAt(18, PALETTE);
    expect(day.elevation).toBe(32);
    expect(day.azimuth).toBe(20);
    expect(day.intensity).toBe(6);
    expect(day.fillIntensity).toBe(2.3);
    expect(day.fog).toBe(PALETTE.orange);
    expect(day.night).toBe(0);
  });

  it('de noche prende las luces y de día no', () => {
    expect(daylightAt(2, PALETTE).night).toBe(1);
    expect(daylightAt(23.5, PALETTE).night).toBe(1);
    expect(daylightAt(13, PALETTE).night).toBe(0);
  });

  it('cambia de a poco: nada salta de un minuto al siguiente', () => {
    let previous = daylightAt(0, PALETTE);
    for (let minute = 1; minute <= 24 * 60; minute++) {
      const current = daylightAt(minute / 60, PALETTE);
      expect(Math.abs(current.elevation - previous.elevation), `elevación a los ${minute} min`).toBeLessThan(1.5);
      expect(angleDelta(previous.azimuth, current.azimuth), `azimut a los ${minute} min`).toBeLessThan(2);
      expect(Math.abs(current.intensity - previous.intensity), `intensidad a los ${minute} min`).toBeLessThan(0.1);
      previous = current;
    }
  });

  it('da la vuelta al día', () => {
    expect(daylightAt(24, PALETTE)).toEqual(daylightAt(0, PALETTE));
    expect(daylightAt(-1, PALETTE)).toEqual(daylightAt(23, PALETTE));
  });

  it('usa colores válidos', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const day = daylightAt(h, PALETTE);
      for (const color of [day.sunColor, day.fillSky, day.fillGround, day.fog, ...day.sky]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
    expect(skyGradient(daylightAt(18, PALETTE).sky)).toBe(
      `linear-gradient(180deg, ${PALETTE.violet} 0%, ${PALETTE.pink} 38%, ${PALETTE.orange} 72%, ${PALETTE.amber} 100%)`,
    );
  });

  it('nombra los momentos del día', () => {
    expect(periodAt(3)).toBe('Noche');
    expect(periodAt(6.5)).toBe('Amanecer');
    expect(periodAt(13)).toBe('Mediodía');
    expect(periodAt(18.5)).toBe('Golden hour');
    expect(periodAt(19.5)).toBe('Atardecer');
    expect(periodAt(20.5)).toBe('Blue hour');
    expect(periodAt(22)).toBe('Noche');
  });
});
