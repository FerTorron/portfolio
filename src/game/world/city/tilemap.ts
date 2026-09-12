import { CollisionGrid, type Rect } from '../collision';
import { SUBTE_STATIONS, subteRect } from './transit';
import {
  AVENUE,
  BEACH,
  CHORI_CART,
  CITY_LIFE,
  MAP,
  MEDIAN_HALF,
  OBELISK,
  PLAZA,
  PLAZA_DEFORM_X,
  PLAZA_GRID,
  TILE,
  buildBuildings,
  buildProps,
  buildRegions,
  laneDashRows,
  lettersRects,
  plazaShift,
  plazaTileFor,
  type CityBuilding,
  type CityProps,
  type TileId,
} from './layout';

/** Grilla de tiles de 1 unidad. Fila = z, columna = x, desde el origen. */
export interface TileGrid {
  width: number;
  depth: number;
  originX: number;
  originZ: number;
  tiles: Uint8Array;
}

// Los canteros del medio se pueden pisar: solo bloquean los troncos de las palmeras.
const BLOCKED_TILES = new Set<number>([TILE.WATER, TILE.WATER_2, TILE.WATER_3, TILE.BUILDING]);

export const isBlockedTile = (id: number) => BLOCKED_TILES.has(id);

/** La avenida recta: frente a la plaza, el shader y `worldTileAt` la deforman. */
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

/** La isla de la plaza en coordenadas reales. */
export function buildPlazaGrid(): TileGrid {
  const { width, depth, originX, originZ } = PLAZA_GRID;
  const tiles = new Uint8Array(width * depth);
  for (let row = 0; row < depth; row++) {
    for (let col = 0; col < width; col++) tiles[row * width + col] = plazaTileFor(originX + col + 0.5, originZ + row + 0.5);
  }
  return { width, depth, originX, originZ, tiles };
}

function setTile(grid: TileGrid, x: number, z: number, tile: TileId) {
  const col = Math.floor(x) - grid.originX;
  const row = Math.floor(z) - grid.originZ;
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.depth) return;
  grid.tiles[row * grid.width + col] = tile;
}

export function tileAt(grid: TileGrid, x: number, z: number, outside: number = TILE.WATER): number {
  const col = Math.floor(x) - grid.originX;
  const row = Math.floor(z) - grid.originZ;
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.depth) return outside;
  return grid.tiles[row * grid.width + col] ?? outside;
}

/**
 * Tile que se ve en un punto del mundo. Es la misma lógica que el shader del piso
 * (ground.ts): dentro de la isla manda su grilla; afuera, frente a la plaza, se lee
 * la avenida recta corrida hacia el centro.
 */
export function worldTileAt(tiles: TileGrid, plaza: TileGrid, x: number, z: number): number {
  const shift = plazaShift(z);
  if (shift > 0 && x > PLAZA_DEFORM_X[0] && x < PLAZA_DEFORM_X[1]) {
    const dx = x - PLAZA.centerX;
    const half = MEDIAN_HALF + shift;
    if (Math.abs(dx) < half) return half - Math.abs(dx) < PLAZA.curb ? TILE.CURB : tileAt(plaza, x, z, TILE.PLAZA_STONE);
    return tileAt(tiles, x - Math.sign(dx) * shift, z);
  }
  return tileAt(tiles, x, z);
}

const square = (x: number, z: number, half: number): Rect => ({
  minX: x - half,
  maxX: x + half,
  minZ: z - half,
  maxZ: z + half,
});

/** Obstáculos fijos que no son tiles: troncos, faroles, bancos, kiosco, cabina, Obelisco, letras y mástil. */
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
  rects.push(...lettersRects());
  // Refugios de colectivo: el panel del fondo y los postes, junto al cordón.
  for (const stop of props.busStops) rects.push({ minX: stop.x - 0.3, maxX: stop.x + 0.3, minZ: stop.z - 2.9, maxZ: stop.z + 2.9 });
  rects.push(square(props.plaza.flag.x, props.plaza.flag.z, 0.3));
  // El guía no se deja atravesar.
  rects.push(square(CITY_LIFE.guide.x, CITY_LIFE.guide.z, 0.3));
  // Costanera y carrito de choripán.
  for (const umbrella of BEACH.umbrellas) rects.push(square(umbrella.x, umbrella.z, 0.3));
  for (const person of BEACH.people) rects.push(square(person.x, person.z, 0.3));
  rects.push({ minX: BEACH.tower.x - 1.6, maxX: BEACH.tower.x + 1.6, minZ: BEACH.tower.z - 1.5, maxZ: BEACH.tower.z + 1.5 });
  rects.push(square(BEACH.fisherman.x, BEACH.fisherman.z, 0.35));
  rects.push({ minX: CHORI_CART.x - 1.3, maxX: CHORI_CART.x + 1.3, minZ: CHORI_CART.z - 1.4, maxZ: CHORI_CART.z + 0.8 });
  // Bocas de subte: la baranda y la escalera no se atraviesan.
  for (const station of SUBTE_STATIONS) rects.push(subteRect(station));
  return rects;
}

export interface CityData {
  tiles: TileGrid;
  plaza: TileGrid;
  buildings: CityBuilding[];
  props: CityProps;
  collision: CollisionGrid;
}

export function buildCityData(): CityData {
  const tiles = buildTileGrid();
  const plaza = buildPlazaGrid();
  const buildings = buildBuildings();
  const props = buildProps();
  const collision = new CollisionGrid(tiles.width, tiles.depth, tiles.originX, tiles.originZ, 1);
  for (let row = 0; row < tiles.depth; row++) {
    for (let col = 0; col < tiles.width; col++) {
      const tile = worldTileAt(tiles, plaza, tiles.originX + col + 0.5, tiles.originZ + row + 0.5);
      if (isBlockedTile(tile)) collision.setBlockedCell(col, row);
    }
  }
  for (const b of buildings) collision.blockRect({ minX: b.x0, maxX: b.x1, minZ: b.z0, maxZ: b.z1 });
  for (const rect of propRects(props)) collision.blockRect(rect);
  return { tiles, plaza, buildings, props, collision };
}
