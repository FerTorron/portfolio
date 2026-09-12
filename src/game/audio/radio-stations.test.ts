import { describe, expect, it } from 'vitest';
import { RADIO_STATIONS, nextStation } from './radio-stations';

describe('radio', () => {
  it('el dial pasa por todas las emisoras y vuelve a apagada', () => {
    const visited: (number | null)[] = [];
    let current: number | null = null;
    do {
      current = nextStation(current);
      visited.push(current);
    } while (current !== null);
    expect(visited).toEqual([...RADIO_STATIONS.map((_, i) => i), null]);
  });

  it('todas las emisoras son HTTPS y tienen id de Radio Browser distinto', () => {
    for (const station of RADIO_STATIONS) expect(station.url.startsWith('https://'), station.nombre).toBe(true);
    expect(new Set(RADIO_STATIONS.map((s) => s.uuid)).size).toBe(RADIO_STATIONS.length);
  });
});
