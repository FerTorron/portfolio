import type { PaletteToken } from '@/game/core/palette';
import { CollisionGrid } from './collision';
import type { Zone } from './zones';

/*
 * Distribución de la escena de prueba, como datos puros (sin three ni DOM) para
 * poder testearla. Se reemplaza por la ciudad en el Hito 3.
 */

export interface BuildingSpec {
  name: string;
  height: number;
  wall: PaletteToken;
  x: number;
  z: number;
}

export const GROUND_SIZE = 32;
export const BUILDING_SIZE = 4;

export const BUILDINGS: readonly BuildingSpec[] = [
  { name: 'edificio-a', height: 8, wall: 'coral', x: -4, z: -4 },
  // Ubicados para que ninguno quede entero bajo la sombra del otro con el sol por defecto.
  { name: 'edificio-b', height: 12, wall: 'sky', x: -8, z: 2 },
];

export const PALM_POSITIONS: readonly [number, number][] = [
  [0, -4],
  [3, 3],
  [-3, 5],
  [8, 4],
];

export const PALM_TRUNK_RADIUS = 0.3;

export const PLAYER_SPAWN = { x: 0.5, z: 0.5 } as const;

/** Una zona por ubicación. Las de edificios quedan frente a una cara visible desde la cámara. */
export const ZONES: readonly Zone[] = [
  { ubicacion: 'obelisco', x: 2, z: -1 },
  { ubicacion: 'torre-reclee', x: -4, z: -0.5 }, // frente a la cara +z del edificio A
  { ubicacion: 'lavadero', x: -4.5, z: 3.5 }, // frente a la cara +x del edificio B
  { ubicacion: 'palteria', x: 6, z: -6 },
  { ubicacion: 'estudio-foto', x: 9, z: -1 },
  { ubicacion: 'marquesina', x: 6, z: 8 },
  { ubicacion: 'cabina', x: 0, z: 9 },
  { ubicacion: 'taller', x: -9, z: 9 },
  { ubicacion: 'joyeria', x: -11, z: -7 },
  { ubicacion: 'ferreteria', x: 12, z: 10 },
];

export function createCollision() {
  const half = GROUND_SIZE / 2;
  const grid = new CollisionGrid(GROUND_SIZE, GROUND_SIZE, -half, -half, 1);
  for (const b of BUILDINGS) {
    grid.blockRect({
      minX: b.x - BUILDING_SIZE / 2,
      maxX: b.x + BUILDING_SIZE / 2,
      minZ: b.z - BUILDING_SIZE / 2,
      maxZ: b.z + BUILDING_SIZE / 2,
    });
  }
  for (const [x, z] of PALM_POSITIONS) {
    grid.blockRect({
      minX: x - PALM_TRUNK_RADIUS,
      maxX: x + PALM_TRUNK_RADIUS,
      minZ: z - PALM_TRUNK_RADIUS,
      maxZ: z + PALM_TRUNK_RADIUS,
    });
  }
  return grid;
}
