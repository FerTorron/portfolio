import { describe, expect, it } from 'vitest';
import { PLAYER_FOOTPRINT } from '@/game/entities/player';
import { UBICACIONES } from '@/lib/ubicaciones';
import { footprintRect, reachableCells } from './collision';
import { PLAYER_SPAWN, ZONES, createCollision } from './test-layout';
import { MIN_ZONE_SEPARATION, ZONE_EXIT_RADIUS, ZoneTracker, type Zone } from './zones';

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
  const reachable = reachableCells(grid, PLAYER_FOOTPRINT, PLAYER_SPAWN.x, PLAYER_SPAWN.z);

  it('hay exactamente una zona por ubicación', () => {
    for (const ubicacion of UBICACIONES) {
      expect(ZONES.filter((z) => z.ubicacion === ubicacion)).toHaveLength(1);
    }
  });

  it.each(ZONES.map((z) => [z.ubicacion, z] as const))(
    '%s está sobre celdas libres y se llega caminando desde el spawn',
    (_, zone) => {
      expect(grid.overlaps(footprintRect(zone.x, zone.z, { halfX: 0.05, halfZ: 0.05 }))).toBe(false);
      const cell = grid.cellAt(zone.x, zone.z);
      expect(reachable.has(`${cell.col},${cell.row}`)).toBe(true);
    },
  );

  it('dos zonas están lo bastante lejos para que la histéresis no las confunda', () => {
    for (const a of ZONES) {
      for (const b of ZONES) {
        if (a === b) continue;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(MIN_ZONE_SEPARATION);
      }
    }
  });

  it('el jugador no aparece adentro de una zona', () => {
    for (const zone of ZONES) {
      expect(Math.hypot(zone.x - PLAYER_SPAWN.x, zone.z - PLAYER_SPAWN.z)).toBeGreaterThan(ZONE_EXIT_RADIUS);
    }
  });
});
