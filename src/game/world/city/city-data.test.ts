import { describe, expect, it } from 'vitest';
import { canRender } from '@/game/core/pixel-font';
import { PLAYER_FOOTPRINT } from '@/game/entities/player';
import { UBICACIONES } from '@/lib/ubicaciones';
import { footprintRect, reachableCells } from '../collision';
import { MIN_ZONE_SEPARATION } from '../zones';
import {
  BEACH,
  CHORI_CART,
  CITY_LIFE,
  ROOFTOP_ADS,
  CITY_SPAWN,
  CITY_ZONES,
  GUIDE_PAGES,
  MAP,
  OBELISK,
  PEDESTRIAN_ROUTES,
  PLAZA,
  SIGN_TEXTS,
  TILE,
  TRAFFIC,
  islandHalfWidth,
  lettersRects,
} from './layout';
import { emptySample } from './paths';
import { routeLoop } from './pedestrians';
import { buildCityData, isBlockedTile, tileAt, worldTileAt } from './tilemap';
import { VEHICLE_DIMENSIONS, crossLoop, laneLoop } from './traffic';

const city = buildCityData();
const reachable = reachableCells(city.collision, PLAYER_FOOTPRINT, CITY_SPAWN.x, CITY_SPAWN.z);
const ROAD_TILES = new Set<number>([TILE.ASPHALT, TILE.DASH_Z, TILE.CROSSWALK, TILE.BUS_LANE, TILE.STOP_LINE]);
const ISLAND_TILES = new Set<number>([TILE.LAWN, TILE.FLOWERS, TILE.PLAZA_STONE, TILE.PAVER]);
const tile = (x: number, z: number) => worldTileAt(city.tiles, city.plaza, x, z);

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
          expect(tile(x + 0.5, z + 0.5), `${b.id} sobre un tile que no es edificio en ${key}`).toBe(TILE.BUILDING);
        }
      }
    }
  });

  it('los carriles van sobre la calzada y rodean la isla del Obelisco', () => {
    const sample = emptySample();
    for (const lane of TRAFFIC.lanes) {
      const loop = laneLoop(lane);
      const half = VEHICLE_DIMENSIONS[lane.kind].width / 2;
      for (let d = 0; d < loop.length; d += 0.5) {
        loop.sample(d, sample);
        if (sample.z >= MAP.maxZ) continue; // el giro de abajo pasa fuera del mapa
        const where = `carril ${lane.westX} en (${sample.x.toFixed(1)}, ${sample.z.toFixed(1)})`;
        expect(ROAD_TILES.has(tile(sample.x, sample.z)), where).toBe(true);
        if (sample.z > PLAZA.cz - PLAZA.halfLength && sample.z < PLAZA.cz + PLAZA.halfLength) {
          expect(Math.abs(sample.x - PLAZA.centerX) - half, where).toBeGreaterThan(islandHalfWidth(sample.z) + 0.5);
        }
      }
    }
  });

  it('el circuito de las transversales va por calles y cruza las veredas por la senda', () => {
    const sample = emptySample();
    const loop = crossLoop();
    const allowed = new Set<number>([...ROAD_TILES, TILE.STREET, TILE.CROSSWALK_X]);
    for (let d = 0; d < loop.length; d += 0.5) {
      loop.sample(d, sample);
      const where = `transversal en (${sample.x.toFixed(1)}, ${sample.z.toFixed(1)})`;
      expect(allowed.has(tile(sample.x, sample.z)), where).toBe(true);
    }
  });

  it('las paradas de colectivo y los semáforos quedan en la vereda, junto al carril', () => {
    for (const stop of city.props.busStops) {
      for (let z = stop.z - 3; z <= stop.z + 3; z += 1) expect(tile(stop.x, z), `parada en (${stop.x}, ${z})`).toBe(TILE.SIDEWALK);
      const curb = stop.side === 'west' ? stop.x + 1 : stop.x - 1;
      expect(tile(curb, stop.z)).toBe(TILE.BUS_LANE);
    }
    for (const light of city.props.trafficLights) {
      expect([TILE.SIDEWALK, TILE.CROSSWALK_X] as number[], `semáforo en (${light.x}, ${light.z})`).toContain(tile(light.x, light.z));
    }
  });

  it('los recorridos de peatones no chocan con nada', () => {
    const sample = emptySample();
    const feet = { halfX: 0.4, halfZ: 0.4 };
    PEDESTRIAN_ROUTES.forEach((route, i) => {
      const loop = routeLoop(route);
      for (let d = 0; d < loop.length; d += 0.5) {
        loop.sample(d, sample);
        const blocked = city.collision.overlaps(footprintRect(sample.x, sample.z, feet));
        expect(blocked, `ruta ${i} bloqueada en (${sample.x.toFixed(2)}, ${sample.z.toFixed(2)})`).toBe(false);
      }
    });
  });

  it('el Obelisco, las letras, el mástil y los bancos quedan dentro de la isla', () => {
    const letters = lettersRects();
    const points: [string, number, number][] = [
      ['obelisco', OBELISK.x, OBELISK.z],
      ...letters.map((r) => ['letras', (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2] as [string, number, number]),
      ['mástil', city.props.plaza.flag.x, city.props.plaza.flag.z],
      ['kiosco', city.props.newsstand.x, city.props.newsstand.z],
      ...city.props.benches.filter((b) => b.z > 100).map((b) => ['banco', b.x, b.z] as [string, number, number]),
    ];
    for (const [name, x, z] of points) expect(ISLAND_TILES.has(tile(x, z)), `${name} en (${x}, ${z})`).toBe(true);
  });

  it('frente a la plaza las veredas siguen hasta los edificios', () => {
    const torre = city.buildings.find((b) => b.landmark === 'torre-reclee');
    expect(torre).toBeDefined();
    if (!torre) return;
    for (let x = torre.x1 + 0.5; x < torre.x1 + 6; x += 1) expect(tile(x, 160)).toBe(TILE.SIDEWALK);
  });

  it('el agua y los edificios bloquean; la vereda no', () => {
    expect(isBlockedTile(tileAt(city.tiles, -10, 100))).toBe(true);
    expect(isBlockedTile(tile(47, 100))).toBe(false);
  });

  it('la fuente pixel puede dibujar todos los carteles y lo que dice el guía', () => {
    for (const text of [...SIGN_TEXTS, ...GUIDE_PAGES.flat()]) expect(canRender(text), text).toBe(true);
  });

  it('la playa, el pescador y el carrito quedan donde corresponde', () => {
    for (const umbrella of BEACH.umbrellas) expect(tile(umbrella.x, umbrella.z), `sombrilla en ${umbrella.x}`).toBe(TILE.SAND);
    for (const person of BEACH.people) expect(tile(person.x, person.z), `bañista en ${person.x}`).toBe(TILE.SAND);
    expect(tile(BEACH.tower.x, BEACH.tower.z)).toBe(TILE.SAND);
    expect(tile(BEACH.fisherman.x, BEACH.fisherman.z)).toBe(TILE.PROMENADE);
    expect(ISLAND_TILES.has(tile(CHORI_CART.x, CHORI_CART.z))).toBe(true);
    const beside = city.collision.cellAt(CHORI_CART.x, CHORI_CART.z + 2);
    expect(reachable.has(`${beside.col},${beside.row}`)).toBe(true);
    for (const text of [...ROOFTOP_ADS.map((ad) => ad.text), 'CHORIPÁN', 'VICE AIRES']) expect(canRender(text), text).toBe(true);
  });

  it('palomas, guía, gato y pareja de tango quedan en lugares libres', () => {
    for (const flock of CITY_LIFE.flocks) {
      expect(isBlockedTile(tile(flock.x, flock.z)), `bandada en (${flock.x}, ${flock.z})`).toBe(false);
    }
    const guideCell = city.collision.cellAt(CITY_LIFE.guide.x + 1, CITY_LIFE.guide.z);
    expect(reachable.has(`${guideCell.col},${guideCell.row}`)).toBe(true);
    const roof = city.buildings.find(
      (b) => CITY_LIFE.cat.x > b.x0 && CITY_LIFE.cat.x < b.x1 && CITY_LIFE.cat.z > b.z0 && CITY_LIFE.cat.z < b.z1,
    );
    expect(roof?.floors).toBe(1);
    expect(city.collision.overlaps(footprintRect(CITY_LIFE.tango.x, CITY_LIFE.tango.z, { halfX: 0.8, halfZ: 0.4 }))).toBe(false);
  });
});
