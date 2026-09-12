import { describe, expect, it } from 'vitest';
import { CAMERA_PITCH, CAMERA_YAW } from '@/game/core/camera';
import { PLAYER_FOOTPRINT } from '@/game/entities/player';
import { footprintRect, reachableCells } from '../collision';
import { MIN_ZONE_SEPARATION } from '../zones';
import { CITY_SPAWN, CITY_ZONES, FLOOR_HEIGHT, TILE } from './layout';
import { STICKERS, stickerAt } from './stickers';
import { buildCityData, worldTileAt } from './tilemap';
import { TRANSIT_STOPS, destinationsFrom, transitAt } from './transit';

const city = buildCityData();
const reachable = reachableCells(city.collision, PLAYER_FOOTPRINT, CITY_SPAWN.x, CITY_SPAWN.z);
const ROAD_TILES = new Set<number>([TILE.ASPHALT, TILE.DASH_Z, TILE.CROSSWALK, TILE.CROSSWALK_X, TILE.BUS_LANE, TILE.STOP_LINE, TILE.STREET]);
/** Se llega caminando y no queda sobre una calzada ni una senda (ahí pasan los autos). */
const walkable = (x: number, z: number) => {
  const cell = city.collision.cellAt(x, z);
  const onRoad = [-0.9, 0, 0.9].some((dx) => [-0.9, 0, 0.9].some((dz) => ROAD_TILES.has(worldTileAt(city.tiles, city.plaza, x + dx, z + dz))));
  return !city.collision.overlaps(footprintRect(x, z, PLAYER_FOOTPRINT)) && reachable.has(`${cell.col},${cell.row}`) && !onRoad;
};

const DEG = Math.PI / 180;
/** Hacia dónde queda la cámara inicial vista desde el piso. */
const TO_CAMERA = [Math.sin(CAMERA_YAW * DEG) * Math.cos(CAMERA_PITCH * DEG), Math.sin(CAMERA_PITCH * DEG), Math.cos(CAMERA_YAW * DEG) * Math.cos(CAMERA_PITCH * DEG)] as const;
/** El edificio que corta el rayo desde (x, z) hacia la cámara inicial, si hay uno. */
const hiddenByBuilding = (x: number, z: number) =>
  city.buildings.find((b) => {
    let near = 0;
    let far = Infinity;
    const slabs = [
      [x, TO_CAMERA[0], b.x0, b.x1],
      [0.1, TO_CAMERA[1], 0, b.floors * FLOOR_HEIGHT],
      [z, TO_CAMERA[2], b.z0, b.z1],
    ] as const;
    for (const [origin, dir, lo, hi] of slabs) {
      const t1 = (lo - origin) / dir;
      const t2 = (hi - origin) / dir;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    return near <= far;
  })?.id;

describe('colectivo y subte', () => {
  it.each(TRANSIT_STOPS.map((s) => [s.nombre, s] as const))('%s: se llega caminando y no pisa ninguna zona', (_, stop) => {
    expect(walkable(stop.x, stop.z)).toBe(true);
    for (const zone of CITY_ZONES) expect(Math.hypot(zone.x - stop.x, zone.z - stop.z), zone.ubicacion).toBeGreaterThan(MIN_ZONE_SEPARATION);
  });

  it('las paradas quedan separadas y cada una se detecta desde su punto', () => {
    for (const a of TRANSIT_STOPS) {
      expect(transitAt(a.x, a.z)?.id).toBe(a.id);
      for (const b of TRANSIT_STOPS) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(6);
    }
    expect(transitAt(CITY_SPAWN.x, CITY_SPAWN.z)).toBeNull();
  });

  it('desde una parada se va a las otras del mismo transporte', () => {
    const colectivo = TRANSIT_STOPS.filter((s) => s.kind === 'colectivo');
    const subte = TRANSIT_STOPS.filter((s) => s.kind === 'subte');
    expect(destinationsFrom(colectivo[0]?.id ?? '')).toHaveLength(colectivo.length - 1);
    expect(destinationsFrom(subte[0]?.id ?? '').every((s) => s.kind === 'subte')).toBe(true);
  });
});

describe('figuritas', () => {
  it.each(STICKERS.map((s) => [s.nombre, s] as const))('%s: se llega caminando, lejos de zonas y paradas', (_, sticker) => {
    expect(walkable(sticker.x, sticker.z)).toBe(true);
    for (const zone of CITY_ZONES) expect(Math.hypot(zone.x - sticker.x, zone.z - sticker.z), zone.ubicacion).toBeGreaterThan(2.5);
    for (const stop of TRANSIT_STOPS) expect(Math.hypot(stop.x - sticker.x, stop.z - sticker.z), stop.nombre).toBeGreaterThan(2.5);
  });

  it.each(STICKERS.map((s) => [s.nombre, s] as const))('%s: tirada en el piso, no la tapa ningún edificio desde la cámara inicial', (_, sticker) => {
    expect(hiddenByBuilding(sticker.x, sticker.z)).toBeUndefined();
  });

  it('están repartidas y cada una se junta una sola vez', () => {
    for (const a of STICKERS) for (const b of STICKERS) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(8);
    const first = STICKERS[0];
    if (!first) return;
    expect(stickerAt(first.x, first.z, new Set())?.id).toBe(first.id);
    expect(stickerAt(first.x, first.z, new Set([first.id]))).toBeNull();
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
  });
});
