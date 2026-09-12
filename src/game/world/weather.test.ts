import { describe, expect, it } from 'vitest';
import { WEATHER_RAMP, Weather } from './weather';

describe('clima', () => {
  it('arranca despejado', () => {
    const weather = new Weather();
    weather.update(10);
    expect(weather.clima).toBe('despejado');
    expect(weather.intensity).toBe(0);
  });

  it('la lluvia llega y se va de a poco', () => {
    const weather = new Weather();
    weather.set('lluvia');
    weather.update(WEATHER_RAMP / 2);
    expect(weather.intensity).toBeCloseTo(0.5);
    weather.update(WEATHER_RAMP);
    expect(weather.intensity).toBe(1);
    weather.set('despejado');
    weather.update(WEATHER_RAMP / 4);
    expect(weather.intensity).toBeCloseTo(0.75);
    weather.update(WEATHER_RAMP * 2);
    expect(weather.intensity).toBe(0);
  });
});
