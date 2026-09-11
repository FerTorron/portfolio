import { CollisionGrid, type Rect } from '../collision';
import {
  AVENUE,
  MAP,
  OBELISK,
  TILE,
  buildBuildings,
  buildProps,
  buildRegions,
  laneDashRows,
  type CityBuilding,
  type CityProps,
  type TileId,
} from './layout';

/** Grilla de tiles de 1 unidad. Fila = z, columna = x, desde MAP.minX/minZ. */
export interface TileGrid {
  width: number;
  depth: number;
  originX: number;
  originZ: number;
  tiles: Uint8Array;
}

const BLOCKED_TILES = new Set<number>([TILE.WATER, TILE.WATER_2, TILE.WATER_3, TILE.BUILDING, TILE.PLANTER]);

export const isBlockedTile = (id: number) => BLOCKED_TILES.has(id);

export function buildTileGrid(): TileGrid {
  const width = MAP.maxX - MAP.minX;
  const depth = MAP.maxZ - MAP.minZ;
  const tiles = new Uint8Array(width * depth).fill(TILE.BUILDING);
  const grid = { width, depth, originX: MAP.minX, originZ: MAP.minZ, tiles };

  for (const r of buildRegions()) {
    for (let z = Math.max(r.z0, MAP.minZ); z < Math.min(r.z1, MAP.maxZ); z++) {
      for (let x = Math.max(r.x0, MAP.minX); x < Math.min(r.x1, MAP.maxX); x++) setTile(grid, x, z, r.tile);
    }
  }
  for (const z of laneDashRows()) {
    for (const x of AVENUE.laneDashesX) if (tileAt(grid, x, z) === TILE.ASPHALT) setTile(grid, x, z, TILE.DASH_Z);
  }
  return grid;
}

function setTile(grid: TileGrid, x: number, z: number, tile: TileId) {
  const col = Math.floor(x) - grid.originX;
  const row = Math.floor(z) - grid.originZ;
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.depth) return;
  grid.tiles[row * grid.width + col] = tile;
}

export function tileAt(grid: TileGrid, x: number, z: number): number {
  const col = Math.floor(x) - grid.originX;
  const row = Math.floor(z) - grid.originZ;
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.depth) return TILE.WATER;
  return grid.tiles[row * grid.width + col] ?? TILE.WATER;
}

const square = (x: number, z: number, half: number): Rect => ({
  minX: x - half,
  maxX: x + half,
  minZ: z - half,
  maxZ: z + half,
});

/** Obstáculos fijos que no son tiles: troncos, faroles, bancos, kiosco, cabina, Obelisco. */
export function propRects(props: CityProps): Rect[] {
  const rects: Rect[] = [];
  for (const [x, z] of props.palms) rects.push(square(x, z, 0.4));
  for (const [x, z] of props.lamps) rects.push(square(x, z, 0.3));
  for (const light of props.trafficLights) rects.push(square(light.x, light.z, 0.3));
  for (const b of props.benches) {
    rects.push(
      b.along === 'x'
        ? { minX: b.x - 1.5, maxX: b.x + 1.5, minZ: b.z - 0.45, maxZ: b.z + 0.45 }
        : { minX: b.x - 0.45, maxX: b.x + 0.45, minZ: b.z - 1.5, maxZ: b.z + 1.5 },
    );
  }
  for (const [x, z] of props.avocadoCrates) rects.push(square(x, z, 0.45));
  rects.push({ minX: props.newsstand.x - 1.5, maxX: props.newsstand.x + 1.5, minZ: props.newsstand.z - 1.25, maxZ: props.newsstand.z + 1.25 });
  rects.push({ minX: props.phoneBooth.x - 0.7, maxX: props.phoneBooth.x + 0.7, minZ: props.phoneBooth.z - 0.45, maxZ: props.phoneBooth.z + 0.45 });
  rects.push(square(OBELISK.x, OBELISK.z, OBELISK.base / 2));
  return rects;
}

export interface CityData {
  tiles: TileGrid;
  buildings: CityBuilding[];
  props: CityProps;
  collision: CollisionGrid;
}

export function buildCityData(): CityData {
  const tiles = buildTileGrid();
  const buildings = buildBuildings();
  const props = buildProps();
  const collision = new CollisionGrid(tiles.width, tiles.depth, tiles.originX, tiles.originZ, 1);
  for (let row = 0; row < tiles.depth; row++) {
    for (let col = 0; col < tiles.width; col++) {
      if (isBlockedTile(tiles.tiles[row * tiles.width + col] ?? TILE.WATER)) collision.setBlockedCell(col, row);
    }
  }
  for (const b of buildings) collision.blockRect({ minX: b.x0, maxX: b.x1, minZ: b.z0, maxZ: b.z1 });
  for (const rect of propRects(props)) collision.blockRect(rect);
  return { tiles, buildings, props, collision };
}
