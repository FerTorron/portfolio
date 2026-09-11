import { describe, expect, it } from 'vitest';
import { PLAYER_FOOTPRINT } from '@/game/entities/player';
import { UBICACIONES } from '@/lib/ubicaciones';
import { footprintRect } from './collision';
import { PLAYER_SPAWN, ZONES, createCollision } from './test-layout';
import { ZONE_ENTER_RADIUS, ZONE_EXIT_RADIUS, ZoneTracker, isZoneReachable, type Zone } from './zones';

const ZONAS_DE_PRUEBA: readonly Zone[] = [
  { ubicacion: 'obelisco', x: 0, z: 0 },
  { ubicacion: 'cabina', x: 10, z: 0 },
];

describe('ZoneTracker', () => {
  it('entra con el radio de entrada y sale con el de salida', () => {
    const tracker = new ZoneTracker(ZONAS_DE_PRUEBA);
    expect(tracker.update(1.6, 0)).toBeNull();
    expect(tracker.update(1.4, 0)?.ubicacion).toBe('obelisco');
    expect(tracker.update(1.7, 0)?.ubicacion).toBe('obelisco');
    expect(tracker.update(1.9, 0)).toBeNull();
    expect(tracker.update(1.7, 0)).toBeNull();
  });

  it('yendo y viniendo sobre el borde cambia una sola vez por cruce real', () => {
    const tracker = new ZoneTracker(ZONAS_DE_PRUEBA);
    let changes = 0;
    let previous: Zone | null = null;
    for (let i = 0; i < 20; i++) {
      for (let d = 1.4; d <= 1.75; d += 0.05) {
        const zone = tracker.update(d, 0);
        if (zone !== previous) changes++;
        previous = zone;
      }
      for (let d = 1.75; d >= 1.4; d -= 0.05) {
        const zone = tracker.update(d, 0);
        if (zone !== previous) changes++;
        previous = zone;
      }
    }
    // Entra una vez al principio y nunca sale: 1.75 no supera el radio de salida.
    expect(changes).toBe(1);
  });

  it('elige la zona más cercana', () => {
    const tracker = new ZoneTracker([
      { ubicacion: 'obelisco', x: 0, z: 0 },
      { ubicacion: 'cabina', x: 2, z: 0 },
    ]);
    expect(tracker.update(1.2, 0)?.ubicacion).toBe('cabina');
  });
});

describe('zonas de la escena de prueba', () => {
  const grid = createCollision();

  it('hay exactamente una zona por ubicación', () => {
    for (const ubicacion of UBICACIONES) {
      expect(ZONES.filter((z) => z.ubicacion === ubicacion)).toHaveLength(1);
    }
  });

  it.each(ZONES.map((z) => [z.ubicacion, z] as const))('%s está sobre celdas libres y es alcanzable', (_, zone) => {
    expect(grid.overlaps(footprintRect(zone.x, zone.z, { halfX: 0.05, halfZ: 0.05 }))).toBe(false);
    expect(isZoneReachable(zone, grid, PLAYER_FOOTPRINT)).toBe(true);
  });

  it('los radios de entrada de dos zonas no se superponen', () => {
    for (const a of ZONES) {
      for (const b of ZONES) {
        if (a === b) continue;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(ZONE_ENTER_RADIUS * 2);
      }
    }
  });

  it('el jugador no aparece adentro de una zona', () => {
    for (const zone of ZONES) {
      expect(Math.hypot(zone.x - PLAYER_SPAWN.x, zone.z - PLAYER_SPAWN.z)).toBeGreaterThan(ZONE_EXIT_RADIUS);
    }
  });
});
