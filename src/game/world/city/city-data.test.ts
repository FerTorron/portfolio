import { describe, expect, it } from 'vitest';
import { canRender } from '@/game/core/pixel-font';
import { PLAYER_FOOTPRINT } from '@/game/entities/player';
import { UBICACIONES } from '@/lib/ubicaciones';
import { footprintRect, reachableCells } from '../collision';
import { MIN_ZONE_SEPARATION } from '../zones';
import {
  CITY_SPAWN,
  CITY_ZONES,
  MAP,
  PEDESTRIAN_ROUTES,
  SIGN_TEXTS,
  TILE,
  TRAFFIC,
} from './layout';
import { avenueLoop, emptySample, rectLoop } from './paths';
import { buildCityData, isBlockedTile, tileAt } from './tilemap';

const city = buildCityData();
const reachable = reachableCells(city.collision, PLAYER_FOOTPRINT, CITY_SPAWN.x, CITY_SPAWN.z);
const ROAD_TILES = new Set<number>([TILE.ASPHALT, TILE.DASH_Z, TILE.CROSSWALK, TILE.BUS_LANE, TILE.STOP_LINE]);

describe('datos de la ciudad', () => {
  it('el spawn es caminable', () => {
    expect(city.collision.overlaps(footprintRect(CITY_SPAWN.x, CITY_SPAWN.z, PLAYER_FOOTPRINT))).toBe(false);
  });

  it('hay exactamente una zona por ubicación', () => {
    for (const ubicacion of UBICACIONES) {
      expect(CITY_ZONES.filter((z) => z.ubicacion === ubicacion)).toHaveLength(1);
    }
  });

  it.each(CITY_ZONES.map((z) => [z.ubicacion, z] as const))('%s se alcanza caminando desde el spawn', (_, zone) => {
    const cell = city.collision.cellAt(zone.x, zone.z);
    expect(reachable.has(`${cell.col},${cell.row}`)).toBe(true);
  });

  it('las zonas están separadas lo suficiente para la histéresis', () => {
    for (const a of CITY_ZONES) {
      for (const b of CITY_ZONES) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(MIN_ZONE_SEPARATION);
      }
    }
  });

  it('los edificios no se pisan y quedan sobre tiles de edificio', () => {
    const occupied = new Map<string, string>();
    for (const b of city.buildings) {
      expect(b.x0).toBeGreaterThanOrEqual(MAP.minX);
      expect(b.z1).toBeLessThanOrEqual(MAP.maxZ);
      for (let z = b.z0; z < b.z1; z++) {
        for (let x = b.x0; x < b.x1; x++) {
          const key = `${x},${z}`;
          expect(occupied.get(key), `${b.id} pisa a ${occupied.get(key)} en ${key}`).toBeUndefined();
          occupied.set(key, b.id);
          expect(tileAt(city.tiles, x, z), `${b.id} sobre un tile que no es edificio en ${key}`).toBe(TILE.BUILDING);
        }
      }
    }
  });

  it('los carriles de tránsito van sobre la calzada', () => {
    const sample = emptySample();
    for (const lane of TRAFFIC.lanes) {
      const loop = avenueLoop(lane.westX, lane.eastX, TRAFFIC.zStart, TRAFFIC.zEnd);
      for (let d = 0; d < loop.length; d += 0.5) {
        loop.sample(d, sample);
        if (sample.z >= MAP.maxZ) continue; // el giro de abajo pasa fuera del mapa
        const tile = tileAt(city.tiles, sample.x, sample.z);
        expect(ROAD_TILES.has(tile), `carril ${lane.westX} en (${sample.x.toFixed(1)}, ${sample.z.toFixed(1)}): tile ${tile}`).toBe(true);
      }
    }
  });

  it('los recorridos de peatones no chocan con nada', () => {
    const sample = emptySample();
    const feet = { halfX: 0.4, halfZ: 0.4 };
    for (const route of PEDESTRIAN_ROUTES) {
      const loop = rectLoop(route.x0, route.z0, route.x1, route.z1);
      for (let d = 0; d < loop.length; d += 0.5) {
        loop.sample(d, sample);
        const blocked = city.collision.overlaps(footprintRect(sample.x, sample.z, feet));
        expect(blocked, `ruta ${route.x0},${route.z0} bloqueada en (${sample.x}, ${sample.z})`).toBe(false);
      }
    }
  });

  it('el agua y los edificios bloquean; la vereda no', () => {
    expect(isBlockedTile(tileAt(city.tiles, -10, 100))).toBe(true);
    expect(isBlockedTile(tileAt(city.tiles, 47, 100))).toBe(false);
  });

  it('la fuente pixel puede dibujar todos los carteles', () => {
    for (const text of SIGN_TEXTS) expect(canRender(text), text).toBe(true);
  });
});
