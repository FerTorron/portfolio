import { PALETTE_TOKENS, type Palette, type PaletteToken } from '@/game/core/palette';
import { hexToRgb, type MinimapData, type Rgb } from '../minimap';
import type { Zone } from '../zones';
import { OBELISK, TILE } from './layout';
import { worldTileAt, type CityData } from './tilemap';

const TILE_TOKENS: Partial<Record<number, PaletteToken>> = {
  [TILE.WATER]: 'sky',
  [TILE.WATER_2]: 'sky',
  [TILE.WATER_3]: 'sky',
  [TILE.SAND]: 'sand',
  [TILE.WET_SAND]: 'peach',
  [TILE.PROMENADE]: 'cream',
  [TILE.SIDEWALK]: 'peach',
  [TILE.PAVER]: 'cream',
  [TILE.ASPHALT]: 'panel',
  [TILE.DASH_Z]: 'panel',
  [TILE.CROSSWALK]: 'panel',
  [TILE.CROSSWALK_X]: 'panel',
  [TILE.BOARDWALK]: 'amber',
  [TILE.BUS_LANE]: 'panel',
  [TILE.STOP_LINE]: 'panel',
  [TILE.STREET]: 'panel',
  [TILE.PLAZA]: 'teal',
  [TILE.PLANTER]: 'teal',
  [TILE.BUILDING]: 'line',
  [TILE.LAWN]: 'teal',
  [TILE.FLOWERS]: 'teal',
  [TILE.PLAZA_STONE]: 'sand',
  [TILE.CURB]: 'cream',
};

/** Colores del minimapa a partir de los tiles y los edificios: techos en coral, lugares en ámbar. */
export function buildMinimapData(data: CityData, zones: readonly Zone[], p: Palette): MinimapData {
  const { width, depth, originX, originZ } = data.tiles;
  const rgb = new Map<PaletteToken, Rgb>(PALETTE_TOKENS.map((token) => [token, hexToRgb(p[token])]));
  const colors = new Uint8Array(width * depth * 3);
  const paint = (x: number, z: number, token: PaletteToken) => {
    const col = x - originX;
    const row = z - originZ;
    if (col < 0 || row < 0 || col >= width || row >= depth) return;
    colors.set(rgb.get(token) ?? [0, 0, 0], (row * width + col) * 3);
  };

  // Lo que se ve en el mundo, con la plaza del Obelisco y las calzadas que la rodean.
  for (let row = 0; row < depth; row++) {
    for (let col = 0; col < width; col++) {
      const x = col + originX;
      const z = row + originZ;
      paint(x, z, TILE_TOKENS[worldTileAt(data.tiles, data.plaza, x + 0.5, z + 0.5)] ?? 'line');
    }
  }
  for (const b of data.buildings) {
    for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) paint(x, z, b.landmark ? 'amber' : 'coral');
  }
  const half = Math.ceil(OBELISK.base / 2);
  for (let z = OBELISK.z - half; z < OBELISK.z + half; z++) for (let x = OBELISK.x - half; x < OBELISK.x + half; x++) paint(x, z, 'night');

  return {
    width,
    depth,
    originX,
    originZ,
    colors,
    pins: zones.map((zone) => ({ id: zone.ubicacion, x: zone.x, z: zone.z })),
    buildings: data.buildings.map((b) => ({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, landmark: Boolean(b.landmark) })),
  };
}
